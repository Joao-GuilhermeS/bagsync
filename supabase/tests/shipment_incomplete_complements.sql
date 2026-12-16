-- Ciclo incompleto -> complemento em rota -> entregue, com isolamento transacional.
begin;
select set_config('test.fixture_company',(select company_id::text from public.company_users where role='gerente_logistico' limit 1),true);
insert into auth.users(id,email) values(gen_random_uuid(),gen_random_uuid()::text||'@bagsync-test.invalid') returning set_config('test.uid',id::text,true);
insert into public.company_users(user_id,company_id,role) values(current_setting('test.uid')::uuid,current_setting('test.fixture_company')::uuid,'gerente_logistico');
select set_config('test.company',(select company_id::text from public.company_users where user_id=current_setting('test.uid')::uuid),true);
insert into public.measurement_units(company_id,name,symbol) values(current_setting('test.company')::uuid,'__complemento__','__complemento__') returning set_config('test.unit',id::text,true);
insert into public.materials(company_id,name,unit_id) values(current_setting('test.company')::uuid,'__material_complemento__',current_setting('test.unit')::uuid) returning set_config('test.material',id::text,true);
insert into public.bags(company_id,name) values(current_setting('test.company')::uuid,'__modelo_complemento__') returning set_config('test.bag',id::text,true);
insert into public.workshops(company_id,name) values(current_setting('test.company')::uuid,'__facção_complemento__') returning set_config('test.workshop',id::text,true);
insert into public.bag_checklist_items(company_id,bag_id,material_id,label,input_type,default_quantity)
values(current_setting('test.company')::uuid,current_setting('test.bag')::uuid,current_setting('test.material')::uuid,'Material pendente','checkbox',1)
returning set_config('test.template',id::text,true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('test.uid'),'role','authenticated')::text,true);
set local role authenticated;
do $test$
declare
 cid uuid:=current_setting('test.company')::uuid;b uuid:=current_setting('test.bag')::uuid;w uuid:=current_setting('test.workshop')::uuid;
 template_id uuid:=current_setting('test.template')::uuid;order_id uuid;item_id uuid;v_kit uuid;original_id uuid;result_data jsonb;
begin
 order_id:=(public.create_production_order(gen_random_uuid(),'Pedido Quixelô',b,10)->>'order_id')::uuid;
 select id into item_id from public.production_order_checklist_items where company_id=cid and production_order_id=order_id and source_template_item_id=template_id;
 v_kit:=(public.create_shipment_kit(gen_random_uuid(),order_id,w,10,jsonb_build_array(jsonb_build_object('template_item_id',item_id,'expected_quantity','10')),p_due_on=>(now() at time zone 'America/Sao_Paulo')::date+7)->>'kit_id')::uuid;
 result_data:=public.submit_shipment_checklist_review(gen_random_uuid(),v_kit,jsonb_build_array(jsonb_build_object('kit_item_id',(select i.id from public.shipment_kit_items i where i.kit_id=v_kit),'mode','partial','quantity','4')), 'Primeira entrega parcial',false);
 original_id:=(result_data->>'submission_id')::uuid;
 if (select c.status from public.shipment_kit_complements c where c.company_id=cid and c.kit_id=v_kit)<>'incompleto' then raise exception 'Pedido incompleto não foi registrado';end if;
 if not exists(select 1 from public.shipment_kit_complement_events where company_id=cid and kit_id=v_kit and status='incompleto') then raise exception 'Falta quantitativa não foi registrada automaticamente como incompleta';end if;
 if (select dispatch_type from public.kit_checklist_submissions where id=original_id)<>'original' then raise exception 'Primeiro romaneio marcado como complemento';end if;
 if not exists(select 1 from public.shipment_dispatches where submission_id=original_id and delivery_status='a_entregar') then raise exception 'Primeira saída não entrou na rota';end if;
 perform set_config('test.kit',v_kit::text,true);perform set_config('test.original',original_id::text,true);perform set_config('test.item',item_id::text,true);
end $test$;
reset role;
update public.company_users set role='motorista' where user_id=current_setting('test.uid')::uuid;
set local role authenticated;
do $test$
declare kit uuid:=current_setting('test.kit')::uuid;sid uuid:=current_setting('test.original')::uuid;
begin
 perform public.confirm_shipment_delivery(gen_random_uuid(),sid,'Entrega parcial confirmada');
 if (select status from public.shipment_kit_complements where kit_id=kit)<>'incompleto' then raise exception 'Entrega inicial removeu a pendência';end if;
end $test$;
reset role;
update public.company_users set role='gerente_logistico' where user_id=current_setting('test.uid')::uuid;
set local role authenticated;
do $test$
declare
 cid uuid:=current_setting('test.company')::uuid;kit uuid:=current_setting('test.kit')::uuid;root uuid:=current_setting('test.original')::uuid;
 item uuid;result_data jsonb;complement uuid;
begin
 select id into item from public.shipment_kit_items where kit_id=kit;
 result_data:=public.submit_shipment_checklist_review(gen_random_uuid(),kit,jsonb_build_array(jsonb_build_object('kit_item_id',item,'mode','complete')),'Complemento separado',false);
 complement:=(result_data->>'submission_id')::uuid;
 if result_data->>'dispatch_type'<>'complemento' or (result_data->>'complement_of_submission_id')::uuid<>root then raise exception 'Complemento sem vínculo ao romaneio original';end if;
 if (select status from public.shipment_kit_complements where company_id=cid and kit_id=kit)<>'em_rota' then raise exception 'Complemento não marcou estado de rota';end if;
 if not exists(select 1 from public.shipment_dispatches where submission_id=complement and dispatch_type='complemento' and complement_of_submission_id=root and delivery_status='a_entregar') then raise exception 'Complemento não foi encaminhado à rota';end if;
 perform set_config('test.complement',complement::text,true);
 begin perform public.submit_shipment_checklist_review(gen_random_uuid(),kit,jsonb_build_array(jsonb_build_object('kit_item_id',item,'mode','complete')),'Duplicado',false);raise exception 'Aceitou segundo complemento antes da entrega';exception when sqlstate '22023' then null;end;
end $test$;
reset role;
update public.company_users set role='motorista' where user_id=current_setting('test.uid')::uuid;
set local role authenticated;
do $test$
declare kit uuid:=current_setting('test.kit')::uuid;sid uuid:=current_setting('test.complement')::uuid;
begin
 perform public.confirm_shipment_delivery(gen_random_uuid(),sid,'Complemento entregue');
 if (select status from public.shipment_kit_complements where kit_id=kit)<>'concluido' then raise exception 'Entrega do complemento não concluiu o ciclo';end if;
 if (select count(*) from public.shipment_kit_complement_events where kit_id=kit and status in('incompleto','em_rota','concluido'))<3 then raise exception 'Histórico de etapas incompleto';end if;
 if exists(select 1 from public.stock_movements where company_id=current_setting('test.company')::uuid) then raise exception 'Complemento movimentou estoque de materiais';end if;
end $test$;
reset role;
rollback;
