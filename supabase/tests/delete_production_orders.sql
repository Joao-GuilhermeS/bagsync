-- Exclusão integral de pedido e dependências, sempre revertida no teste.
begin;
insert into auth.users(id) values('67777777-7777-4777-8777-777777777777');
insert into public.companies(id,name) values('68888888-8888-4888-8888-888888888888','__delete_order_test__');
insert into public.company_users(user_id,company_id,role) values('67777777-7777-4777-8777-777777777777','68888888-8888-4888-8888-888888888888','gerente_logistico');
select set_config('test.uid','67777777-7777-4777-8777-777777777777',true);
select set_config('test.company','68888888-8888-4888-8888-888888888888',true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('test.uid'),'role','authenticated')::text,true);
do $$
declare
 cid uuid:=current_setting('test.company')::uuid; v_bag_id uuid; v_other_bag uuid; v_material_id uuid; v_unit_id uuid; v_workshop_id uuid;
 v_group_id uuid; v_order_id uuid; v_other_order_id uuid; v_kit_id uuid; v_template_id uuid; v_kit_item_id uuid; v_submission_id uuid;
 movement_count integer; operation_count integer;
begin
 select id into v_unit_id from public.measurement_units where company_id=cid order by id limit 1;
 insert into public.bags(company_id,name) values(cid,'__delete_model__') returning id into v_bag_id;
 insert into public.bags(company_id,name) values(cid,'__keep_model__') returning id into v_other_bag;
 insert into public.materials(company_id,name,unit_id) values(cid,'__delete_material__',v_unit_id) returning id into v_material_id;
 insert into public.workshops(company_id,name) values(cid,'__delete_workshop__') returning id into v_workshop_id;
 insert into public.bag_checklist_items(company_id,bag_id,material_id,label,input_type,default_quantity)
 values(cid,v_bag_id,v_material_id,'__delete_item__','checkbox',2) returning id into v_template_id;

 v_group_id:=(public.create_production_group(gen_random_uuid(),'__delete_group__',jsonb_build_array(
  jsonb_build_object('name','Modelo A','bag_id',v_bag_id,'quantity','10'),
  jsonb_build_object('name','Modelo B','bag_id',v_other_bag,'quantity','5')
 ))->>'order_id')::uuid;
 select o.id into v_order_id from public.production_orders o where o.company_id=cid and o.group_id=v_group_id and o.bag_id=v_bag_id;
 if v_order_id is null then select o.id into v_order_id from public.production_orders o where o.company_id=cid and o.group_id=v_group_id order by o.created_at,o.id limit 1;end if;
 v_other_order_id:=(public.create_production_order(gen_random_uuid(),'__keep_order__',v_other_bag,4)->>'order_id')::uuid;
 insert into public.workshops(company_id,name) values(cid,'__keep_workshop__') returning id into v_workshop_id;

 v_kit_id:=(public.create_shipment_kit(gen_random_uuid(),v_order_id,v_workshop_id,10,
  jsonb_build_array(jsonb_build_object('template_item_id',v_template_id,'expected_quantity','2')),
  'test deletion',(now() at time zone 'America/Sao_Paulo')::date)->>'kit_id')::uuid;
 select i.id into v_kit_item_id from public.shipment_kit_items i where i.company_id=cid and i.kit_id=v_kit_id;
 perform public.record_kit_delivery(gen_random_uuid(),v_kit_id,jsonb_build_array(jsonb_build_object('kit_item_id',v_kit_item_id,'mode','complete')));
 v_submission_id:=(public.submit_shipment_checklist_review(gen_random_uuid(),v_kit_id,
  jsonb_build_array(jsonb_build_object('kit_item_id',v_kit_item_id,'mode','partial','quantity','1','text',null)),
  'incompleto',true)->>'submission_id')::uuid;
 perform public.confirm_shipment_delivery(gen_random_uuid(),v_submission_id,'teste');
 perform public.register_inventory_operation(gen_random_uuid(),'bag_receipt',v_order_id,v_workshop_id,
  jsonb_build_array(jsonb_build_object('quantity','1')),p_kit_id=>v_kit_id);
 perform public.add_production_note(gen_random_uuid(),v_order_id,v_workshop_id,'observação de teste');
 perform public.exclude_shipment_kit(gen_random_uuid(),v_kit_id,'teste');
 select count(*) into movement_count from public.stock_movements where company_id=cid;
 select count(*) into operation_count from public.inventory_operations where company_id=cid;
 if movement_count=0 or operation_count=0 then raise exception 'Fixtures não criaram movimentos e operações';end if;

 begin
  perform public.delete_production_order(v_group_id,'nome errado');
  raise exception 'Confirmação incorreta foi aceita';
 exception when invalid_parameter_value then null;
 end;
 if not exists(select 1 from public.production_order_groups g where g.company_id=cid and g.id=v_group_id) then raise exception 'Pedido foi excluído sem confirmação correta';end if;

 if (public.delete_production_order(v_group_id,'__delete_group__')->>'deleted')::boolean is distinct from true then raise exception 'Exclusão não confirmada';end if;
 if exists(select 1 from public.production_order_groups g where g.company_id=cid and g.id=v_group_id)
  or exists(select 1 from public.production_orders o where o.company_id=cid and o.group_id=v_group_id)
  or exists(select 1 from public.production_component_batches b where b.company_id=cid and b.group_id=v_group_id)
  or exists(select 1 from public.production_notes n where n.company_id=cid and n.order_id=v_order_id)
  or exists(select 1 from public.shipment_kits k where k.company_id=cid and k.id=v_kit_id)
  or exists(select 1 from public.shipment_kit_items i where i.company_id=cid and i.kit_id=v_kit_id)
  or exists(select 1 from public.kit_checklist_submissions s where s.company_id=cid and s.kit_id=v_kit_id)
  or exists(select 1 from public.kit_checklist_answers a where a.company_id=cid and a.kit_id=v_kit_id)
  or exists(select 1 from public.kit_deliveries d where d.company_id=cid and d.kit_id=v_kit_id)
  or exists(select 1 from public.kit_delivery_items i where i.company_id=cid and i.kit_id=v_kit_id)
  or exists(select 1 from public.shipment_receipts r where r.company_id=cid and r.kit_id=v_kit_id)
  or exists(select 1 from public.shipment_kit_complements c where c.company_id=cid and c.kit_id=v_kit_id)
  or exists(select 1 from public.shipment_kit_complement_events e where e.company_id=cid and e.kit_id=v_kit_id)
  or exists(select 1 from public.shipment_delivery_confirmations d where d.company_id=cid and d.submission_id=v_submission_id)
  or exists(select 1 from public.shipment_kit_review_events e where e.company_id=cid and e.kit_id=v_kit_id)
  or exists(select 1 from public.shipment_deadline_events e where e.company_id=cid and e.kit_id=v_kit_id)
  or exists(select 1 from public.shipment_kit_exclusions e where e.company_id=cid and e.kit_id=v_kit_id)
  or exists(select 1 from public.inventory_operations o where o.company_id=cid and o.order_id=v_order_id)
  or exists(select 1 from public.stock_movements where company_id=cid) then
  raise exception 'Dados do pedido continuaram em tabelas dependentes';
 end if;
 if not exists(select 1 from public.production_orders o where o.company_id=cid and o.id=v_other_order_id) then raise exception 'Pedido não relacionado foi removido';end if;
 if (public.delete_production_order(v_group_id,'__delete_group__')->>'components')::integer<>0 then raise exception 'Retry repetiu a exclusão';end if;

 begin
  perform public.delete_production_order(v_other_order_id,'nome errado');
  raise exception 'Confirmação incorreta de pedido legado foi aceita';
 exception when invalid_parameter_value then null;
 end;
 if not exists(select 1 from public.production_orders o where o.company_id=cid and o.id=v_other_order_id) then raise exception 'Pedido legado foi excluído sem confirmação correta';end if;
 if (public.delete_production_order(v_other_order_id,'__keep_order__')->>'components')::integer<>1 then raise exception 'Exclusão de pedido legado falhou';end if;
 if exists(select 1 from public.production_orders o where o.company_id=cid and o.id=v_other_order_id) then raise exception 'Pedido legado permaneceu';end if;
end $$;

-- O gerente sem a permissão pedidos não pode invocar a exclusão.
insert into public.account_settings(user_id,company_id,full_name,permissions)
values(current_setting('test.uid')::uuid,current_setting('test.company')::uuid,'__restricted__',array['consultas'])
on conflict(user_id) do update set permissions=excluded.permissions;
set local role authenticated;
do $$ begin
 begin perform public.delete_production_order(gen_random_uuid(),'qualquer nome');raise exception 'Gerente sem permissão excluiu pedido';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
