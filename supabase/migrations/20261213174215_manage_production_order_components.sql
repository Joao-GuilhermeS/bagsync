-- Remoção segura de componentes não iniciados e visibilidade somente dos ativos.
alter table public.production_orders
 add column archived_at timestamptz,
 add column archived_by uuid references auth.users(id),
 add column archive_request_key uuid,
 add constraint production_orders_archive_fields_check
  check ((archived_at is null and archived_by is null and archive_request_key is null)
      or (archived_at is not null and archived_by is not null and archive_request_key is not null));

create unique index production_orders_archive_request_idx
 on public.production_orders(company_id,archive_request_key) where archive_request_key is not null;

-- Reusar o nome de um componente arquivado não cria duplicidade ativa.
drop index public.production_orders_component_name_idx;
create unique index production_orders_component_name_idx
 on public.production_orders(company_id,group_id,lower(btrim(component_name)))
 where group_id is not null and archived_at is null;

create or replace function public.archive_production_component(p_request_key uuid,p_order_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cid uuid; component public.production_orders; previous public.production_orders;
begin
 perform bagsync_private.require_feature('pedidos');
 cid:=bagsync_private.lock_company(array['gerente_logistico']);
 if p_request_key is null or p_order_id is null then
  raise exception using errcode='22023',message='Componente e chave de remoção obrigatórios.';
 end if;

 select * into previous from public.production_orders
  where company_id=cid and archive_request_key=p_request_key;
 if found then
  if previous.id is distinct from p_order_id then
   raise exception using errcode='22023',message='Chave já usada para outro componente.';
  end if;
  return jsonb_build_object('order_id',previous.id,'archived',true);
 end if;

 select * into component from public.production_orders
  where company_id=cid and id=p_order_id for update;
 if not found or component.group_id is null then
  raise exception using errcode='22023',message='Componente do pedido não encontrado.';
 end if;
 if component.archived_at is not null then
  raise exception using errcode='22023',message='Este componente já foi removido do pedido.';
 end if;
 if exists(select 1 from public.shipment_kits where company_id=cid and order_id=p_order_id)
  or exists(select 1 from public.inventory_operations where company_id=cid and order_id=p_order_id)
  or exists(select 1 from public.production_notes where company_id=cid and order_id=p_order_id) then
  raise exception using errcode='22023',message='Este componente já tem expedição ou histórico e não pode ser removido.';
 end if;

 update public.production_orders set archived_at=now(),archived_by=auth.uid(),archive_request_key=p_request_key
  where company_id=cid and id=p_order_id;
 return jsonb_build_object('order_id',p_order_id,'archived',true);
end $$;
revoke all on function public.archive_production_component(uuid,uuid) from public,anon,authenticated;
grant execute on function public.archive_production_component(uuid,uuid) to authenticated;
comment on function public.archive_production_component(uuid,uuid) is
 'Retira um componente ainda sem histórico operacional da composição ativa, preservando o registro e impedindo seu uso em novas remessas.';
comment on column public.production_orders.archived_at is
 'Data da remoção lógica de um componente sem expedição/operações; o histórico não é apagado.';

-- O bloqueio também vale para chamadas legadas/RPCs que tentem usar ID arquivado.
create function bagsync_private.require_active_production_order() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.order_id is not null and exists(
  select 1 from public.production_orders
  where company_id=new.company_id and id=new.order_id and archived_at is not null
 ) then
  raise exception using errcode='22023',message='Este modelo foi removido da composição e não aceita novas operações.';
 end if;
 return new;
end $$;
revoke all on function bagsync_private.require_active_production_order() from public,anon,authenticated;
create trigger shipment_kits_active_order before insert on public.shipment_kits
 for each row execute function bagsync_private.require_active_production_order();
create trigger inventory_operations_active_order before insert on public.inventory_operations
 for each row execute function bagsync_private.require_active_production_order();
create trigger production_notes_active_order before insert on public.production_notes
 for each row execute function bagsync_private.require_active_production_order();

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
 coalesce(r.quantity,0)>o.expected_quantity as excess_receipt,o.archived_at
from public.production_orders o
join public.bags b on b.company_id=o.company_id and b.id=o.bag_id
left join received r on r.company_id=o.company_id and r.order_id=o.id
left join distributed d on d.company_id=o.company_id and d.order_id=o.id;

create or replace view public.production_order_overview with(security_invoker=true) as
select g.company_id,g.id,g.name,g.created_at,true as grouped,count(p.id) as component_count,
 coalesce(sum(p.expected_quantity),0) as expected_quantity,coalesce(sum(p.received_quantity),0) as received_quantity,
 coalesce(sum(greatest(p.remaining_quantity,0)),0) as remaining_quantity,
 coalesce(bool_or(p.excess_receipt),false) as excess_receipt,
 coalesce(string_agg(p.component_name,' · ' order by p.created_at,p.id),'') as components
from public.production_order_groups g
left join public.production_component_progress p on p.company_id=g.company_id and p.group_id=g.id and p.archived_at is null
group by g.company_id,g.id,g.name,g.created_at
union all
select p.company_id,p.id,p.name,p.created_at,false,1::bigint,p.expected_quantity,p.received_quantity,
 greatest(p.remaining_quantity,0),p.excess_receipt,p.model_name
from public.production_component_progress p where p.group_id is null and p.archived_at is null;

notify pgrst,'reload schema';
