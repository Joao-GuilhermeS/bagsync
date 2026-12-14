-- Remove o modelo e seus templates quando não houver operação/histórico vinculado.
create function public.delete_bag_model(p_bag_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cid uuid;
begin
 perform bagsync_private.require_feature('cadastros');
 cid:=bagsync_private.lock_company(array['gerente_logistico']);
 if p_bag_id is null then
  raise exception using errcode='22023',message='Selecione um modelo válido.';
 end if;

 perform 1 from public.bags b
 where b.company_id=cid and b.id=p_bag_id for update;
 if not found then
  return jsonb_build_object('deleted',true);
 end if;

 if exists(select 1 from public.production_orders o where o.company_id=cid and o.bag_id=p_bag_id)
  or exists(select 1 from public.shipment_kits k where k.company_id=cid and k.bag_id=p_bag_id)
  or exists(select 1 from public.stock_movements m where m.company_id=cid and m.bag_id=p_bag_id) then
  raise exception using errcode='23503',message='Este modelo ainda está vinculado a pedidos, expedições ou movimentos de estoque. Remova primeiro os pedidos vinculados ou preserve o histórico.';
 end if;

 -- Ficha técnica e checklist são configuração pertencente ao modelo, não histórico.
 delete from public.bag_materials bm where bm.company_id=cid and bm.bag_id=p_bag_id;
 delete from public.bag_checklist_items ci where ci.company_id=cid and ci.bag_id=p_bag_id;
 delete from public.bags b where b.company_id=cid and b.id=p_bag_id;
 return jsonb_build_object('deleted',true);
end $$;
revoke all on function public.delete_bag_model(uuid) from public,anon,authenticated;
grant execute on function public.delete_bag_model(uuid) to authenticated;
comment on function public.delete_bag_model(uuid) is
 'Exclui um modelo sem pedidos, remessas ou movimentos de estoque, removendo ficha técnica e checklist globais associados. Requer gerente logístico e permissão cadastros.';
