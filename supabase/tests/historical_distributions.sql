-- Identidade temporária própria, sem alterar a conta principal ou deixar dados persistentes.
begin;
insert into auth.users(id) values('81111111-1111-4111-8111-111111111111');
insert into public.companies(id,name) values('82222222-2222-4222-8222-222222222222','__historical_test__');
insert into public.company_users(user_id,company_id,role) values('81111111-1111-4111-8111-111111111111','82222222-2222-4222-8222-222222222222','gerente_logistico');
select set_config('request.jwt.claims','{"sub":"81111111-1111-4111-8111-111111111111","role":"authenticated"}',true);
do $$
declare cid uuid:='82222222-2222-4222-8222-222222222222'; b uuid; w uuid; o uuid; k uuid; other_workshop uuid; other_order uuid;
 key_id uuid:=gen_random_uuid(); op uuid; result_data jsonb; day date:=(now() at time zone 'America/Sao_Paulo')::date-7;
begin
 insert into public.bags(company_id,name) values(cid,'__historical_model__') returning id into b;
 insert into public.workshops(company_id,name) values(cid,'__historical_workshop__') returning id into w;
 o:=(public.create_production_order(gen_random_uuid(),'__historical_order__',b,200)->>'order_id')::uuid;
 k:=(public.register_historical_distribution(key_id,o,w,100,day,'Saldo inicial informado pelo responsável.')->>'kit_id')::uuid;
 insert into public.workshops(company_id,name) values(cid,'__other_historical_workshop__') returning id into other_workshop;
 other_order:=(public.create_production_order(gen_random_uuid(),'__other_historical_order__',b,200)->>'order_id')::uuid;
 perform public.register_historical_distribution(gen_random_uuid(),other_order,other_workshop,20,day,'Distribuição de outro componente do mesmo modelo.');
 perform public.add_production_note(gen_random_uuid(),o,other_workshop,'Observação sem distribuição neste componente.');
 perform set_config('test.historical_bag',b::text,true);
 if (public.register_historical_distribution(key_id,o,w,100,day,'Saldo inicial informado pelo responsável.')->>'kit_id')::uuid<>k then raise exception 'Replay duplicou histórico';end if;
 if (select distributed_quantity::numeric from public.production_tracking where order_id=o and workshop_id=w)<>100 then raise exception 'Distribuição não contabilizada';end if;
 if (select (distributed_at at time zone 'America/Sao_Paulo')::date from public.production_kit_distribution where kit_id=k)<>day then raise exception 'Data operacional alterada';end if;
 if (select created_at::date from public.shipment_kits where id=k)<>current_date then raise exception 'Data de registro retroativa';end if;
 if exists(select from public.stock_movements where company_id=cid) or exists(select from public.inventory_operations where company_id=cid) or exists(select from public.kit_checklist_submissions where company_id=cid) or exists(select from public.shipment_kit_items where company_id=cid) then raise exception 'Criou dados de materiais ou estoque';end if;
 if exists(select from public.shipment_kit_status where kit_id=k) then raise exception 'Histórico rotulado como kit conferível';end if;
 if (select due_on from public.production_deadlines where kit_id=k) is not null then raise exception 'Prazo inventado';end if;
 result_data:=public.production_tracking_history(b,o,w,'distributions',1);
 if result_data->'rows'->0->>'historical_distributed_on'<>day::text then raise exception 'Origem histórica ausente';end if;
 begin perform public.submit_shipment_checklist(gen_random_uuid(),k,'[]');raise exception 'Conferência histórica aceita';exception when invalid_parameter_value then null;end;
 begin perform public.record_kit_delivery(gen_random_uuid(),k,'[]');raise exception 'Entrega de material histórica aceita';exception when invalid_parameter_value then null;end;
 begin perform public.register_historical_distribution(key_id,o,w,99,day,'Saldo inicial informado pelo responsável.');raise exception 'Replay divergente aceito';exception when invalid_parameter_value then null;end;
 begin perform public.register_historical_distribution(gen_random_uuid(),o,w,1.5,day,'Origem');raise exception 'Fração aceita';exception when invalid_parameter_value then null;end;
 begin perform public.register_historical_distribution(gen_random_uuid(),o,w,1,day+9,'Origem');raise exception 'Futuro aceito';exception when invalid_parameter_value then null;end;
 begin perform public.register_historical_distribution(gen_random_uuid(),o,gen_random_uuid(),1,day,'Origem');raise exception 'Facção falsa aceita';exception when invalid_parameter_value then null;end;
 op:=(public.register_inventory_operation(gen_random_uuid(),'bag_receipt',o,w,jsonb_build_array(jsonb_build_object('quantity','40')),p_kit_id=>k)->>'operation_id')::uuid;
 if (select remaining_quantity::numeric from public.shipment_receipt_progress where kit_id=k)<>60 then raise exception 'Recolhimento parcial falhou';end if;
 perform public.register_inventory_operation(gen_random_uuid(),'reversal',p_reversal_of=>op);
 if (select remaining_quantity::numeric from public.shipment_receipt_progress where kit_id=k)<>100 then raise exception 'Estorno não reabriu saldo';end if;
 result_data:=public.register_inventory_operation(gen_random_uuid(),'bag_receipt',o,w,jsonb_build_array(jsonb_build_object('quantity','110')),p_kit_id=>k);
 if result_data->'warnings'->0->>'code'<>'recebimento_excedente_remessa' then raise exception 'Excedente sem aviso';end if;
 if exists(select from public.stock_movements where company_id=cid and material_id is not null) then raise exception 'Histórico movimentou insumos';end if;
 perform set_config('test.historical_kit',k::text,true);perform set_config('test.historical_order',o::text,true);perform set_config('test.historical_workshop',w::text,true);
end $$;
set local role authenticated;
do $$
declare recipients uuid[];
begin
 select array_agg(workshop_id order by workshop_id) into recipients
 from public.production_tracking
 where company_id='82222222-2222-4222-8222-222222222222'
   and order_id=current_setting('test.historical_order')::uuid
   and bag_id=current_setting('test.historical_bag')::uuid and distribution_count<>'0';
 if recipients is distinct from array[current_setting('test.historical_workshop')::uuid] then
  raise exception 'A consulta incluiu facção de outro componente ou sem distribuição';
 end if;
 begin update public.shipment_kits set historical_distributed_on=current_date where id=current_setting('test.historical_kit')::uuid;raise exception 'Escrita direta permitida';exception when insufficient_privilege then null;end;
end $$;
reset role;
insert into auth.users(id) values('83333333-3333-4333-8333-333333333333');
insert into public.companies(id,name) values('84444444-4444-4444-8444-444444444444','__other_historical__');
insert into public.company_users(user_id,company_id,role) values('83333333-3333-4333-8333-333333333333','84444444-4444-4444-8444-444444444444','gerente_logistico');
select set_config('request.jwt.claims','{"sub":"83333333-3333-4333-8333-333333333333","role":"authenticated"}',true);
set local role authenticated;
do $$ begin
 if exists(select from public.production_kit_distribution where kit_id=current_setting('test.historical_kit')::uuid) then raise exception 'Vazamento multiempresa';end if;
 if exists(select from public.production_tracking where order_id=current_setting('test.historical_order')::uuid) then raise exception 'Destinatários visíveis a outra empresa';end if;
 if exists(select from public.driver_open_receipts where kit_id=current_setting('test.historical_kit')::uuid) then raise exception 'Recolhimento visível a outra empresa';end if;
 begin perform public.register_historical_distribution(gen_random_uuid(),current_setting('test.historical_order')::uuid,current_setting('test.historical_workshop')::uuid,1,current_date,'Origem');raise exception 'Referências de outra empresa aceitas';exception when invalid_parameter_value then null;end;
end $$;
reset role;
update public.company_users set role='motorista' where user_id='83333333-3333-4333-8333-333333333333';
set local role authenticated;
do $$ begin
 begin perform public.register_historical_distribution(gen_random_uuid(),current_setting('test.historical_order')::uuid,current_setting('test.historical_workshop')::uuid,1,current_date,'Origem');raise exception 'Motorista importou histórico';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform public.register_historical_distribution(gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),1,current_date,'Origem');raise exception 'Anônimo importou histórico';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
