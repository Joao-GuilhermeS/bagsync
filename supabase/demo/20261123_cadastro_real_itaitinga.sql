-- CADASTRO REAL solicitado pelo responsável em 23/11/2026; NÃO é carga demonstrativa.
-- Projeto exclusivo BagSync ppgeveafuhgoymtvvrya / LIRA SERVICES.
-- Quantidades do pedido confirmadas; estoque permanece sem saldo inicial.
-- Fundamental e infantil: 25 itens em caixa OK com quantidade parcial disponível na saída.
-- Estojo: checklist será definido posteriormente.
-- Idempotente, sem sobrescrever unidades ou checklists já divergentes.
-- Por padrão simula com ROLLBACK. Aplicação permanente utiliza COMMIT após validação.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
select set_config('request.jwt.claims','{"sub":"aeaa0519-cad6-453f-ae6a-0787dd527120","role":"authenticated"}',true);
set local role authenticated;
do $$
declare
 cid constant uuid:='abd23955-cf67-4354-8d67-ae0b7dbec40f';
 actor constant uuid:='aeaa0519-cad6-453f-ae6a-0787dd527120';
 item record; part record; material uuid; model uuid; target_unit uuid; n bigint;
 components jsonb:='[]'; gid uuid; stock_before bigint;
begin
 if not exists(select from public.companies where id=cid and name='LIRA SERVICES')
  or not exists(select from public.company_users where user_id=actor and company_id=cid and role='gerente_logistico')
  or not public.has_permission('cadastros') or not public.has_permission('pedidos') then
  raise exception 'Empresa ou permissões divergentes';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(cid::text,0));
 select count(*) into stock_before from public.stock_movements where company_id=cid;
 for item in select * from (values
  (1,'Corpo','un'),(2,'Fole','un'),(3,'Parte do zíper','un'),(4,'Pala do bolso','un'),
  (5,'Bolso','un'),(6,'Batida','un'),(7,'Orla','un'),(8,'Tela','un'),
  (9,'Linha','un'),(10,'Cursor','un'),(11,'Alça','un'),(12,'Forro','un'),
  (13,'Pegador','un'),(14,'Alça de baixo','un'),(15,'Castelinho plástico','un'),
  (16,'Elástico','m'),(17,'Pegador de borracha','un'),(18,'Zíper','m'),
  (19,'Vivo','m'),(20,'Emenda do vivo','m'),(21,'Manta','un'),
  (22,'Triângulo','un'),(23,'Plástico','un'),(24,'Forro do bolso','un'),(25,'Gorgurão','m')
 ) as v(position,name,symbol) order by position loop
  select id into target_unit from public.measurement_units where company_id=cid and symbol=item.symbol;
  if target_unit is null then raise exception 'Unidade predefinida ausente: %',item.symbol;end if;
  select count(*) into n from public.materials where company_id=cid and lower(btrim(name))=lower(item.name);
  if n>1 then raise exception 'Material ambíguo: %',item.name;end if;
  if n=0 then
   insert into public.materials(id,company_id,name,unit_id)
    values(md5('itaitinga-real:material:'||cid::text||':'||item.name)::uuid,cid,item.name,target_unit) returning id into material;
  else
   select id into material from public.materials where company_id=cid and lower(btrim(name))=lower(item.name) and materials.unit_id=target_unit;
   if material is null then raise exception 'Unidade divergente no material %',item.name;end if;
  end if;
 end loop;
 for part in select * from(values('Fundamental','9621'),('Infantil','3248'),('Estojo','9621')) as p(name,quantity) loop
  select count(*) into n from public.bags where company_id=cid and name='Itaitinga - '||part.name;
  if n>1 then raise exception 'Modelo duplicado: %',part.name;end if;
  select id into model from public.bags where company_id=cid and name='Itaitinga - '||part.name;
  if model is null then
   insert into public.bags(id,company_id,name)
    values(md5('itaitinga-real:model:'||cid::text||':'||part.name)::uuid,cid,'Itaitinga - '||part.name) returning id into model;
  end if;
  components:=components||jsonb_build_array(jsonb_build_object('name',part.name,'bag_id',model,'quantity',part.quantity));
  if part.name<>'Estojo' then
   for item in select * from(values
    (1,'Corpo'),(2,'Fole'),(3,'Parte do zíper'),(4,'Pala do bolso'),(5,'Bolso'),(6,'Batida'),
    (7,'Orla'),(8,'Tela'),(9,'Linha'),(10,'Cursor'),(11,'Alça'),(12,'Forro'),(13,'Pegador'),
    (14,'Alça de baixo'),(15,'Castelinho plástico'),(16,'Elástico'),(17,'Pegador de borracha'),
    (18,'Zíper'),(19,'Vivo'),(20,'Emenda do vivo'),(21,'Manta'),(22,'Triângulo'),
    (23,'Plástico'),(24,'Forro do bolso'),(25,'Gorgurão')
   ) as v(position,name) order by position loop
    select id into material from public.materials where company_id=cid and name=item.name;
    if material is null then raise exception 'Material ausente: %',item.name;end if;
    select count(*) into n from public.bag_checklist_items where company_id=cid and bag_id=model and material_id=material;
    if n>1 then raise exception 'Item de checklist duplicado: %',item.name;end if;
    if n=0 then
     insert into public.bag_checklist_items(id,company_id,bag_id,material_id,label,position,input_type,active)
      values(md5('itaitinga-real:checklist:'||model::text||':'||material::text)::uuid,cid,model,material,item.name,item.position,'checkbox',true);
    elsif not exists(select from public.bag_checklist_items where company_id=cid and bag_id=model and material_id=material and label=item.name and position=item.position and input_type='checkbox' and active) then
     raise exception 'Checklist existente divergente: %',item.name;
    end if;
   end loop;
  end if;
 end loop;
 gid:=(public.create_production_group(md5('itaitinga-real:pedido:'||cid::text)::uuid,'Itaitinga',components)->>'order_id')::uuid;
 if (select expected_quantity from public.production_order_overview where id=gid)<>22490
  or (select component_count from public.production_order_overview where id=gid)<>3 then
  raise exception 'Pedido diverge das quantidades autorizadas';
 end if;
 if (select count(*) from public.stock_movements where company_id=cid)<>stock_before then raise exception 'Cadastro alterou estoque';end if;
end $$;
select name,expected_quantity::text,component_count::text from public.production_order_overview where company_id='abd23955-cf67-4354-8d67-ae0b7dbec40f' and name='Itaitinga';
reset role;
rollback;
