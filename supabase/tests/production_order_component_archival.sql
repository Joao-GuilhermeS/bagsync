-- Componentes removidos saem da composição sem apagar histórico ou reutilizar IDs.
begin;
insert into auth.users(id) values('97777777-7777-4777-8777-777777777777');
insert into public.companies(id,name) values('98888888-8888-4888-8888-888888888888','__component_archive_test__');
insert into public.company_users(user_id,company_id,role) values('97777777-7777-4777-8777-777777777777','98888888-8888-4888-8888-888888888888','gerente_logistico');
select set_config('test.uid','97777777-7777-4777-8777-777777777777',true);
select set_config('test.company','98888888-8888-4888-8888-888888888888',true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('test.uid'),'role','authenticated')::text,true);
do $$
declare cid uuid:=current_setting('test.company')::uuid; b uuid; material uuid; unit_id uuid; workshop uuid;
 municipality_group uuid; removed_id uuid; kept_id uuid; issued_id uuid; item_id uuid; kit_id uuid;
 request_id uuid:=gen_random_uuid(); archive_key uuid:=gen_random_uuid(); issued_key uuid:=gen_random_uuid(); payload jsonb;
begin
 select id into unit_id from public.measurement_units where company_id=cid limit 1;
 insert into public.bags(company_id,name) values(cid,'__modelo__') returning id into b;
 insert into public.materials(company_id,name,unit_id) values(cid,'__material__',unit_id) returning id into material;
 insert into public.workshops(company_id,name) values(cid,'__faccao__') returning id into workshop;
 insert into public.bag_checklist_items(company_id,bag_id,material_id,label,input_type)
 values(cid,b,material,'__item__','checkbox');
 payload:=jsonb_build_array(
  jsonb_build_object('name','Mochila','bag_id',b,'quantity','20'),
  jsonb_build_object('name','Estojo','bag_id',b,'quantity','10'),
  jsonb_build_object('name','Com histórico','bag_id',b,'quantity','5')
 );
 municipality_group:=(public.create_production_group(request_id,'__municipio__',payload)->>'order_id')::uuid;
 select id into removed_id from public.production_orders o where o.group_id=municipality_group and o.component_name='Mochila';
 select id into kept_id from public.production_orders o where o.group_id=municipality_group and o.component_name='Estojo';
 select id into issued_id from public.production_orders o where o.group_id=municipality_group and o.component_name='Com histórico';

 perform public.archive_production_component(archive_key,removed_id);
 perform public.archive_production_component(archive_key,removed_id);
 if not exists(select 1 from public.production_orders where id=removed_id and archived_at is not null and archived_by=auth.uid()) then
  raise exception 'Remoção não preservou autoria e data';
 end if;
 if (select component_count from public.production_order_overview where id=municipality_group)<>2
  or (select components from public.production_order_overview where id=municipality_group) not like '%Estojo%'
  or (select components from public.production_order_overview where id=municipality_group) like '%Mochila%' then
  raise exception 'Modelo removido ainda aparece na composição ativa';
 end if;

 -- Um nome arquivado pode ser cadastrado novamente como componente ativo.
 perform public.add_production_components(municipality_group,gen_random_uuid(),jsonb_build_array(jsonb_build_object('name','Mochila','bag_id',b,'quantity','7')));
 if (select count(*) from public.production_orders o where o.group_id=municipality_group and o.component_name='Mochila' and o.archived_at is null)<>1 then
  raise exception 'Reinclusão do componente arquivado falhou';
 end if;

 select id into item_id from public.production_order_checklist_items where production_order_id=issued_id and active order by position limit 1;
 kit_id:=(public.create_shipment_kit(issued_key,issued_id,workshop,5,
  jsonb_build_array(jsonb_build_object('template_item_id',item_id,'expected_quantity','0')),
  p_due_on=>(now() at time zone 'America/Sao_Paulo')::date+7)->>'kit_id')::uuid;
 begin
  perform public.archive_production_component(gen_random_uuid(),issued_id);
  raise exception 'Componente com remessa foi removido';
 exception when invalid_parameter_value then null;end;
 begin
  perform public.create_shipment_kit(gen_random_uuid(),removed_id,workshop,1,
   jsonb_build_array(jsonb_build_object('template_item_id',item_id,'expected_quantity','0')),
   p_due_on=>(now() at time zone 'America/Sao_Paulo')::date+7);
  raise exception 'Remessa foi criada para modelo arquivado';
 exception when invalid_parameter_value then null;end;
end $$;

-- RLS do catálogo não concede escrita direta do estado de remoção.
set local role authenticated;
do $$
declare target_id uuid;
begin
 select id into target_id from public.production_orders where company_id=current_setting('test.company')::uuid and archived_at is null limit 1;
 begin update public.production_orders set archived_at=now(),archived_by=auth.uid(),archive_request_key=gen_random_uuid() where id=target_id;
  raise exception 'Atualização direta foi permitida';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
