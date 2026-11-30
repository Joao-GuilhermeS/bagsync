-- Pedido comercial/principal agrupa componentes que reutilizam o razão de produção existente.
create table public.production_order_groups (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id),
 request_key uuid not null,
 name text not null check(length(btrim(name)) between 1 and 120),
 initial_components jsonb not null,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 unique(company_id,id), unique(company_id,request_key)
);
alter table public.production_orders add column group_id uuid, add column component_name text;
alter table public.production_orders add constraint production_order_group_fk
 foreign key(company_id,group_id) references public.production_order_groups(company_id,id);
alter table public.production_orders add constraint production_order_component_pair
 check ((group_id is null and component_name is null) or (group_id is not null and component_name is not null and length(btrim(component_name)) between 1 and 120));
create index production_orders_group_idx on public.production_orders(company_id,group_id);
create unique index production_orders_component_name_idx on public.production_orders(company_id,group_id,lower(btrim(component_name))) where group_id is not null;
create table public.production_component_batches (
 company_id uuid not null references public.companies(id),
 request_key uuid not null,
 group_id uuid not null,
 components jsonb not null,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 primary key(company_id,request_key),
 foreign key(company_id,group_id) references public.production_order_groups(company_id,id)
);
create index production_component_batches_group_idx on public.production_component_batches(company_id,group_id);
alter table public.production_order_groups enable row level security;
alter table public.production_component_batches enable row level security;
revoke all on public.production_order_groups,public.production_component_batches from public,anon,authenticated;
grant select on public.production_order_groups,public.production_component_batches to authenticated;
create policy order_groups_read on public.production_order_groups for select to authenticated
 using(company_id in(select company_id from public.company_users where user_id=(select auth.uid())));
create policy component_batches_read on public.production_component_batches for select to authenticated
 using(company_id in(select company_id from public.company_users where user_id=(select auth.uid())));

create function public.add_production_components(p_group_id uuid,p_request_key uuid,p_components jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cid uuid; parent public.production_order_groups; previous public.production_component_batches; legacy public.production_orders;
 item jsonb; label text; model uuid; quantity numeric; order_id uuid; position integer:=0;
begin
 perform bagsync_private.require_feature('pedidos');
 cid:=bagsync_private.lock_company(array['gerente_logistico']);
 if p_request_key is null or p_group_id is null or jsonb_typeof(p_components) is distinct from 'array' then
  raise exception using errcode='22023',message='Componentes inválidos.';
 end if;
 if jsonb_array_length(p_components) not between 1 and 50 then
  raise exception using errcode='22023',message='Inclua de 1 a 50 componentes por envio.';
 end if;
 select * into parent from public.production_order_groups where company_id=cid and id=p_group_id;
 if not found then
  select * into legacy from public.production_orders where company_id=cid and id=p_group_id;
  if not found then raise exception using errcode='42501',message='Pedido não autorizado.';end if;
  if legacy.group_id is not null then
   select * into parent from public.production_order_groups where company_id=cid and id=legacy.group_id;
  else
   -- Converte somente a organização do pedido legado; IDs, estoque e histórico ficam intactos.
   insert into public.production_order_groups(company_id,request_key,name,initial_components,created_by)
    values(cid,md5('legacy-group:'||legacy.id::text)::uuid,left(legacy.name,120),'[]'::jsonb,auth.uid()) returning * into parent;
   update public.production_orders set group_id=parent.id,
    component_name=(select left(name,120) from public.bags where id=legacy.bag_id and company_id=cid)
    where company_id=cid and id=legacy.id;
  end if;
 end if;
 select * into previous from public.production_component_batches where company_id=cid and request_key=p_request_key;
 if found then
  if previous.group_id is distinct from parent.id or previous.components is distinct from p_components then
   raise exception using errcode='22023',message='Chave utilizada para outra inclusão.';
  end if;
  return jsonb_build_object('order_id',parent.id);
 end if;
 for item in select value from jsonb_array_elements(p_components) loop
  position:=position+1;
  if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'name') is distinct from 'string'
   or jsonb_typeof(item->'quantity') is distinct from 'string' or jsonb_typeof(item->'bag_id') is distinct from 'string' then
   raise exception using errcode='22023',message='Componente inválido.';
  end if;
  label:=btrim(item->>'name');
  if length(label) not between 1 and 120 or (item->>'quantity') !~ '^[0-9]+$' then
   raise exception using errcode='22023',message='Informe nome e quantidade inteira positiva.';
  end if;
  model:=(item->>'bag_id')::uuid; quantity:=(item->>'quantity')::numeric;
  if quantity<=0 or not exists(select from public.bags where company_id=cid and id=model) then
   raise exception using errcode='22023',message='Modelo ou quantidade inválidos.';
  end if;
  -- Cada componente conserva modelo/checklist, quantidade, remessas e razão próprios.
  if exists(select from public.production_orders where company_id=cid and request_key=md5(p_request_key::text||':'||position::text)::uuid) then
   raise exception using errcode='22023',message='Referência do componente já utilizada.';
  end if;
  order_id:=(public.create_production_order(md5(p_request_key::text||':'||position::text)::uuid,
   parent.name||' · '||label,model,quantity)->>'order_id')::uuid;
  update public.production_orders set group_id=parent.id,component_name=label
   where company_id=cid and id=order_id and group_id is null;
  if not found then raise exception using errcode='22023',message='Referência do componente já utilizada.';end if;
 end loop;
 insert into public.production_component_batches(company_id,request_key,group_id,components,created_by)
 values(cid,p_request_key,parent.id,p_components,auth.uid());
 return jsonb_build_object('order_id',parent.id);
end $$;
revoke all on function public.add_production_components(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.add_production_components(uuid,uuid,jsonb) to authenticated;

create function public.create_production_group(p_request_key uuid,p_name text,p_components jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare cid uuid; previous public.production_order_groups; new_id uuid;
begin
 perform bagsync_private.require_feature('pedidos');
 cid:=bagsync_private.lock_company(array['gerente_logistico']);
 if p_request_key is null or p_name is null or length(btrim(p_name)) not between 1 and 120 then
  raise exception using errcode='22023',message='Informe o nome do pedido (até 120 caracteres).';
 end if;
 select * into previous from public.production_order_groups where company_id=cid and request_key=p_request_key;
 if found then
  if previous.name is distinct from btrim(p_name) or previous.initial_components is distinct from p_components then
   raise exception using errcode='22023',message='Chave utilizada para outro pedido.';
  end if;
  return jsonb_build_object('order_id',previous.id);
 end if;
 insert into public.production_order_groups(company_id,request_key,name,initial_components,created_by)
 values(cid,p_request_key,btrim(p_name),p_components,auth.uid()) returning id into new_id;
 perform public.add_production_components(new_id,p_request_key,p_components);
 return jsonb_build_object('order_id',new_id);
end $$;
revoke all on function public.create_production_group(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.create_production_group(uuid,text,jsonb) to authenticated;

create view public.production_component_progress with(security_invoker=true) as
select o.company_id,o.group_id,o.id,o.name,o.component_name,o.bag_id,b.name as model_name,o.created_at,
 o.expected_quantity,coalesce(p.received_quantity,0) as received_quantity,
 coalesce(d.quantity,0) as distributed_quantity,
 o.expected_quantity-coalesce(p.received_quantity,0) as remaining_quantity,
 coalesce(p.excess_receipt,false) as excess_receipt
from public.production_orders o
join public.bags b on b.company_id=o.company_id and b.id=o.bag_id
left join public.production_order_progress p on p.company_id=o.company_id and p.order_id=o.id
left join (
 select company_id,order_id,sum(distributed_quantity::numeric) as quantity
 from public.production_tracking group by company_id,order_id
) d on d.company_id=o.company_id and d.order_id=o.id;

create view public.production_order_overview with(security_invoker=true) as
select g.company_id,g.id,g.name,g.created_at,true as grouped,count(p.id) as component_count,
 coalesce(sum(p.expected_quantity),0) as expected_quantity,coalesce(sum(p.received_quantity),0) as received_quantity,
 coalesce(sum(greatest(p.remaining_quantity,0)),0) as remaining_quantity,
 coalesce(bool_or(p.excess_receipt),false) as excess_receipt,
 coalesce(string_agg(p.component_name,' · ' order by p.created_at,p.id),'') as components
from public.production_order_groups g
left join public.production_component_progress p on p.company_id=g.company_id and p.group_id=g.id
group by g.company_id,g.id,g.name,g.created_at
union all
select p.company_id,p.id,p.name,p.created_at,false,1::bigint,p.expected_quantity,p.received_quantity,
 greatest(p.remaining_quantity,0),p.excess_receipt,p.model_name
from public.production_component_progress p where p.group_id is null;
revoke all on public.production_component_progress,public.production_order_overview from public,anon;
grant select on public.production_component_progress,public.production_order_overview to authenticated;
comment on table public.production_order_groups is 'Pedido principal que agrupa componentes de produção com controle individual.';
comment on table public.production_component_batches is 'Histórico imutável de inclusão de componentes com idempotência. Sem movimentos de estoque.';
comment on column public.production_orders.group_id is 'Pedido principal opcional; pedidos legados permanecem independentes.';
