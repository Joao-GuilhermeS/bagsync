-- Expedição e acompanhamento operacional não dependem do saldo físico de materiais.
-- Exclusão retira a remessa do planejamento, preservando o razão de estoque para auditoria.
alter table public.shipment_kits
 add column excluded_at timestamptz,
 add column excluded_by uuid references auth.users(id),
 add constraint shipment_kits_exclusion_author_check
 check ((excluded_at is null)=(excluded_by is null));

create table public.shipment_kit_exclusions (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id),
 kit_id uuid not null,
 request_key uuid not null,
 note text not null default '' check(length(note)<=2000),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 unique(company_id,kit_id),
 unique(company_id,request_key),
 foreign key(company_id,kit_id) references public.shipment_kits(company_id,id)
);
create index shipment_kit_exclusions_author_idx on public.shipment_kit_exclusions(created_by);
alter table public.shipment_kit_exclusions enable row level security;
revoke all on public.shipment_kit_exclusions from public,anon,authenticated;
grant select on public.shipment_kit_exclusions to authenticated;
create policy shipment_kit_exclusions_read on public.shipment_kit_exclusions for select to authenticated
 using(company_id in(select company_id from public.company_users where user_id=(select auth.uid())));
comment on table public.shipment_kit_exclusions is 'Retirada lógica do planejamento central; remessa e movimentações de estoque permanecem auditáveis.';
comment on column public.shipment_kits.excluded_at is 'Retira a remessa das consultas e totais operacionais, sem apagar snapshots, recolhimentos ou operações de estoque.';

create function public.exclude_shipment_kit(p_request_key uuid,p_kit_id uuid,p_note text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare cid uuid; existing public.shipment_kit_exclusions; kit public.shipment_kits; event_id uuid;
begin
 cid:=bagsync_private.lock_company(array['gerente_logistico']);
 if p_request_key is null or p_kit_id is null or length(coalesce(p_note,''))>2000 then
  raise exception using errcode='22023',message='Confirme a remessa e revise a observação.';
 end if;
 select * into existing from public.shipment_kit_exclusions where company_id=cid and request_key=p_request_key;
 if found then
  if existing.kit_id is distinct from p_kit_id or existing.note is distinct from coalesce(p_note,'') then
   raise exception using errcode='22023',message='Chave já utilizada com outros dados.';
  end if;
  return jsonb_build_object('kit_id',existing.kit_id,'exclusion_id',existing.id);
 end if;
 select * into kit from public.shipment_kits where company_id=cid and id=p_kit_id for update;
 if not found then raise exception using errcode='22023',message='Expedição não encontrada.';end if;
 if kit.historical_distributed_on is not null then raise exception using errcode='22023',message='Distribuições históricas não podem ser excluídas.';end if;
 if kit.excluded_at is not null then raise exception using errcode='22023',message='Esta expedição já saiu do planejamento.';end if;
 insert into public.shipment_kit_exclusions(company_id,kit_id,request_key,note,created_by)
 values(cid,p_kit_id,p_request_key,coalesce(p_note,''),auth.uid()) returning id into event_id;
 update public.shipment_kits set excluded_at=now(),excluded_by=auth.uid() where company_id=cid and id=p_kit_id;
 return jsonb_build_object('kit_id',p_kit_id,'exclusion_id',event_id);
end $$;
revoke all on function public.exclude_shipment_kit(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.exclude_shipment_kit(uuid,uuid,text) to authenticated;

-- Toda conferência salva conta para produção, mesmo quando não existe baixa física de materiais.
create or replace view public.production_kit_distribution with(security_invoker=true) as
with deliveries as (
 select d.company_id,d.kit_id,min(o.created_at) as distributed_at,max(o.created_at) as last_delivery_at,count(*) as delivery_count
 from public.kit_deliveries d
 join public.inventory_operations o on o.company_id=d.company_id and o.id=d.operation_id
 left join public.inventory_operations r on r.company_id=o.company_id and r.reversal_of=o.id
 where r.id is null group by d.company_id,d.kit_id
), checklist_only as (
 select s.company_id,s.kit_id,min(s.created_at) as submitted_at
 from public.kit_checklist_submissions s
 where s.operation_id is null
 group by s.company_id,s.kit_id
)
select k.company_id,k.id as kit_id,k.order_id,k.workshop_id,k.bag_id,k.bag_quantity,k.created_at,
 case when k.historical_distributed_on is not null
      then k.historical_distributed_on::timestamp at time zone 'America/Sao_Paulo'
      when d.distributed_at is null then c.submitted_at
      when c.submitted_at is null then d.distributed_at
      else least(d.distributed_at,c.submitted_at) end as distributed_at,
 d.last_delivery_at,coalesce(d.delivery_count,0) as delivery_count,k.historical_distributed_on
from public.shipment_kits k
left join deliveries d on d.company_id=k.company_id and d.kit_id=k.id
left join checklist_only c on c.company_id=k.company_id and c.kit_id=k.id
where k.excluded_at is null;
comment on view public.production_kit_distribution is 'Expedição com conferência salva conta uma vez por kit, sem depender da baixa física de materiais. Remessas retiradas saem dos totais operacionais.';

-- A quantidade conferida pertence ao checklist da remessa, sem criar baixa de insumos.
create or replace view public.shipment_kit_item_progress with(security_invoker=true) as
with sent as (
 select d.company_id,d.kit_id,d.kit_item_id,d.quantity
 from public.kit_delivery_items d
 join public.inventory_operations o on o.company_id=d.company_id and o.id=d.operation_id
 left join public.inventory_operations r on r.company_id=o.company_id and r.reversal_of=o.id
 where r.id is null
 union all
 select a.company_id,a.kit_id,a.kit_item_id,a.quantity
 from public.kit_checklist_answers a
 join public.kit_checklist_submissions s on s.company_id=a.company_id and s.kit_id=a.kit_id and s.id=a.submission_id
 where s.operation_id is null
)
select i.company_id,i.kit_id,i.id as kit_item_id,i.material_id,i.unit_id,i.label,i.unit_symbol,i.position,i.expected_quantity,
 coalesce(sum(s.quantity),0) as sent_quantity,
 greatest(i.expected_quantity-coalesce(sum(s.quantity),0),0) as remaining_quantity,
 greatest(coalesce(sum(s.quantity),0)-i.expected_quantity,0) as excess_quantity
from public.shipment_kit_items i
left join sent s on s.company_id=i.company_id and s.kit_id=i.kit_id and s.kit_item_id=i.id
group by i.company_id,i.kit_id,i.id,i.material_id,i.unit_id,i.label,i.unit_symbol,i.position,i.expected_quantity;
comment on view public.shipment_kit_item_progress is 'Quantidade conferida vem das respostas imutáveis ou de baixas antigas válidas; novos checklists não dependem do saldo físico de insumos.';

create or replace view public.production_tracking with(security_invoker=true) as
with distributions as (
 select company_id,order_id,workshop_id,
  coalesce(sum(bag_quantity) filter(where distributed_at is not null),0) as distributed_quantity,
  count(*) filter(where distributed_at is not null) as distribution_count,
  count(*) filter(where distributed_at is null) as unstarted_kit_count,
  min(distributed_at) as first_distribution_at,max(distributed_at) as last_distribution_at
 from public.production_kit_distribution group by company_id,order_id,workshop_id
), receipts as (
 select o.company_id,o.order_id,o.workshop_id,sum(s.quantity) as received_quantity,
  min(o.created_at) as first_receipt_at,max(o.created_at) as last_receipt_at,count(*) as receipt_count
 from public.inventory_operations o
 join public.stock_movements s on s.company_id=o.company_id and s.operation_id=o.id
 join public.production_orders p on p.company_id=o.company_id and p.id=o.order_id and p.bag_id=s.bag_id
 left join public.inventory_operations r on r.company_id=o.company_id and r.reversal_of=o.id
 where o.kind='bag_receipt' and r.id is null
  and not exists(select 1 from public.shipment_receipts sr join public.shipment_kits sk on sk.company_id=sr.company_id and sk.id=sr.kit_id where sr.company_id=o.company_id and sr.operation_id=o.id and sk.excluded_at is not null)
 group by o.company_id,o.order_id,o.workshop_id
), notes as (
 select company_id,order_id,workshop_id,count(*) as note_count,max(created_at) as last_note_at
 from public.production_notes group by company_id,order_id,workshop_id
), contexts as (
 select company_id,order_id,workshop_id from public.production_kit_distribution
 union select o.company_id,o.order_id,o.workshop_id from public.inventory_operations o where o.kind='bag_receipt'
  and not exists(select 1 from public.shipment_receipts sr join public.shipment_kits sk on sk.company_id=sr.company_id and sk.id=sr.kit_id where sr.company_id=o.company_id and sr.operation_id=o.id and sk.excluded_at is not null)
 union select company_id,order_id,workshop_id from public.production_notes
)
select c.company_id,p.bag_id,c.order_id,c.workshop_id,p.name as order_name,w.name as workshop_name,
 coalesce(d.distributed_quantity,0)::text as distributed_quantity,
 coalesce(r.received_quantity,0)::text as received_quantity,
 greatest(coalesce(d.distributed_quantity,0)-coalesce(r.received_quantity,0),0)::text as remaining_quantity,
 greatest(coalesce(r.received_quantity,0)-coalesce(d.distributed_quantity,0),0)::text as excess_quantity,
 coalesce(d.distributed_quantity,0)>coalesce(r.received_quantity,0) as has_pending,
 coalesce(r.received_quantity,0)>coalesce(d.distributed_quantity,0) as has_excess,
 coalesce(d.distribution_count,0)::text as distribution_count,coalesce(d.unstarted_kit_count,0)::text as unstarted_kit_count,
 coalesce(r.receipt_count,0)::text as receipt_count,coalesce(n.note_count,0)::text as note_count,
 d.first_distribution_at,d.last_distribution_at,r.first_receipt_at,r.last_receipt_at,n.last_note_at
from contexts c
join public.production_orders p on p.company_id=c.company_id and p.id=c.order_id
join public.workshops w on w.company_id=c.company_id and w.id=c.workshop_id
left join distributions d on d.company_id=c.company_id and d.order_id=c.order_id and d.workshop_id=c.workshop_id
left join receipts r on r.company_id=c.company_id and r.order_id=c.order_id and r.workshop_id=c.workshop_id
left join notes n on n.company_id=c.company_id and n.order_id=c.order_id and n.workshop_id=c.workshop_id;

create or replace view public.production_component_progress with(security_invoker=true) as
with received as (
 select company_id,order_id,sum(received_quantity::numeric) as quantity
 from public.production_tracking group by company_id,order_id
), distributed as (
 select company_id,order_id,sum(distributed_quantity::numeric) as quantity
 from public.production_tracking group by company_id,order_id
)
select o.company_id,o.group_id,o.id,o.name,o.component_name,o.bag_id,b.name as model_name,o.created_at,
 o.expected_quantity,coalesce(r.quantity,0) as received_quantity,
 coalesce(d.quantity,0) as distributed_quantity,
 o.expected_quantity-coalesce(r.quantity,0) as remaining_quantity,
 coalesce(r.quantity,0)>o.expected_quantity as excess_receipt
from public.production_orders o
join public.bags b on b.company_id=o.company_id and b.id=o.bag_id
left join received r on r.company_id=o.company_id and r.order_id=o.id
left join distributed d on d.company_id=o.company_id and d.order_id=o.id;

create or replace view public.shipment_kit_status with(security_invoker=true) as
select k.company_id,k.id as kit_id,count(p.kit_item_id) as item_count,
 count(p.kit_item_id) filter(where p.remaining_quantity>0) as pending_items,
 case when count(p.kit_item_id)=0 or count(p.kit_item_id) filter(where p.remaining_quantity>0)>0
  or coalesce((select e.incomplete from public.shipment_kit_review_events e where e.company_id=k.company_id and e.kit_id=k.id order by e.sequence desc limit 1),false)
  then 'incompleto' else 'completo' end as status
from public.shipment_kits k
left join public.shipment_kit_item_progress p on p.company_id=k.company_id and p.kit_id=k.id
where k.excluded_at is null
group by k.company_id,k.id;

create or replace view public.shipment_dispatches with(security_invoker=true) as
select s.company_id,s.id as submission_id,s.kit_id,s.operation_id,s.created_at as issued_at,s.note,
 k.order_id,k.workshop_id,k.bag_id,k.bag_quantity,
 c.id as confirmation_id,c.created_at as delivered_at,c.note as delivery_note,
 case when r.id is not null then 'estornado' when c.id is not null then 'entregue' else 'a_entregar' end as delivery_status
from public.kit_checklist_submissions s
join public.shipment_kits k on k.company_id=s.company_id and k.id=s.kit_id
left join public.shipment_delivery_confirmations c on c.company_id=s.company_id and c.submission_id=s.id
left join public.inventory_operations r on r.company_id=s.company_id and r.reversal_of=s.operation_id
where k.excluded_at is null;

create or replace function public.production_tracking_history(p_bag_id uuid,p_order_id uuid,p_workshop_id uuid,p_kind text,p_page integer default 1)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare cid uuid; total bigint; rows_data jsonb; start_at integer;
begin
 if p_kind not in ('distributions','receipts','notes') or p_kind is null or p_page is null or p_page<1 or p_page>1000000 then
  raise exception using errcode='22023',message='Consulta inválida.';
 end if;
 select company_id into cid from public.production_orders where id=p_order_id and bag_id=p_bag_id;
 if cid is null or not exists(select 1 from public.workshops where company_id=cid and id=p_workshop_id) then
  return jsonb_build_object('found',false);
 end if;
 start_at:=(p_page-1)*25;
 if p_kind='distributions' then
  select count(*) into total from public.production_kit_distribution where company_id=cid and order_id=p_order_id and workshop_id=p_workshop_id;
  select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into rows_data from (
   select kit_id as id,bag_quantity::text as quantity,created_at,distributed_at,last_delivery_at,delivery_count::text
   from public.production_kit_distribution where company_id=cid and order_id=p_order_id and workshop_id=p_workshop_id
   order by created_at desc,kit_id limit 25 offset start_at
  ) t;
 elsif p_kind='receipts' then
  select count(*) into total from public.inventory_operations o join public.stock_movements s on s.company_id=o.company_id and s.operation_id=o.id and s.bag_id=p_bag_id
   where o.company_id=cid and o.order_id=p_order_id and o.workshop_id=p_workshop_id and o.kind='bag_receipt'
   and not exists(select 1 from public.shipment_receipts sr join public.shipment_kits sk on sk.company_id=sr.company_id and sk.id=sr.kit_id where sr.company_id=o.company_id and sr.operation_id=o.id and sk.excluded_at is not null);
  select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into rows_data from (
   select o.id,o.created_at,o.note,s.quantity::text as quantity,(r.id is not null) as is_reversed
   from public.inventory_operations o join public.stock_movements s on s.company_id=o.company_id and s.operation_id=o.id and s.bag_id=p_bag_id
   left join public.inventory_operations r on r.company_id=o.company_id and r.reversal_of=o.id
   where o.company_id=cid and o.order_id=p_order_id and o.workshop_id=p_workshop_id and o.kind='bag_receipt'
   and not exists(select 1 from public.shipment_receipts sr join public.shipment_kits sk on sk.company_id=sr.company_id and sk.id=sr.kit_id where sr.company_id=o.company_id and sr.operation_id=o.id and sk.excluded_at is not null)
   order by o.created_at desc,o.id limit 25 offset start_at
  ) t;
 else
  select count(*) into total from public.production_notes where company_id=cid and order_id=p_order_id and workshop_id=p_workshop_id;
  select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into rows_data from (
   select id,note,created_at,created_role from public.production_notes where company_id=cid and order_id=p_order_id and workshop_id=p_workshop_id
   order by created_at desc,id limit 25 offset start_at
  ) t;
 end if;
 return jsonb_build_object('found',true,'kind',p_kind,'page',p_page,'count',total,'rows',rows_data);
end $$;
revoke all on function public.production_tracking_history(uuid,uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.production_tracking_history(uuid,uuid,uuid,text,integer) to authenticated;

-- Uma expedição conferida libera o registro explícito das bolsas que retornaram,
-- mesmo quando não houve movimentação física de materiais no estoque.
create or replace function public.register_inventory_operation(
 p_request_key uuid,p_kind text,p_order_id uuid default null,p_workshop_id uuid default null,p_items jsonb default '[]'::jsonb,
 p_reversal_of uuid default null,p_note text default null,p_kit_id uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare cid uuid; k public.shipment_kits; existing public.inventory_operations; linked uuid; result_data jsonb; total_received numeric;
begin
 if p_kind is distinct from 'bag_receipt' then
  if p_kit_id is not null then raise exception using errcode='22023',message='Remessa somente no recolhimento de bolsas.';end if;
  return bagsync_private.register_inventory_operation_v1(p_request_key,p_kind,p_order_id,p_workshop_id,p_items,p_reversal_of,p_note);
 end if;
 cid:=bagsync_private.lock_company(array['gerente_logistico','motorista']);
 select * into existing from public.inventory_operations where company_id=cid and request_key=p_request_key;
 if found then
  select kit_id into linked from public.shipment_receipts where company_id=cid and operation_id=existing.id;
  if linked is distinct from p_kit_id then raise exception using errcode='22023',message='Chave já usada para outra remessa.';end if;
  return bagsync_private.register_inventory_operation_v1(p_request_key,p_kind,p_order_id,p_workshop_id,p_items,p_reversal_of,p_note);
 end if;
 select * into k from public.shipment_kits where company_id=cid and id=p_kit_id;
 if not found or k.excluded_at is not null or k.order_id is distinct from p_order_id or k.workshop_id is distinct from p_workshop_id then
  raise exception using errcode='22023',message='Selecione uma expedição ativa do pedido e facção corretos.';
 end if;
 if not exists(select 1 from public.production_kit_distribution d where d.company_id=cid and d.kit_id=k.id and d.distributed_at is not null) then
  raise exception using errcode='22023',message='A expedição precisa ter uma conferência emitida antes do recolhimento.';
 end if;
 result_data:=bagsync_private.register_inventory_operation_v1(p_request_key,p_kind,p_order_id,p_workshop_id,p_items,p_reversal_of,p_note);
 insert into public.shipment_receipts(company_id,operation_id,kit_id) values(cid,(result_data->>'operation_id')::uuid,k.id);
 select coalesce(sum(s.quantity),0) into total_received from public.shipment_receipts l
 join public.stock_movements s on s.company_id=l.company_id and s.operation_id=l.operation_id and s.bag_id=k.bag_id
 left join public.inventory_operations r on r.company_id=l.company_id and r.reversal_of=l.operation_id
 where l.company_id=cid and l.kit_id=k.id and r.id is null;
 if total_received>k.bag_quantity then
  result_data:=jsonb_set(result_data,'{warnings}',coalesce(result_data->'warnings','[]'::jsonb)||jsonb_build_array(jsonb_build_object('code','recebimento_excedente_remessa','received',total_received::text,'expected',k.bag_quantity::text)));
  update public.inventory_operations set result=result_data where company_id=cid and id=(result_data->>'operation_id')::uuid;
 end if;
 return result_data;
end $$;
revoke all on function public.register_inventory_operation(uuid,text,uuid,uuid,jsonb,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.register_inventory_operation(uuid,text,uuid,uuid,jsonb,uuid,text,uuid) to authenticated;

-- Confirma o checklist sem exigir nem movimentar o estoque dos materiais.
create or replace function public.submit_shipment_checklist(p_request_key uuid,p_kit_id uuid,p_answers jsonb,p_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 cid uuid; existing public.kit_checklist_submissions; requested jsonb; sid uuid:=gen_random_uuid();
 answer jsonb; item record; q numeric; mode_value text; free_text text;
 answers_data jsonb:='[]'::jsonb; result_data jsonb;
begin
 cid:=bagsync_private.lock_company(array['gerente_logistico','motorista']);
 if p_request_key is null or p_answers is null or jsonb_typeof(p_answers)<>'array' or jsonb_array_length(p_answers)=0 then
  raise exception using errcode='22023',message='Informe a chave e as respostas do checklist.';
 end if;
 requested:=jsonb_build_object('kit',p_kit_id,'answers',p_answers,'note',p_note);
 select * into existing from public.kit_checklist_submissions where company_id=cid and request_key=p_request_key;
 if found then
  if existing.payload is distinct from requested then raise exception using errcode='22023',message='Chave já usada com outros dados.';end if;
  return existing.result;
 end if;
 if not exists(select 1 from public.shipment_kits where company_id=cid and id=p_kit_id and excluded_at is null) then
  raise exception using errcode='22023',message='Remessa inválida ou retirada do planejamento.';
 end if;
 if exists(select 1 from public.inventory_operations where company_id=cid and request_key=p_request_key)
 or exists(select 1 from public.kit_deliveries where company_id=cid and request_key=p_request_key) then
  raise exception using errcode='22023',message='Chave já utilizada em outro lançamento.';
 end if;
 if (select count(*) from public.shipment_kit_items where company_id=cid and kit_id=p_kit_id)<>jsonb_array_length(p_answers)
 or (select count(distinct (x->>'kit_item_id')::uuid) from jsonb_array_elements(p_answers) x)<>jsonb_array_length(p_answers) then
  raise exception using errcode='22023',message='Responda todos os itens uma única vez.';
 end if;
 for answer in select value from jsonb_array_elements(p_answers) loop
  select i.id,i.input_type,p.remaining_quantity into item
  from public.shipment_kit_items i join public.shipment_kit_item_progress p
   on p.company_id=i.company_id and p.kit_item_id=i.id and p.kit_id=i.kit_id
  where i.company_id=cid and i.kit_id=p_kit_id and i.id=(answer->>'kit_item_id')::uuid;
  if not found or item.input_type is null then raise exception using errcode='22023',message='Item inválido ou remessa anterior sem tipo configurado.';end if;
  mode_value:=answer->>'mode';
  if answer ? 'text' and jsonb_typeof(answer->'text') not in ('string','null') then
   raise exception using errcode='22023',message='A resposta livre deve ser texto.';
  end if;
  free_text:=answer->>'text';
  if item.input_type='checkbox' and coalesce(free_text,'')<>'' then
   raise exception using errcode='22023',message='Este item usa caixa de marcação, não texto livre.';
  end if;
  if mode_value='complete' then q:=item.remaining_quantity;
  elsif mode_value='partial' then
   q:=(answer->>'quantity')::numeric;
   if q is null or q<=0 or q>='Infinity'::numeric then raise exception using errcode='22023',message='Quantidade enviada inválida.';end if;
  elsif mode_value='pending' then
   q:=0;
   if coalesce((answer->>'quantity')::numeric,0)<>0 then raise exception using errcode='22023',message='Item pendente não pode informar envio.';end if;
  else raise exception using errcode='22023',message='Tipo de resposta inválido.';end if;
  answers_data:=answers_data||jsonb_build_array(jsonb_build_object('kit_item_id',item.id,'mode',mode_value,'text',free_text,'quantity',q::text));
 end loop;
 result_data:=jsonb_build_object('kit_id',p_kit_id,'submission_id',sid,'operation_id',null,'warnings','[]'::jsonb);
 insert into public.kit_checklist_submissions(id,company_id,kit_id,request_key,operation_id,note,payload,result,created_by)
 values(sid,cid,p_kit_id,p_request_key,null,p_note,requested,result_data,auth.uid());
 insert into public.kit_checklist_answers(company_id,kit_id,submission_id,kit_item_id,mode,response_text,quantity)
 select cid,p_kit_id,sid,(x->>'kit_item_id')::uuid,x->>'mode',x->>'text',(x->>'quantity')::numeric
 from jsonb_array_elements(answers_data) x;
 return result_data;
end $$;
revoke all on function public.submit_shipment_checklist(uuid,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.submit_shipment_checklist(uuid,uuid,jsonb,text) to authenticated;
comment on function public.submit_shipment_checklist(uuid,uuid,jsonb,text) is 'Registra conferência e quantidade expedida sem validação ou movimentação do estoque físico de insumos.';
revoke all on function public.record_kit_delivery(uuid,uuid,jsonb,text) from public,anon,authenticated;

-- Bloqueia novos eventos na remessa excluída sem apagar seu histórico.
create function bagsync_private.reject_excluded_shipment_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare target_kit uuid;
begin
 if tg_table_name='shipment_delivery_confirmations' then
  select s.kit_id into target_kit from public.kit_checklist_submissions s
  where s.company_id=new.company_id and s.id=new.submission_id;
 else target_kit:=new.kit_id;
 end if;
 if exists(select 1 from public.shipment_kits k where k.company_id=new.company_id and k.id=target_kit and k.excluded_at is not null) then
  raise exception using errcode='22023',message='A expedição foi excluída do planejamento e não aceita novos registros.';
 end if;
 if tg_op='UPDATE' then
  if tg_table_name='shipment_delivery_confirmations' then
   select s.kit_id into target_kit from public.kit_checklist_submissions s
   where s.company_id=old.company_id and s.id=old.submission_id;
  else target_kit:=old.kit_id;
  end if;
  if exists(select 1 from public.shipment_kits k where k.company_id=old.company_id and k.id=target_kit and k.excluded_at is not null) then
   raise exception using errcode='22023',message='O histórico de uma expedição excluída é imutável.';
  end if;
 end if;
 return new;
end $$;
revoke all on function bagsync_private.reject_excluded_shipment_event() from public,anon,authenticated;

do $$
declare table_name text;
begin
 foreach table_name in array array[
  'kit_deliveries','kit_delivery_items','kit_checklist_submissions','kit_checklist_answers',
  'shipment_kit_review_events','shipment_deadline_events','shipment_receipts','shipment_delivery_confirmations'
 ] loop
  execute format('create trigger reject_excluded_shipment_event before insert or update on public.%I for each row execute function bagsync_private.reject_excluded_shipment_event()',table_name);
 end loop;
end $$;

create function bagsync_private.reject_excluded_shipment_deadline_update() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if old.excluded_at is not null and new.due_on is distinct from old.due_on then
  raise exception using errcode='22023',message='A expedição foi excluída do planejamento e não aceita alterações de prazo.';
 end if;
 return new;
end $$;
revoke all on function bagsync_private.reject_excluded_shipment_deadline_update() from public,anon,authenticated;
create trigger reject_excluded_shipment_deadline_update before update of due_on on public.shipment_kits
for each row execute function bagsync_private.reject_excluded_shipment_deadline_update();

notify pgrst,'reload schema';
