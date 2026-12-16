-- Checklist stores a unit quantity; every new shipment snapshots its scaled total.
comment on column public.bag_checklist_items.default_quantity is
 'Quantidade unitária do item por bolsa/unidade. O total previsto da remessa é calculado multiplicando este valor por shipment_kits.bag_quantity.';
comment on column public.production_order_checklist_items.default_quantity is
 'Quantidade unitária do item por bolsa/unidade. O total previsto da remessa é calculado multiplicando este valor por shipment_kits.bag_quantity.';

create or replace function public.create_shipment_kit(
 p_request_key uuid,p_order_id uuid,p_workshop_id uuid,p_bag_quantity numeric,p_items jsonb,p_note text default null,p_due_on date default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 cid uuid; bid uuid; kid uuid; templates jsonb; t jsonb; expected numeric; requested jsonb;
 existing public.shipment_kits; initial_date date; item_count integer;
begin
 cid:=bagsync_private.lock_company(array['gerente_logistico']);
 if p_request_key is null or p_items is null or jsonb_typeof(p_items)<>'array' then
  raise exception using errcode='22023',message='Chave e itens obrigatórios.';
 end if;
 if p_bag_quantity is null or p_bag_quantity<=0 or p_bag_quantity>='Infinity'::numeric or trunc(p_bag_quantity)<>p_bag_quantity then
  raise exception using errcode='22023',message='Informe uma quantidade inteira e positiva de bolsas.';
 end if;
 requested:=jsonb_build_object('order',p_order_id,'workshop',p_workshop_id,'bag_quantity',p_bag_quantity,'items',p_items,'note',p_note);
 select * into existing from public.shipment_kits where company_id=cid and request_key=p_request_key;
 if found then
  if existing.payload is distinct from requested then raise exception using errcode='22023',message='Chave já usada com outros dados.';end if;
  select due_on into initial_date from public.shipment_deadline_events where company_id=cid and kit_id=existing.id and event_type='initial';
  if initial_date is distinct from p_due_on then raise exception using errcode='22023',message='Chave já usada com outro prazo.';end if;
  return jsonb_build_object('kit_id',existing.id);
 end if;
 if p_due_on is null or not isfinite(p_due_on) or p_due_on<(now() at time zone 'America/Sao_Paulo')::date then
  raise exception using errcode='22023',message='Informe prazo válido a partir de hoje.';
 end if;
 select bag_id into bid from public.production_orders where company_id=cid and id=p_order_id;
 if not found then raise exception using errcode='22023',message='Pedido inválido.';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'source_id',t.source_template_item_id,'material',t.material_id,'unit',m.unit_id,'label',t.label,'symbol',u.symbol,'position',t.position,'input_type',t.input_type,'quantity_per_unit',t.default_quantity::text) order by t.position,t.id),'[]'::jsonb)
 into templates from public.production_order_checklist_items t
 join public.materials m on m.company_id=t.company_id and m.id=t.material_id
 join public.measurement_units u on u.company_id=m.company_id and u.id=m.unit_id
 where t.company_id=cid and t.production_order_id=p_order_id and t.active;
 if exists(select 1 from jsonb_array_elements(templates) e where e->>'input_type' is null) then
  raise exception using errcode='22023',message='Configure o tipo de resposta dos itens ativos do checklist do pedido.';
 end if;
 item_count:=jsonb_array_length(templates);
 if item_count=0 or item_count<>jsonb_array_length(p_items) then
  raise exception using errcode='22023',message='Informe todos os itens ativos do checklist do pedido.';
 end if;
 if (select count(distinct (x->>'template_item_id')::uuid) from jsonb_array_elements(p_items) x)<>jsonb_array_length(p_items) then
  raise exception using errcode='22023',message='Itens inválidos ou repetidos.';
 end if;
 insert into public.shipment_kits(company_id,request_key,order_id,bag_id,workshop_id,bag_quantity,note,payload,created_by,due_on)
 values(cid,p_request_key,p_order_id,bid,p_workshop_id,p_bag_quantity,p_note,requested,auth.uid(),p_due_on) returning id into kid;
 for t in select value from jsonb_array_elements(templates) loop
  select count(*) into item_count from jsonb_array_elements(p_items) x
   where (x->>'template_item_id')::uuid in ((t->>'id')::uuid,coalesce((t->>'source_id')::uuid,(t->>'id')::uuid));
  if item_count<>1 then raise exception using errcode='22023',message='Informe cada item ativo do checklist uma única vez.';end if;
  expected:=(t->>'quantity_per_unit')::numeric*p_bag_quantity;
  if expected is null or expected<0 or expected>='Infinity'::numeric then raise exception using errcode='22023',message='Quantidade total calculada inválida.';end if;
  insert into public.shipment_kit_items(company_id,kit_id,template_item_id,production_order_checklist_item_id,material_id,unit_id,label,unit_symbol,position,expected_quantity,input_type)
  values(cid,kid,null,(t->>'id')::uuid,(t->>'material')::uuid,(t->>'unit')::uuid,t->>'label',t->>'symbol',(t->>'position')::integer,expected,t->>'input_type');
 end loop;
 insert into public.shipment_deadline_events(company_id,kit_id,request_key,due_on,reason,event_type,created_by)
 values(cid,kid,p_request_key,p_due_on,'Prazo definido na criação da remessa.','initial',auth.uid());
 return jsonb_build_object('kit_id',kid);
end $$;
revoke all on function public.create_shipment_kit(uuid,uuid,uuid,numeric,jsonb,text,date) from public,anon,authenticated;
grant execute on function public.create_shipment_kit(uuid,uuid,uuid,numeric,jsonb,text,date) to authenticated;

-- Keep the caller's manual flag separate from the automatically derived flag so replay payloads stay exact.
create table public.shipment_kit_review_requests (
 company_id uuid not null references public.companies(id),
 request_key uuid not null,
 kit_id uuid not null,
 requested_incomplete boolean not null,
 created_at timestamptz not null default now(),
 primary key(company_id,request_key),
 foreign key(company_id,kit_id) references public.shipment_kits(company_id,id) on delete cascade
);
alter table public.shipment_kit_review_requests enable row level security;
revoke all on public.shipment_kit_review_requests from public,anon,authenticated;

-- An unchecked expected quantity becomes an audited incomplete-kit event automatically.
create or replace function public.submit_shipment_checklist_review(
 p_request_key uuid,p_kit_id uuid,p_answers jsonb,p_note text default null,p_incomplete boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 cid uuid; prior public.kit_checklist_submissions; result_data jsonb; sid uuid; dispatch_type text;
 parent_id uuid; lifecycle_status text; effective_incomplete boolean; prior_requested_incomplete boolean;
begin
 cid:=bagsync_private.lock_company(array['gerente_logistico']);
 if p_incomplete is null then raise exception using errcode='22023',message='Flag de revisão inválida.';end if;
 perform 1 from public.shipment_kits where company_id=cid and id=p_kit_id and excluded_at is null for update;
 if not found then raise exception using errcode='22023',message='Remessa inválida ou arquivada.';end if;
 select * into prior from public.kit_checklist_submissions where company_id=cid and request_key=p_request_key;
 select r.requested_incomplete into prior_requested_incomplete from public.shipment_kit_review_requests r where r.company_id=cid and r.request_key=p_request_key;
 if prior_requested_incomplete is not null and prior_requested_incomplete is distinct from coalesce(p_incomplete,false) then
  raise exception using errcode='22023',message='Chave já usada com outros dados.';
 end if;
 if not found then
  select status into lifecycle_status from public.shipment_kit_complements where company_id=cid and kit_id=p_kit_id;
  if lifecycle_status='em_rota' then raise exception using errcode='22023',message='O complemento já está na rota. Aguarde a confirmação do motorista.';end if;
  if lifecycle_status='concluido' then raise exception using errcode='22023',message='Este pedido já teve o complemento entregue.';end if;
 end if;
 result_data:=public.submit_shipment_checklist(p_request_key,p_kit_id,p_answers,p_note);
 sid:=(result_data->>'submission_id')::uuid;
 select e.incomplete into effective_incomplete from public.shipment_kit_review_events e
  where e.company_id=cid and e.request_key=p_request_key;
 if effective_incomplete is null then
  effective_incomplete:=coalesce(p_incomplete,false) or exists(
   select 1 from public.shipment_kit_item_progress p where p.company_id=cid and p.kit_id=p_kit_id and p.remaining_quantity>0
  );
 end if;
 perform public.set_shipment_kit_review(p_request_key,p_kit_id,effective_incomplete,p_note);
 insert into public.shipment_kit_review_requests(company_id,request_key,kit_id,requested_incomplete)
 values(cid,p_request_key,p_kit_id,coalesce(p_incomplete,false)) on conflict(company_id,request_key) do nothing;
 select s.dispatch_type,s.complement_of_submission_id into dispatch_type,parent_id
  from public.kit_checklist_submissions s where s.company_id=cid and s.id=sid;
 select c.status into lifecycle_status from public.shipment_kit_complements c where c.company_id=cid and c.kit_id=p_kit_id;
 return result_data||jsonb_build_object(
  'kit_status',(select status from public.shipment_kit_status where company_id=cid and kit_id=p_kit_id),
  'dispatch_type',dispatch_type,'complement_of_submission_id',parent_id,'complement_status',lifecycle_status
 );
end $$;
revoke all on function public.submit_shipment_checklist_review(uuid,uuid,jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.submit_shipment_checklist_review(uuid,uuid,jsonb,text,boolean) to authenticated;

notify pgrst,'reload schema';
