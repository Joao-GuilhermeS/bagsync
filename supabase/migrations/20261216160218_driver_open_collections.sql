-- O saldo é apurado na remessa expedida, sem compensar entre pedidos ou facções.
create index shipment_kits_model_workshop_idx on public.shipment_kits(company_id,bag_id,workshop_id);

create view public.driver_open_receipts with(security_invoker=true) as
select p.company_id,p.kit_id,p.order_id,p.bag_id,p.workshop_id,p.bag_quantity,
 p.remaining_quantity,p.due_on,o.name as order_name
from public.shipment_receipt_progress p
join public.production_orders o on o.company_id=p.company_id and o.id=p.order_id
where o.archived_at is null and p.distributed_at is not null and p.remaining_quantity::numeric>0;

create view public.driver_collection_models with(security_invoker=true) as
select distinct b.company_id,b.id,b.name
from public.driver_open_receipts p
join public.bags b on b.company_id=p.company_id and b.id=p.bag_id;

create view public.driver_collection_workshops with(security_invoker=true) as
select distinct w.company_id,p.bag_id,w.id,w.name
from public.driver_open_receipts p
join public.workshops w on w.company_id=p.company_id and w.id=p.workshop_id;

revoke all on public.driver_open_receipts,public.driver_collection_models,public.driver_collection_workshops from public,anon;
grant select on public.driver_open_receipts,public.driver_collection_models,public.driver_collection_workshops to authenticated;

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
 perform bagsync_private.require_feature('motorista');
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
 -- Após o lock e o replay, revalida o saldo para uma nova intenção.
 if not exists(select 1 from public.driver_open_receipts p
  where p.company_id=cid and p.kit_id=k.id and p.order_id=p_order_id and p.workshop_id=p_workshop_id) then
  raise exception using errcode='PDR01',message='A remessa não tem mais saldo a recolher.';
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
