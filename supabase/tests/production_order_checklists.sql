-- Checklists isolados por componente; toda fixture e permissão é revertida.
begin;
select set_config('test.fixture_company',(select company_id::text from public.company_users where role='gerente_logistico' limit 1),true);
insert into auth.users(id,email) values(gen_random_uuid(),gen_random_uuid()::text||'@bagsync-test.invalid') returning set_config('test.uid',id::text,true);
insert into public.company_users(user_id,company_id,role) values(current_setting('test.uid')::uuid,current_setting('test.fixture_company')::uuid,'gerente_logistico');
select set_config('test.company',(select company_id::text from public.company_users where user_id=current_setting('test.uid')::uuid),true);
insert into public.measurement_units(company_id,name,symbol) values(current_setting('test.company')::uuid,'__pedido_checklist__','__pedido_checklist__') returning set_config('test.unit',id::text,true);
insert into public.materials(company_id,name,unit_id) values(current_setting('test.company')::uuid,'__item_checklist__',current_setting('test.unit')::uuid) returning set_config('test.material',id::text,true);
insert into public.bags(company_id,name) values(current_setting('test.company')::uuid,'__modelo_checklist__') returning set_config('test.bag',id::text,true);
insert into public.workshops(company_id,name) values(current_setting('test.company')::uuid,'__facção_checklist__') returning set_config('test.workshop',id::text,true);
insert into public.bag_checklist_items(company_id,bag_id,material_id,label,input_type)
values(current_setting('test.company')::uuid,current_setting('test.bag')::uuid,current_setting('test.material')::uuid,'Item padrão','checkbox')
returning set_config('test.template',id::text,true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('test.uid'),'role','authenticated')::text,true);
set local role authenticated;
do $test$
declare
 cid uuid:=current_setting('test.company')::uuid; b uuid:=current_setting('test.bag')::uuid;
 template_id uuid:=current_setting('test.template')::uuid; w uuid:=current_setting('test.workshop')::uuid;
 order_a uuid; order_b uuid; copy_a uuid; copy_b uuid; kit uuid; shipment_item uuid; submission jsonb;
begin
 order_a:=(public.create_production_order(gen_random_uuid(),'__pedido_a__',b,10)->>'order_id')::uuid;
 order_b:=(public.create_production_order(gen_random_uuid(),'__pedido_b__',b,20)->>'order_id')::uuid;
 select id into copy_a from public.production_order_checklist_items where company_id=cid and production_order_id=order_a and source_template_item_id=template_id;
 select id into copy_b from public.production_order_checklist_items where company_id=cid and production_order_id=order_b and source_template_item_id=template_id;
 if copy_a is null or copy_b is null or copy_a=copy_b then raise exception 'Componente não recebeu cópia independente';end if;
 update public.production_order_checklist_items set label='Item exclusivo A' where id=copy_a;
 if (select label from public.production_order_checklist_items where id=copy_b)<>'Item padrão' then raise exception 'Edição de um componente alterou outro pedido';end if;
 kit:=(public.create_shipment_kit(gen_random_uuid(),order_a,w,10,jsonb_build_array(jsonb_build_object('template_item_id',copy_a,'expected_quantity','4')),p_due_on=>(now() at time zone 'America/Sao_Paulo')::date+7)->>'kit_id')::uuid;
 select id into shipment_item from public.shipment_kit_items where kit_id=kit and production_order_checklist_item_id=copy_a;
 if shipment_item is null or (select label from public.shipment_kit_items where id=shipment_item)<>'Item exclusivo A' then raise exception 'Remessa não usou snapshot do checklist do componente';end if;
 submission:=public.submit_shipment_checklist(gen_random_uuid(),kit,jsonb_build_array(jsonb_build_object('kit_item_id',shipment_item,'mode','pending')));
 if submission->>'operation_id' is not null or exists(select 1 from public.shipment_dispatches where kit_id=kit) then raise exception 'Conferência sem quantidade liberou card ao motorista';end if;
 if exists(select 1 from public.production_kit_distribution where kit_id=kit and distributed_at is not null) then raise exception 'Conferência sem quantidade iniciou distribuição';end if;
 submission:=public.submit_shipment_checklist(gen_random_uuid(),kit,jsonb_build_array(jsonb_build_object('kit_item_id',shipment_item,'mode','partial','quantity','1')));
 if submission->>'operation_id' is not null then raise exception 'Expedição operacional criou operação de estoque';end if;
 if not exists(select 1 from public.shipment_dispatches where kit_id=kit and delivery_status='a_entregar') then raise exception 'Quantidade positiva não liberou card ao motorista';end if;
 if not exists(select 1 from public.production_kit_distribution where kit_id=kit and distributed_at is not null) then raise exception 'Quantidade positiva não iniciou distribuição';end if;
 if exists(select 1 from public.stock_movements where company_id=cid) then raise exception 'Expedição operacional movimentou estoque';end if;
 update public.production_order_checklist_items set label='Item atualizado A',active=false where id=copy_a;
 if (select label from public.shipment_kit_items where id=shipment_item)<>'Item exclusivo A' then raise exception 'Alteração do checklist mudou remessa já preparada';end if;
 if not exists(select 1 from public.production_order_checklist_items where id=copy_b and active and label='Item padrão') then raise exception 'Checklist do outro pedido foi alterado';end if;
end $test$;
reset role;
rollback;
