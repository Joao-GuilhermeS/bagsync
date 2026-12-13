-- Only a positive checklist quantity starts operational distribution.
-- Stock movements remain optional and do not gate route cards.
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
  and exists(select 1 from public.kit_checklist_answers a where a.company_id=s.company_id and a.submission_id=s.id and a.quantity>0)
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

comment on view public.production_kit_distribution is
 'Distribuição operacional começa na primeira conferência com quantidade positiva. A expedição não depende nem movimenta o estoque físico de materiais; complementos não duplicam a quantidade.';
notify pgrst,'reload schema';
