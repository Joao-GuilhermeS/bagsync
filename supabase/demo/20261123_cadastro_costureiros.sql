-- Cadastro real solicitado pelo responsável em 23/11/2026. Não é demonstração.
-- Somente BagSync ppgeveafuhgoymtvvrya / empresa LIRA SERVICES.
-- Sem contas Auth, contatos presumidos, remessas ou distribuição de quantidades.
-- Por padrão simula com ROLLBACK. Aplicação permanente usa COMMIT.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
select set_config('request.jwt.claims','{"sub":"aeaa0519-cad6-453f-ae6a-0787dd527120","role":"authenticated"}',true);
set local role authenticated;
do $$
declare
 cid constant uuid:='abd23955-cf67-4354-8d67-ae0b7dbec40f';
 nomes constant text[]:=array['Gean','Louro','Ademir','Luan','Adson','Saynara','Reinaldo','Iago','Alessandra','Meire'];
 nome_cadastro text; existentes bigint;
begin
 if not exists(select from public.companies where id=cid and name='LIRA SERVICES') or not public.has_permission('cadastros') then
  raise exception 'Empresa ou permissão divergente';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(cid::text,0));
 foreach nome_cadastro in array nomes loop
  select count(*) into existentes from public.workshops where company_id=cid and lower(btrim(name))=lower(nome_cadastro);
  if existentes>1 then raise exception 'Nome ambíguo: %',nome_cadastro;end if;
  if existentes=0 then
   insert into public.workshops(id,company_id,name)
    values(md5('costureiros-reais-20261123:'||cid::text||':'||lower(nome_cadastro))::uuid,cid,nome_cadastro);
  end if;
 end loop;
 if (select count(*) from public.workshops where company_id=cid and lower(btrim(name))=any(array(select lower(x) from unnest(nomes) as n(x))))<>10 then
  raise exception 'Quantidade de cadastros divergente';
 end if;
end $$;
select name from public.workshops
where company_id='abd23955-cf67-4354-8d67-ae0b7dbec40f'
 and lower(btrim(name))=any(array['gean','louro','ademir','luan','adson','saynara','reinaldo','iago','alessandra','meire'])
order by name;
reset role;
rollback;
