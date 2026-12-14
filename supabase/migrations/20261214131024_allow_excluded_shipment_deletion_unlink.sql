-- Permite apenas desvincular romaneios durante a exclusão integral do pedido.
-- Toda alteração de dados de uma expedição arquivada continua bloqueada.
create or replace function bagsync_private.reject_excluded_shipment_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare target_kit uuid;
begin
 if tg_table_name='shipment_delivery_confirmations' then
  select s.kit_id into target_kit from public.kit_checklist_submissions s
  where s.company_id=new.company_id and s.id=new.submission_id;
 else target_kit:=new.kit_id;
 end if;
 if exists(select 1 from public.shipment_kits k where k.company_id=new.company_id and k.id=target_kit and k.excluded_at is not null) then
  -- A RPC de exclusão limpa somente a referência cruzada do complemento antes
  -- de remover todo o histórico. Nenhum outro campo da submissão pode mudar.
  if tg_op='UPDATE'
   and tg_table_name='kit_checklist_submissions'
   and old.complement_of_submission_id is not null
   and new.complement_of_submission_id is null
   and (to_jsonb(new)-'complement_of_submission_id')=(to_jsonb(old)-'complement_of_submission_id') then
   return new;
  end if;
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
