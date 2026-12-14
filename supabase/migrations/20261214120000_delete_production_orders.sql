-- Exclusão definitiva de pedido e de todo o histórico operacional vinculado.
create function public.delete_production_order(p_order_id uuid,p_confirmation text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 cid uuid;
 target_group_id uuid;
 target_order_id uuid;
 target_name text;
 order_ids uuid[]:='{}'::uuid[];
 kit_ids uuid[]:='{}'::uuid[];
 operation_ids uuid[]:='{}'::uuid[];
 submission_ids uuid[]:='{}'::uuid[];
 component_count integer:=0;
begin
 perform bagsync_private.require_feature('pedidos');
 cid:=bagsync_private.lock_company(array['gerente_logistico']);
 if p_order_id is null or p_confirmation is null then
  raise exception using errcode='22023',message='Selecione o pedido e confirme o nome completo.';
 end if;

 select g.id,g.name into target_group_id,target_name
 from public.production_order_groups g where g.company_id=cid and g.id=p_order_id for update;
 if found then
  select coalesce(array_agg(o.id order by o.id),'{}'::uuid[]) into order_ids
  from public.production_orders o where o.company_id=cid and o.group_id=target_group_id;
 else
  select o.name,o.id into target_name,target_order_id
  from public.production_orders o
  where o.company_id=cid and o.id=p_order_id and o.group_id is null for update;
  if not found then
   -- Repetir após uma resposta perdida é seguro: a intenção já foi concluída.
   return jsonb_build_object('deleted',true,'components',0);
  end if;
  order_ids:=array[target_order_id];
 end if;

 if btrim(p_confirmation) is distinct from target_name then
  raise exception using errcode='22023',message='O nome digitado não corresponde ao pedido.';
 end if;
 component_count:=cardinality(order_ids);

 select coalesce(array_agg(k.id order by k.id),'{}'::uuid[]) into kit_ids
 from public.shipment_kits k where k.company_id=cid and k.order_id=any(order_ids);

 -- Inclui os movimentos do pedido/remessas e todos os respectivos estornos.
 with recursive related(id) as (
  select o.id from public.inventory_operations o
  where o.company_id=cid and (
   o.order_id=any(order_ids)
   or exists(select 1 from public.kit_deliveries d where d.company_id=cid and d.operation_id=o.id and d.kit_id=any(kit_ids))
   or exists(select 1 from public.shipment_receipts r where r.company_id=cid and r.operation_id=o.id and r.kit_id=any(kit_ids))
   or exists(select 1 from public.kit_checklist_submissions s where s.company_id=cid and s.operation_id=o.id and s.kit_id=any(kit_ids))
  )
  union
  select case when o.id=r.id then o.reversal_of else o.id end
  from related r join public.inventory_operations o on o.company_id=cid and (o.id=r.id or o.reversal_of=r.id)
  where case when o.id=r.id then o.reversal_of else o.id end is not null
 ) select coalesce(array_agg(id),'{}'::uuid[]) into operation_ids from related;

 select coalesce(array_agg(s.id order by s.id),'{}'::uuid[]) into submission_ids
 from public.kit_checklist_submissions s
 where s.company_id=cid and (s.kit_id=any(kit_ids) or s.operation_id=any(operation_ids));

 delete from public.shipment_kit_complement_events e
 where e.company_id=cid and (e.kit_id=any(kit_ids) or e.submission_id=any(submission_ids));
 delete from public.shipment_kit_complements c
 where c.company_id=cid and (c.kit_id=any(kit_ids) or c.original_submission_id=any(submission_ids) or c.latest_complement_submission_id=any(submission_ids));
 delete from public.shipment_delivery_confirmations d
 where d.company_id=cid and d.submission_id=any(submission_ids);
 delete from public.shipment_kit_review_events e where e.company_id=cid and e.kit_id=any(kit_ids);
 delete from public.shipment_deadline_events e where e.company_id=cid and e.kit_id=any(kit_ids);
 delete from public.shipment_kit_exclusions e where e.company_id=cid and e.kit_id=any(kit_ids);
 delete from public.kit_checklist_answers a
 where a.company_id=cid and (a.kit_id=any(kit_ids) or a.submission_id=any(submission_ids));
 delete from public.kit_delivery_items i
 where i.company_id=cid and (i.kit_id=any(kit_ids) or i.operation_id=any(operation_ids));
 delete from public.kit_deliveries d
 where d.company_id=cid and (d.kit_id=any(kit_ids) or d.operation_id=any(operation_ids));
 delete from public.shipment_receipts r
 where r.company_id=cid and (r.kit_id=any(kit_ids) or r.operation_id=any(operation_ids));

 -- Romaneios podem apontar entre si como complemento; retire esses vínculos antes da exclusão.
 update public.kit_checklist_submissions s set complement_of_submission_id=null
 where s.company_id=cid and s.id=any(submission_ids) and s.complement_of_submission_id is not null;
 delete from public.kit_checklist_submissions s
 where s.company_id=cid and s.id=any(submission_ids);
 delete from public.shipment_kit_items i where i.company_id=cid and i.kit_id=any(kit_ids);
 delete from public.shipment_kits k where k.company_id=cid and k.id=any(kit_ids);

 delete from public.stock_movements m where m.company_id=cid and m.operation_id=any(operation_ids);
 delete from public.inventory_operations o
 where o.company_id=cid and o.id=any(operation_ids) and o.reversal_of is not null;
 delete from public.inventory_operations o where o.company_id=cid and o.id=any(operation_ids);
 delete from public.production_notes n where n.company_id=cid and n.order_id=any(order_ids);
 delete from public.production_order_checklist_items i where i.company_id=cid and i.production_order_id=any(order_ids);
 delete from public.production_component_batches b where b.company_id=cid and b.group_id=target_group_id;
 delete from public.production_orders o where o.company_id=cid and o.id=any(order_ids);
 if target_group_id is not null then
  delete from public.production_order_groups g where g.company_id=cid and g.id=target_group_id;
 end if;

 return jsonb_build_object('deleted',true,'components',component_count);
end $$;
revoke all on function public.delete_production_order(uuid,text) from public,anon,authenticated;
grant execute on function public.delete_production_order(uuid,text) to authenticated;
comment on function public.delete_production_order(uuid,text) is
 'Exclui definitivamente um pedido e componentes, checklists, expedições, entregas, recolhimentos, operações, movimentos de estoque e históricos vinculados. Requer Gerente Logístico, permissão pedidos e confirmação do nome.';
