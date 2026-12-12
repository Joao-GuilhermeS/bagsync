-- Checklists editáveis por componente do pedido; o checklist global fica como modelo padrão.
create table public.production_order_checklist_items (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id),
 production_order_id uuid not null,
 source_template_item_id uuid,
 material_id uuid not null,
 label text not null check(length(btrim(label)) between 1 and 120),
 position integer not null default 0 check(position>=0),
 active boolean not null default true,
 input_type text check(input_type in ('checkbox','text')),
 default_quantity numeric not null default 0 check(default_quantity>=0 and default_quantity<'Infinity'::numeric),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(company_id,id),
 foreign key(company_id,production_order_id) references public.production_orders(company_id,id) on delete cascade,
 foreign key(company_id,source_template_item_id) references public.bag_checklist_items(company_id,id) on delete set null(source_template_item_id),
 foreign key(company_id,material_id) references public.materials(company_id,id)
);
create index production_order_checklist_order_idx on public.production_order_checklist_items(company_id,production_order_id,position,id);
create unique index production_order_checklist_source_idx on public.production_order_checklist_items(company_id,production_order_id,source_template_item_id) where source_template_item_id is not null;
alter table public.production_order_checklist_items enable row level security;
revoke all on public.production_order_checklist_items from public,anon,authenticated;
grant select,insert,update,delete on public.production_order_checklist_items to authenticated;
create policy production_order_checklist_read on public.production_order_checklist_items for select to authenticated
 using(company_id in(select company_id from public.company_users where user_id=(select auth.uid())));
create policy production_order_checklist_insert on public.production_order_checklist_items for insert to authenticated
 with check(company_id in(select company_id from public.company_users where user_id=(select auth.uid()) and role='gerente_logistico') and public.has_permission('cadastros'));
create policy production_order_checklist_update on public.production_order_checklist_items for update to authenticated
 using(company_id in(select company_id from public.company_users where user_id=(select auth.uid()) and role='gerente_logistico') and public.has_permission('cadastros'))
 with check(company_id in(select company_id from public.company_users where user_id=(select auth.uid()) and role='gerente_logistico') and public.has_permission('cadastros'));
create policy production_order_checklist_delete on public.production_order_checklist_items for delete to authenticated
 using(company_id in(select company_id from public.company_users where user_id=(select auth.uid()) and role='gerente_logistico') and public.has_permission('cadastros'));

-- Preserve a copy of the current model checklist for every existing component.
insert into public.production_order_checklist_items(company_id,production_order_id,source_template_item_id,material_id,label,position,active,input_type,default_quantity)
select o.company_id,o.id,t.id,t.material_id,t.label,t.position,t.active,t.input_type,t.default_quantity
from public.production_orders o join public.bag_checklist_items t on t.company_id=o.company_id and t.bag_id=o.bag_id;

-- New production components receive the current model checklist as an editable copy.
create function bagsync_private.seed_production_order_checklist() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.production_order_checklist_items(company_id,production_order_id,source_template_item_id,material_id,label,position,active,input_type,default_quantity)
 select new.company_id,new.id,t.id,t.material_id,t.label,t.position,t.active,t.input_type,t.default_quantity
 from public.bag_checklist_items t where t.company_id=new.company_id and t.bag_id=new.bag_id
 on conflict do nothing;
 return new;
end $$;
revoke all on function bagsync_private.seed_production_order_checklist() from public,anon,authenticated;
create trigger production_order_checklist_seed after insert on public.production_orders
 for each row execute function bagsync_private.seed_production_order_checklist();

alter table public.shipment_kit_items add column production_order_checklist_item_id uuid;
alter table public.shipment_kit_items add constraint shipment_kit_items_order_checklist_fk
 foreign key(company_id,production_order_checklist_item_id)
 references public.production_order_checklist_items(company_id,id) on delete set null(production_order_checklist_item_id);
create index shipment_kit_items_order_checklist_idx on public.shipment_kit_items(company_id,production_order_checklist_item_id);

-- Build a remessa from the selected component's checklist copy and keep the shipment snapshot immutable.
create or replace function public.create_shipment_kit(
 p_request_key uuid,p_order_id uuid,p_workshop_id uuid,p_bag_quantity numeric,p_items jsonb,p_note text default null,p_due_on date default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 cid uuid; bid uuid; kid uuid; templates jsonb; t jsonb; expected numeric; requested jsonb;
 existing public.shipment_kits; initial_date date;
begin
 cid:=bagsync_private.lock_company(array['gerente_logistico']);
 if p_request_key is null or p_items is null or jsonb_typeof(p_items)<>'array' then
  raise exception using errcode='22023',message='Chave e itens obrigatórios.';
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
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'source_id',t.source_template_item_id,'material',t.material_id,'unit',m.unit_id,'label',t.label,'symbol',u.symbol,'position',t.position,'input_type',t.input_type) order by t.position,t.id),'[]'::jsonb)
 into templates from public.production_order_checklist_items t
 join public.materials m on m.company_id=t.company_id and m.id=t.material_id
 join public.measurement_units u on u.company_id=m.company_id and u.id=m.unit_id
 where t.company_id=cid and t.production_order_id=p_order_id and t.active;
 if exists(select 1 from jsonb_array_elements(templates) e where e->>'input_type' is null) then
  raise exception using errcode='22023',message='Configure o tipo de resposta dos itens ativos do checklist do pedido.';
 end if;
 if jsonb_array_length(templates)=0 or jsonb_array_length(templates)<>jsonb_array_length(p_items) then
  raise exception using errcode='22023',message='Informe a previsão manual de todos os itens do checklist do pedido.';
 end if;
 if (select count(distinct (x->>'template_item_id')::uuid) from jsonb_array_elements(p_items) x)<>jsonb_array_length(p_items) then
  raise exception using errcode='22023',message='Itens inválidos ou repetidos.';
 end if;
 insert into public.shipment_kits(company_id,request_key,order_id,bag_id,workshop_id,bag_quantity,note,payload,created_by,due_on)
 values(cid,p_request_key,p_order_id,bid,p_workshop_id,p_bag_quantity,p_note,requested,auth.uid(),p_due_on) returning id into kid;
 for t in select value from jsonb_array_elements(templates) loop
  select (x->>'expected_quantity')::numeric into expected from jsonb_array_elements(p_items) x where (x->>'template_item_id')::uuid=(t->>'id')::uuid;
  if not found and t->>'source_id' is not null then
   select (x->>'expected_quantity')::numeric into expected from jsonb_array_elements(p_items) x where (x->>'template_item_id')::uuid=(t->>'source_id')::uuid;
  end if;
  if expected is null or expected<0 or expected>='Infinity'::numeric then raise exception using errcode='22023',message='Previsão manual inválida.';end if;
  insert into public.shipment_kit_items(company_id,kit_id,template_item_id,production_order_checklist_item_id,material_id,unit_id,label,unit_symbol,position,expected_quantity,input_type)
  values(cid,kid,null,(t->>'id')::uuid,(t->>'material')::uuid,(t->>'unit')::uuid,t->>'label',t->>'symbol',(t->>'position')::integer,expected,t->>'input_type');
 end loop;
 insert into public.shipment_deadline_events(company_id,kit_id,request_key,due_on,reason,event_type,created_by)
 values(cid,kid,p_request_key,p_due_on,'Prazo definido na criação da remessa.','initial',auth.uid());
 return jsonb_build_object('kit_id',kid);
end $$;
revoke all on function public.create_shipment_kit(uuid,uuid,uuid,numeric,jsonb,text,date) from public,anon,authenticated;
grant execute on function public.create_shipment_kit(uuid,uuid,uuid,numeric,jsonb,text,date) to authenticated;

comment on table public.production_order_checklist_items is 'Cópia editável do checklist padrão vinculada ao componente do pedido. Remessas guardam snapshots próprios.';
comment on column public.production_order_checklist_items.source_template_item_id is 'Item global usado como ponto de partida; alterações por pedido não alteram o modelo global.';

-- Keep historical distributions out of the live checklist status view.
create or replace view public.shipment_kit_status with(security_invoker=true) as
select k.company_id,k.id as kit_id,count(p.kit_item_id) as item_count,
 count(p.kit_item_id) filter(where p.remaining_quantity>0) as pending_items,
 case when count(p.kit_item_id)=0 or count(p.kit_item_id) filter(where p.remaining_quantity>0)>0
  or coalesce((select e.incomplete from public.shipment_kit_review_events e where e.company_id=k.company_id and e.kit_id=k.id order by e.sequence desc limit 1),false)
  then 'incompleto' else 'completo' end as status
from public.shipment_kits k
left join public.shipment_kit_item_progress p on p.company_id=k.company_id and p.kit_id=k.id
where k.excluded_at is null and k.historical_distributed_on is null
group by k.company_id,k.id;

-- A saved checklist with every item pending is not an issued delivery card.
create or replace view public.shipment_dispatches with(security_invoker=true) as
select s.company_id,s.id as submission_id,s.kit_id,s.operation_id,s.created_at as issued_at,s.note,
 k.order_id,k.workshop_id,k.bag_id,k.bag_quantity,
 c.id as confirmation_id,c.created_at as delivered_at,c.note as delivery_note,
 case when r.id is not null then 'estornado' when c.id is not null then 'entregue' else 'a_entregar' end as delivery_status
from public.kit_checklist_submissions s
join public.shipment_kits k on k.company_id=s.company_id and k.id=s.kit_id
left join public.shipment_delivery_confirmations c on c.company_id=s.company_id and c.submission_id=s.id
left join public.inventory_operations r on r.company_id=s.company_id and r.reversal_of=s.operation_id
where k.excluded_at is null and exists(
 select 1 from public.kit_checklist_answers a where a.company_id=s.company_id and a.submission_id=s.id and a.quantity>0
);
comment on view public.shipment_dispatches is 'Cartões de entrega somente para conferências com quantidade expedida; checklists pendentes não liberam card ao motorista.';
notify pgrst,'reload schema';
