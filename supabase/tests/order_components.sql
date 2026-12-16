-- Cenários transacionais de componentes; não deixa dados de demonstração persistentes.
begin;
insert into auth.users(id) values('95555555-5555-4555-8555-555555555555');
insert into public.companies(id,name) values('96666666-6666-4666-8666-666666666666','__components_test__');
insert into public.company_users(user_id,company_id,role) values('95555555-5555-4555-8555-555555555555','96666666-6666-4666-8666-666666666666','gerente_logistico');
select set_config('test.uid','95555555-5555-4555-8555-555555555555',true);
select set_config('test.company','96666666-6666-4666-8666-666666666666',true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('test.uid'),'role','authenticated')::text,true);
do $$
declare cid uuid:=current_setting('test.company')::uuid; b1 uuid; b2 uuid; m uuid; u uuid; w uuid;
 g uuid; child uuid; tid uuid; kit uuid; ki uuid; receipt uuid; k uuid:=gen_random_uuid(); append_key uuid:=gen_random_uuid(); payload jsonb; previous_count bigint; old_id uuid; old_group uuid; foreign_bag uuid;
begin
 select id into u from public.measurement_units where company_id=cid limit 1;
 insert into public.bags(company_id,name) values(cid,'__fundamental__') returning id into b1;
 insert into public.bags(company_id,name) values(cid,'__estojo__') returning id into b2;
 insert into public.materials(company_id,name,unit_id) values(cid,'__material__',u) returning id into m;
 insert into public.workshops(company_id,name) values(cid,'__faccao__') returning id into w;
 insert into public.bag_checklist_items(company_id,bag_id,material_id,label,input_type,default_quantity) values(cid,b1,m,'Tecido','checkbox',0.1) returning id into tid;
 insert into public.bag_checklist_items(company_id,bag_id,material_id,label,input_type) values(cid,b2,m,'Zíper','text');
 payload:=jsonb_build_array(jsonb_build_object('name','Fundamental','bag_id',b1,'quantity','100'),jsonb_build_object('name','Estojo','bag_id',b2,'quantity','50'));
 g:=(public.create_production_group(k,'__Itaitinga__',payload)->>'order_id')::uuid;
 if (public.create_production_group(k,'__Itaitinga__',payload)->>'order_id')::uuid<>g then raise exception 'Replay duplicou pedido';end if;
 if (select count(*) from public.production_orders where group_id=g)<>2 then raise exception 'Componentes ausentes';end if;
 if (select expected_quantity from public.production_order_overview where id=g)<>150 then raise exception 'Previsão incorreta';end if;
 select id into child from public.production_orders where group_id=g and bag_id=b1;
 kit:=(public.create_shipment_kit(gen_random_uuid(),child,w,100,jsonb_build_array(jsonb_build_object('template_item_id',tid,'expected_quantity','10')),p_due_on=>(now() at time zone 'America/Sao_Paulo')::date+7)->>'kit_id')::uuid;
 select id into ki from public.shipment_kit_items where kit_id=kit;
 perform public.record_kit_delivery(gen_random_uuid(),kit,jsonb_build_array(jsonb_build_object('kit_item_id',ki,'mode','complete')));
 receipt:=(public.register_inventory_operation(gen_random_uuid(),'bag_receipt',child,w,jsonb_build_array(jsonb_build_object('quantity','120')),p_kit_id=>kit)->>'operation_id')::uuid;
 if (select received_quantity from public.production_component_progress where group_id=g and bag_id=b2)<>0 then raise exception 'Recolhimento vazou para outro componente';end if;
 if (select remaining_quantity from public.production_order_overview where id=g)<>50 then raise exception 'Excedente de uma peça compensou outra';end if;
 if (select distributed_quantity from public.production_component_progress where id=child)<>100 then raise exception 'Distribuição incorreta';end if;
 -- Acréscimo posterior à distribuição/recolhimento, sem reescrever o anterior.
 perform public.add_production_components(g,append_key,jsonb_build_array(jsonb_build_object('name','Infantil','bag_id',b1,'quantity','20')));
 perform public.add_production_components(g,append_key,jsonb_build_array(jsonb_build_object('name','Infantil','bag_id',b1,'quantity','20')));
 if (select count(*) from public.production_orders where group_id=g)<>3 then raise exception 'Acréscimo duplicado';end if;
 if (select expected_quantity from public.production_order_overview where id=g)<>170 then raise exception 'Total não atualizou';end if;
 if (select received_quantity from public.production_component_progress where id=child)<>120 then raise exception 'Histórico alterado';end if;
 perform public.register_inventory_operation(gen_random_uuid(),'reversal',p_reversal_of=>receipt);
 if (select received_quantity from public.production_component_progress where id=child)<>0 then raise exception 'Estorno não refletido';end if;
 select count(*) into previous_count from public.production_orders where group_id=g;
 begin
  perform public.add_production_components(g,gen_random_uuid(),jsonb_build_array(jsonb_build_object('name','Válido','bag_id',b1,'quantity','1'),jsonb_build_object('name','Inválido','bag_id',gen_random_uuid(),'quantity','1')));
  raise exception 'Modelo inválido aceito';
 exception when invalid_parameter_value then null;end;
 if (select count(*) from public.production_orders where group_id=g)<>previous_count then raise exception 'Inclusão parcial persistida';end if;
 begin perform public.create_production_group(k,'Outro',payload);raise exception 'Replay divergente aceito';exception when invalid_parameter_value then null;end;
 begin perform public.add_production_components(g,gen_random_uuid(),jsonb_build_array(jsonb_build_object('name',' fundamental ','bag_id',b1,'quantity','1')));raise exception 'Nome duplicado aceito';exception when unique_violation then null;end;
 begin perform public.add_production_components(gen_random_uuid(),gen_random_uuid(),payload);raise exception 'Pedido falso aceito';exception when insufficient_privilege then null;end;
 perform set_config('test.group',g::text,true);
 old_id:=(public.create_production_order(gen_random_uuid(),'__legado__',b1,10)->>'order_id')::uuid;
 old_group:=(public.add_production_components(old_id,gen_random_uuid(),jsonb_build_array(jsonb_build_object('name','Novo','bag_id',b2,'quantity','5')))->>'order_id')::uuid;
 if old_group=old_id or (select group_id from public.production_orders where id=old_id)<>old_group or (select expected_quantity from public.production_order_overview where id=old_group)<>15 then raise exception 'Organização de legado falhou';end if;
 -- Mesmo gerente não pode usar modelo de outra empresa.
 insert into public.companies(name) values('__foreign_model__') returning id into foreign_bag;
 insert into public.bags(company_id,name) values(foreign_bag,'__foreign__') returning id into foreign_bag;
 begin perform public.add_production_components(g,gen_random_uuid(),jsonb_build_array(jsonb_build_object('name','Forjado','bag_id',foreign_bag,'quantity','1')));raise exception 'Modelo de outra empresa aceito';exception when invalid_parameter_value then null;end;
end $$;
set local role authenticated;
do $$
begin
 if (select count(*) from public.production_component_progress where group_id=current_setting('test.group')::uuid)<>3 then raise exception 'Leitura própria negada';end if;
 begin insert into public.production_order_groups(company_id,request_key,name,initial_components,created_by) values(current_setting('test.company')::uuid,gen_random_uuid(),'Forjado','[]',auth.uid());raise exception 'Escrita direta permitida';exception when insufficient_privilege then null;end;
end $$;
reset role;
-- Identidade de outra empresa e gestor não recebem capacidade de escrita.
insert into auth.users(id) values('93333333-3333-4333-8333-333333333333');
insert into public.companies(id,name) values('94444444-4444-4444-8444-444444444444','__other__');
insert into public.company_users(user_id,company_id,role) values('93333333-3333-4333-8333-333333333333','94444444-4444-4444-8444-444444444444','gestor');
select set_config('request.jwt.claims','{"sub":"93333333-3333-4333-8333-333333333333","role":"authenticated"}',true);
set local role authenticated;
do $$
begin
 if exists(select from public.production_order_overview where id=current_setting('test.group')::uuid) or exists(select from public.production_component_progress where group_id=current_setting('test.group')::uuid) then raise exception 'Vazamento multiempresa';end if;
 begin perform public.add_production_components(current_setting('test.group')::uuid,gen_random_uuid(),'[]');raise exception 'Gestor escreveu';exception when insufficient_privilege then null;end;
end $$;
reset role;
-- Perfil motorista e administrador sem permissão pedidos não escrevem.
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('test.uid'),'role','authenticated')::text,true);
update public.company_users set role='motorista' where user_id=current_setting('test.uid')::uuid;
set local role authenticated;
do $$ begin
 begin perform public.add_production_components(current_setting('test.group')::uuid,gen_random_uuid(),'[]');raise exception 'Motorista escreveu';exception when insufficient_privilege then null;end;
end $$;
reset role;
update public.company_users set role='gerente_logistico' where user_id=current_setting('test.uid')::uuid;
insert into public.account_settings(user_id,company_id,full_name,permissions) values(current_setting('test.uid')::uuid,current_setting('test.company')::uuid,'__restrito__',array['consultas'])
on conflict(user_id) do update set permissions=array['consultas'];
set local role authenticated;
do $$ begin
 begin perform public.add_production_components(current_setting('test.group')::uuid,gen_random_uuid(),'[]');raise exception 'Gerente sem permissão escreveu';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.create_production_group(gen_random_uuid(),'Anônimo','[]');raise exception 'Anônimo escreveu';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
