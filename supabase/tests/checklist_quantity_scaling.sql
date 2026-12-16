-- Quantidade total unitária × bolsas do kit e falta automática auditada.
begin;
select set_config('test.fixture_company',(select company_id::text from public.company_users where role='gerente_logistico' limit 1),true);
insert into auth.users(id,email) values(gen_random_uuid(),gen_random_uuid()::text||'@bagsync-test.invalid') returning set_config('test.uid',id::text,true);
insert into public.company_users(user_id,company_id,role) values(current_setting('test.uid')::uuid,current_setting('test.fixture_company')::uuid,'gerente_logistico');
select set_config('test.company',(select company_id::text from public.company_users where user_id=current_setting('test.uid')::uuid),true);
insert into public.measurement_units(company_id,name,symbol) values(current_setting('test.company')::uuid,'__escala__','__un__') returning set_config('test.unit',id::text,true);
insert into public.materials(company_id,name,unit_id) values(current_setting('test.company')::uuid,'__material_escala__',current_setting('test.unit')::uuid) returning set_config('test.material',id::text,true);
insert into public.bags(company_id,name) values(current_setting('test.company')::uuid,'__modelo_escala__') returning set_config('test.bag',id::text,true);
insert into public.workshops(company_id,name) values(current_setting('test.company')::uuid,'__faccao_escala__') returning set_config('test.workshop',id::text,true);
insert into public.bag_checklist_items(company_id,bag_id,material_id,label,input_type,default_quantity)
values(current_setting('test.company')::uuid,current_setting('test.bag')::uuid,current_setting('test.material')::uuid,'Alças','checkbox',2)
returning set_config('test.template',id::text,true);
insert into public.bag_checklist_items(company_id,bag_id,material_id,label,position,input_type,default_quantity)
values(current_setting('test.company')::uuid,current_setting('test.bag')::uuid,current_setting('test.material')::uuid,'Zíperes',1,'checkbox',1)
returning set_config('test.template2',id::text,true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('test.uid'),'role','authenticated')::text,true);
set local role authenticated;
do $test$
declare
 cid uuid:=current_setting('test.company')::uuid; bag uuid:=current_setting('test.bag')::uuid; workshop uuid:=current_setting('test.workshop')::uuid;
 order_id uuid; item1 uuid; item2 uuid; kit uuid; submission uuid; result_data jsonb;
begin
 order_id:=(public.create_production_order(gen_random_uuid(),'__pedido_escala__',bag,100)->>'order_id')::uuid;
 select id into item1 from public.production_order_checklist_items where production_order_id=order_id and source_template_item_id=current_setting('test.template')::uuid;
 select id into item2 from public.production_order_checklist_items where production_order_id=order_id and source_template_item_id=current_setting('test.template2')::uuid;
 kit:=(public.create_shipment_kit(gen_random_uuid(),order_id,workshop,100,jsonb_build_array(
  jsonb_build_object('template_item_id',item1,'expected_quantity','1'),
  jsonb_build_object('template_item_id',item2,'expected_quantity','1')
 ),p_due_on=>(now() at time zone 'America/Sao_Paulo')::date+7)->>'kit_id')::uuid;
 if (select expected_quantity from public.shipment_kit_items where kit_id=kit and production_order_checklist_item_id=item1)<>200 then raise exception '2 alças × 100 bolsas não resultaram em 200';end if;
 if (select expected_quantity from public.shipment_kit_items where kit_id=kit and production_order_checklist_item_id=item2)<>100 then raise exception '1 zíper × 100 bolsas não resultaram em 100';end if;
 select id into item1 from public.shipment_kit_items where kit_id=kit and production_order_checklist_item_id=item1;
 select id into item2 from public.shipment_kit_items where kit_id=kit and production_order_checklist_item_id=item2;
 result_data:=public.submit_shipment_checklist_review(gen_random_uuid(),kit,jsonb_build_array(
  jsonb_build_object('kit_item_id',item1,'mode','partial','quantity','150'),
  jsonb_build_object('kit_item_id',item2,'mode','pending')
 ),'Falta automática',false);
 submission:=(result_data->>'submission_id')::uuid;
 if (select remaining_quantity from public.shipment_kit_item_progress where kit_item_id=item1)<>50 then raise exception 'Pendência parcial das alças não foi exata';end if;
 if (select remaining_quantity from public.shipment_kit_item_progress where kit_item_id=item2)<>100 then raise exception 'Pendência dos zíperes não foi exata';end if;
 if (select status from public.shipment_kit_complements where company_id=cid and kit_id=kit)<>'incompleto' then raise exception 'Falta não acionou ciclo de incompletos';end if;
 if not exists(select 1 from public.shipment_kit_complement_events where company_id=cid and kit_id=kit and submission_id=submission and status='incompleto') then raise exception 'Pendência automática não ficou auditada';end if;
end $test$;
reset role;
rollback;
