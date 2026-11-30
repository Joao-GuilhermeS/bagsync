-- Cadastro REAL autorizado. Somente LIRA SERVICES / BagSync ppgeveafuhgoymtvvrya.
-- Distribuições de peças, sem materiais, conferências ou recolhimentos presumidos.
-- Simulação por padrão: ROLLBACK. Aplicação permanente troca apenas por COMMIT.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
select set_config('request.jwt.claims','{"sub":"aeaa0519-cad6-453f-ae6a-0787dd527120","role":"authenticated"}',true);
set local role authenticated;
do $$
declare cid constant uuid:='abd23955-cf67-4354-8d67-ae0b7dbec40f'; oid uuid; wid uuid; r record; matches integer;
begin
 if not exists(select from public.companies where id=cid and name='LIRA SERVICES') then raise exception 'Empresa divergente';end if;
 select count(*),(array_agg(o.id))[1] into matches,oid from public.production_orders o
 join public.production_order_groups g on g.company_id=o.company_id and g.id=o.group_id
 where o.company_id=cid and lower(g.name)='itaitinga' and lower(o.component_name)='fundamental' and o.expected_quantity=9621;
 if matches<>1 then raise exception 'Componente Fundamental ausente ou ambíguo';end if;
 for r in select * from (values
 ('Ademir',1000,date '2026-11-11'),('Adson',500,date '2026-11-12'),('Alessandra',400,date '2026-11-13'),
 ('Gean',2000,date '2026-11-11'),('Iago',300,date '2026-11-13'),('Louro',1000,date '2026-11-12'),
 ('Luan',400,date '2026-11-12'),('Meire',200,date '2026-11-16'),('Reinaldo',200,date '2026-11-13'),('Saynara',500,date '2026-11-12')
 ) as entries(name,quantity,distributed_on) loop
  select count(*),(array_agg(id))[1] into matches,wid from public.workshops where company_id=cid and lower(btrim(name))=lower(r.name);
  if matches<>1 then raise exception 'Costureiro ausente ou ambíguo: %',r.name;end if;
  perform public.register_historical_distribution(md5('historical-itaitinga-fundamental-20261124:'||cid||':'||wid||':'||r.distributed_on)::uuid,
   oid,wid,r.quantity,r.distributed_on,'Distribuição anterior ao início do uso do sistema, informada pelo responsável em 24/11/2026. Sem quantidades de materiais ou recolhimentos informadas.');
 end loop;
 if (select count(*) from public.shipment_kits where company_id=cid and order_id=oid and historical_distributed_on is not null)<>10
 or (select sum(bag_quantity) from public.shipment_kits where company_id=cid and order_id=oid and historical_distributed_on is not null)<>6500 then
 raise exception 'Totais divergentes';end if;
end $$;
select w.name,k.bag_quantity,k.historical_distributed_on from public.shipment_kits k
join public.workshops w on w.company_id=k.company_id and w.id=k.workshop_id
where k.company_id='abd23955-cf67-4354-8d67-ae0b7dbec40f' and k.historical_distributed_on is not null order by w.name;
reset role;
rollback;
