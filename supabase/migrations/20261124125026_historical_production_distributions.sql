-- Saldo inicial de peças já distribuídas, sem simular uma saída de insumos.
alter table public.shipment_kits add column historical_distributed_on date
 check(historical_distributed_on is null or historical_distributed_on between date '0001-01-01' and date '9999-12-31');
comment on column public.shipment_kits.historical_distributed_on is 'Data operacional informada de distribuição histórica. Não representa conferência, transporte ou saída de estoque registrados no sistema. created_at preserva o momento da importação.';

create function public.register_historical_distribution(
 p_request_key uuid,p_order_id uuid,p_workshop_id uuid,p_quantity numeric,p_distributed_on date,p_note text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare cid uuid; existing public.shipment_kits; model uuid; result_id uuid; requested jsonb;
begin
 perform bagsync_private.require_feature('pedidos');
 cid:=bagsync_private.lock_company(array['gerente_logistico']);
 if p_request_key is null or p_order_id is null or p_workshop_id is null or p_quantity is null
  or p_quantity<=0 or p_quantity>='Infinity'::numeric or p_quantity<>trunc(p_quantity)
  or p_distributed_on is null or not isfinite(p_distributed_on)
  or p_distributed_on>(now() at time zone 'America/Sao_Paulo')::date
  or p_note is null or length(btrim(p_note)) not between 1 and 2000 then
  raise exception using errcode='22023',message='Informe quantidade inteira positiva, data passada/atual e origem do histórico.';
 end if;
 requested:=jsonb_build_object('source','historical_distribution','order',p_order_id,'workshop',p_workshop_id,
  'quantity',p_quantity::text,'distributed_on',p_distributed_on,'note',btrim(p_note));
 select * into existing from public.shipment_kits where company_id=cid and request_key=p_request_key;
 if found then
  if existing.payload is distinct from requested then raise exception using errcode='22023',message='Chave usada com outra distribuição.';end if;
  return jsonb_build_object('kit_id',existing.id);
 end if;
 select bag_id into model from public.production_orders where company_id=cid and id=p_order_id;
 if model is null or not exists(select from public.workshops where company_id=cid and id=p_workshop_id) then
  raise exception using errcode='22023',message='Pedido ou facção inválidos.';
 end if;
 insert into public.shipment_kits(company_id,request_key,order_id,bag_id,workshop_id,bag_quantity,note,payload,created_by,historical_distributed_on)
 values(cid,p_request_key,p_order_id,model,p_workshop_id,p_quantity,btrim(p_note),requested,auth.uid(),p_distributed_on)
 returning id into result_id;
 return jsonb_build_object('kit_id',result_id);
end $$;
revoke all on function public.register_historical_distribution(uuid,uuid,uuid,numeric,date,text) from public,anon,authenticated;
grant execute on function public.register_historical_distribution(uuid,uuid,uuid,numeric,date,text) to authenticated;

create or replace view public.production_kit_distribution with(security_invoker=true) as
with deliveries as (
 select d.company_id,d.kit_id,min(o.created_at) as distributed_at,max(o.created_at) as last_delivery_at,count(*) as delivery_count
 from public.kit_deliveries d join public.inventory_operations o on o.company_id=d.company_id and o.id=d.operation_id
 left join public.inventory_operations r on r.company_id=o.company_id and r.reversal_of=o.id
 where r.id is null group by d.company_id,d.kit_id
)
select k.company_id,k.id as kit_id,k.order_id,k.workshop_id,k.bag_id,k.bag_quantity,k.created_at,
 coalesce(k.historical_distributed_on::timestamp at time zone 'America/Sao_Paulo',d.distributed_at) as distributed_at,
 d.last_delivery_at,coalesce(d.delivery_count,0) as delivery_count,k.historical_distributed_on
from public.shipment_kits k left join deliveries d on d.company_id=k.company_id and d.kit_id=k.id;

-- Histórico sem materiais não é kit completo nem kit incompleto a conferir.
create or replace view public.shipment_kit_status with(security_invoker=true) as
select k.company_id,k.id as kit_id,count(p.kit_item_id) as item_count,
 count(p.kit_item_id) filter(where p.remaining_quantity>0) as pending_items,
 case when count(p.kit_item_id)=0 or count(p.kit_item_id) filter(where p.remaining_quantity>0)>0
 or coalesce((select e.incomplete from public.shipment_kit_review_events e where e.company_id=k.company_id and e.kit_id=k.id order by e.sequence desc limit 1),false)
 then 'incompleto' else 'completo' end as status
from public.shipment_kits k left join public.shipment_kit_item_progress p on p.company_id=k.company_id and p.kit_id=k.id
where k.historical_distributed_on is null group by k.company_id,k.id;

-- Ajustes pontuais nos corpos vigentes preservam todas as validações e permissões anteriores.
do $$
declare body text; marker text; signature regprocedure; offset_at integer;
begin
 signature:='public.register_inventory_operation(uuid,text,uuid,uuid,jsonb,uuid,text,uuid)'::regprocedure;
 select pg_get_functiondef(signature) into body;
 marker:='if not exists(select 1 from public.kit_deliveries d where';
 if strpos(body,marker)=0 then raise exception 'Guarda de recolhimento não encontrada';end if;
 body:=replace(body,marker,'if k.historical_distributed_on is null and not exists(select 1 from public.kit_deliveries d where');
 execute body;
 signature:='public.production_tracking_history(uuid,uuid,uuid,text,integer)'::regprocedure;
 select pg_get_functiondef(signature) into body;
 marker:='last_delivery_at,delivery_count::text';
 if strpos(body,marker)=0 then raise exception 'Histórico de distribuição não encontrado';end if;
 execute replace(body,marker,'last_delivery_at,delivery_count::text,historical_distributed_on');
 foreach signature in array array[
  'public.record_kit_delivery(uuid,uuid,jsonb,text)'::regprocedure,
  'public.submit_shipment_checklist(uuid,uuid,jsonb,text)'::regprocedure
 ] loop
  select pg_get_functiondef(signature) into body;
  offset_at:=strpos(body,E'\nbegin\n');
  if offset_at=0 then raise exception 'Corpo de conferência não encontrado: %',signature;end if;
  body:=overlay(body placing E'\nbegin\n if exists(select from public.shipment_kits where id=p_kit_id and company_id=(select company_id from public.company_users where user_id=auth.uid()) and historical_distributed_on is not null) then\n raise exception using errcode=\'22023\',message=\'Distribuição histórica não permite emitir saída de materiais ou checklist.\';\n end if;\n' from offset_at for length(E'\nbegin\n'));
  execute body;
 end loop;
end $$;
comment on view public.production_kit_distribution is 'Distribuição operacional na primeira saída válida ou data explícita de saldo inicial histórico. Horário normalizado de Brasília apenas para compatibilidade; histórico tem precisão de data, não de hora.';
notify pgrst,'reload schema';
