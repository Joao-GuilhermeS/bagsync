-- EXCLUSIVO BagSync ppgeveafuhgoymtvvrya / LIRA SERVICES.
-- Limpeza administrativa autorizada em escopo; execução permanente exige confirmação final.
-- Preserva empresa, Auth, vínculos, permissões, auditoria de acessos e unidades.
-- Backup local: tmp/pdfs/backups/20261123/lira-services-before-reset.csv (não versionar).
-- Por padrão SIMULA e desfaz tudo. Não é migration de estrutura.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
create temporary table reset_results(tabela text, removidos bigint) on commit drop;
do $$
declare
 tenant constant uuid := 'abd23955-cf67-4354-8d67-ae0b7dbec40f';
 tables constant text[] := array[
  'shipment_delivery_confirmations','shipment_receipts','shipment_deadline_events',
  'shipment_kit_review_events','kit_checklist_answers','kit_checklist_submissions',
  'kit_delivery_items','kit_deliveries','stock_movements','production_notes',
  'shipment_kit_items','shipment_kits','inventory_operations','production_orders',
  'bag_materials','bag_checklist_items','bags','materials','workshops'];
 expected constant bigint[] := array[16,19,18,13,72,19,65,19,104,12,69,18,48,8,0,18,4,8,9];
 t text; i integer; n bigint;
 protected_before jsonb; protected_after jsonb;
begin
 if not exists(select from public.companies where id=tenant and name='LIRA SERVICES') then
  raise exception 'Empresa esperada não encontrada; limpeza cancelada';
 end if;
 if not exists(select from public.account_principals where company_id=tenant and user_id='aeaa0519-cad6-453f-ae6a-0787dd527120') then
  raise exception 'Conta principal divergente; limpeza cancelada';
 end if;
 foreach t in array tables loop
  execute format('lock table public.%I in share row exclusive mode', t);
 end loop;
 select jsonb_build_object(
  'company',(select jsonb_agg(to_jsonb(c) order by id) from public.companies c),
  'members',(select jsonb_agg(to_jsonb(c) order by user_id) from public.company_users c),
  'settings',(select jsonb_agg(to_jsonb(c) order by user_id) from public.account_settings c),
  'principal',(select jsonb_agg(to_jsonb(c) order by company_id) from public.account_principals c),
  'limits',(select jsonb_agg(to_jsonb(c) order by company_id,role) from public.account_role_limits c),
  'units',(select jsonb_agg(to_jsonb(c) order by id) from public.measurement_units c),
  'auth_users',(select count(*) from auth.users)
 ) into protected_before;
 for i in 1..array_length(tables,1) loop
  execute format('select count(*) from public.%I where company_id=$1',tables[i]) into n using tenant;
  if n <> expected[i] then
   raise exception 'Backup desatualizado: tabela %, esperado %, encontrado %',tables[i],expected[i],n;
  end if;
 end loop;
 foreach t in array tables loop
  execute format('delete from public.%I where company_id=$1',t) using tenant;
  get diagnostics n = row_count;
  insert into reset_results values(t,n);
 end loop;
 foreach t in array tables loop
  execute format('select count(*) from public.%I where company_id=$1',t) into n using tenant;
  if n <> 0 then raise exception 'Dados restantes em %',t; end if;
 end loop;
 select jsonb_build_object(
  'company',(select jsonb_agg(to_jsonb(c) order by id) from public.companies c),
  'members',(select jsonb_agg(to_jsonb(c) order by user_id) from public.company_users c),
  'settings',(select jsonb_agg(to_jsonb(c) order by user_id) from public.account_settings c),
  'principal',(select jsonb_agg(to_jsonb(c) order by company_id) from public.account_principals c),
  'limits',(select jsonb_agg(to_jsonb(c) order by company_id,role) from public.account_role_limits c),
  'units',(select jsonb_agg(to_jsonb(c) order by id) from public.measurement_units c),
  'auth_users',(select count(*) from auth.users)
 ) into protected_after;
 if protected_before is distinct from protected_after then
  raise exception 'Cadastros de acesso/unidades alterados; limpeza revertida';
 end if;
end $$;
select * from reset_results order by tabela;
rollback;
