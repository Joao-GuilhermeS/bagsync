-- Persistent incomplete-kit lifecycle and explicit complement dispatch linkage.
alter table public.kit_checklist_submissions
 add column dispatch_type text not null default 'original' check(dispatch_type in('original','complemento')),
 add column complement_of_submission_id uuid;

create table public.shipment_kit_complements (
 company_id uuid not null references public.companies(id),
 kit_id uuid not null,
 original_submission_id uuid not null,
 latest_complement_submission_id uuid,
 status text not null check(status in('incompleto','em_rota','concluido')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 resolved_at timestamptz,
 primary key(company_id,kit_id),
 foreign key(company_id,kit_id) references public.shipment_kits(company_id,id),
 foreign key(company_id,original_submission_id) references public.kit_checklist_submissions(company_id,id),
 foreign key(company_id,latest_complement_submission_id) references public.kit_checklist_submissions(company_id,id)
);

create table public.shipment_kit_complement_events (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id),
 kit_id uuid not null,
 request_key uuid not null,
 submission_id uuid,
 status text not null check(status in('incompleto','em_rota','concluido')),
 note text,
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 unique(company_id,id),
 unique(company_id,request_key,status),
 foreign key(company_id,kit_id) references public.shipment_kits(company_id,id),
 foreign key(company_id,submission_id) references public.kit_checklist_submissions(company_id,id)
);
create index shipment_kit_complements_status_idx on public.shipment_kit_complements(company_id,status,updated_at desc);
create index shipment_kit_complement_events_history_idx on public.shipment_kit_complement_events(company_id,kit_id,created_at desc,id);
alter table public.shipment_kit_complements enable row level security;
alter table public.shipment_kit_complement_events enable row level security;
revoke all on public.shipment_kit_complements,public.shipment_kit_complement_events from public,anon,authenticated;
grant select on public.shipment_kit_complements,public.shipment_kit_complement_events to authenticated;
create policy shipment_kit_complements_read on public.shipment_kit_complements for select to authenticated
 using(company_id in(select company_id from public.company_users where user_id=(select auth.uid())));
create policy shipment_kit_complement_events_read on public.shipment_kit_complement_events for select to authenticated
 using(company_id in(select company_id from public.company_users where user_id=(select auth.uid())));

alter table public.kit_checklist_submissions add constraint kit_checklist_submissions_complement_fk
 foreign key(company_id,complement_of_submission_id) references public.kit_checklist_submissions(company_id,id);
create index kit_checklist_submissions_complement_idx on public.kit_checklist_submissions(company_id,complement_of_submission_id)
 where complement_of_submission_id is not null;

-- Keep previously marked kits visible after their first delivery.
with first_mark as (
 select distinct on(e.company_id,e.kit_id) e.company_id,e.kit_id,s.id as submission_id,e.request_key,e.note,e.created_by
 from public.shipment_kit_review_events e
 join public.kit_checklist_submissions s on s.company_id=e.company_id and s.request_key=e.request_key
 where e.incomplete
 order by e.company_id,e.kit_id,e.sequence
), still_incomplete as (
 select f.* from first_mark f
 where (select e.incomplete from public.shipment_kit_review_events e where e.company_id=f.company_id and e.kit_id=f.kit_id order by e.sequence desc limit 1)
)
insert into public.shipment_kit_complements(company_id,kit_id,original_submission_id,status)
select company_id,kit_id,submission_id,'incompleto' from still_incomplete
on conflict(company_id,kit_id) do nothing;
insert into public.shipment_kit_complement_events(company_id,kit_id,request_key,submission_id,status,note,created_by)
select c.company_id,c.kit_id,f.request_key,f.submission_id,'incompleto',f.note,f.created_by
from public.shipment_kit_complements c
join (
 select distinct on(e.company_id,e.kit_id) e.company_id,e.kit_id,s.id as submission_id,e.request_key,e.note,e.created_by
 from public.shipment_kit_review_events e join public.kit_checklist_submissions s on s.company_id=e.company_id and s.request_key=e.request_key
 where e.incomplete order by e.company_id,e.kit_id,e.sequence
) f on f.company_id=c.company_id and f.kit_id=c.kit_id
on conflict(company_id,request_key,status) do nothing;

create function bagsync_private.sync_shipment_kit_complement_review() returns trigger
language plpgsql security definer set search_path='' as $$
declare cid uuid:=new.company_id; sid uuid; root_id uuid; current_row public.shipment_kit_complements; positive_quantity boolean; next_status text;
begin
 select id into sid from public.kit_checklist_submissions where company_id=cid and request_key=new.request_key;
 if sid is null then return new; end if;
 select exists(select 1 from public.kit_checklist_answers where company_id=cid and submission_id=sid and quantity>0) into positive_quantity;
 select * into current_row from public.shipment_kit_complements where company_id=cid and kit_id=new.kit_id for update;
 if not found then
  if not new.incomplete then return new; end if;
  insert into public.shipment_kit_complements(company_id,kit_id,original_submission_id,status)
   values(cid,new.kit_id,sid,'incompleto') returning * into current_row;
  insert into public.shipment_kit_complement_events(company_id,kit_id,request_key,submission_id,status,note,created_by)
   values(cid,new.kit_id,new.request_key,sid,'incompleto',new.note,new.created_by)
   on conflict(company_id,request_key,status) do nothing;
  return new;
 end if;
 root_id:=current_row.original_submission_id;
 if current_row.status='concluido' then
  if not new.incomplete then return new; end if;
  if sid<>root_id and positive_quantity then
   update public.kit_checklist_submissions set dispatch_type='complemento',complement_of_submission_id=root_id where company_id=cid and id=sid;
   update public.shipment_kit_complements set status='em_rota',latest_complement_submission_id=sid,resolved_at=null,updated_at=now()
    where company_id=cid and kit_id=new.kit_id;
   next_status:='em_rota';
  else
   update public.shipment_kit_complements set status='incompleto',latest_complement_submission_id=null,resolved_at=null,updated_at=now()
    where company_id=cid and kit_id=new.kit_id;
   next_status:='incompleto';
  end if;
 elsif sid<>root_id and positive_quantity then
  update public.kit_checklist_submissions set dispatch_type='complemento',complement_of_submission_id=root_id where company_id=cid and id=sid;
  update public.shipment_kit_complements set status='em_rota',latest_complement_submission_id=sid,resolved_at=null,updated_at=now()
   where company_id=cid and kit_id=new.kit_id;
  next_status:='em_rota';
 elsif new.incomplete and current_row.status<>'em_rota' then
  update public.shipment_kit_complements set status='incompleto',updated_at=now() where company_id=cid and kit_id=new.kit_id;
  next_status:='incompleto';
 else return new;
 end if;
 insert into public.shipment_kit_complement_events(company_id,kit_id,request_key,submission_id,status,note,created_by)
 values(cid,new.kit_id,new.request_key,sid,next_status,new.note,new.created_by)
 on conflict(company_id,request_key,status) do nothing;
 return new;
end $$;
revoke all on function bagsync_private.sync_shipment_kit_complement_review() from public,anon,authenticated;
create trigger shipment_kit_complement_review_sync after insert on public.shipment_kit_review_events
 for each row execute function bagsync_private.sync_shipment_kit_complement_review();

create function bagsync_private.sync_shipment_kit_complement_delivery() returns trigger
language plpgsql security definer set search_path='' as $$
declare current_row public.shipment_kit_complements; pending_count bigint; manual_incomplete boolean; next_status text;
begin
 select * into current_row from public.shipment_kit_complements c
 where c.company_id=new.company_id and c.latest_complement_submission_id=new.submission_id and c.status='em_rota' for update;
 if not found then return new; end if;
 select pending_items into pending_count from public.shipment_kit_status where company_id=new.company_id and kit_id=current_row.kit_id;
 select incomplete into manual_incomplete from public.shipment_kit_review_events where company_id=new.company_id and kit_id=current_row.kit_id order by sequence desc limit 1;
 if coalesce(pending_count,0)=0 and not coalesce(manual_incomplete,true) then next_status:='concluido';else next_status:='incompleto';end if;
 update public.shipment_kit_complements set status=next_status,updated_at=now(),resolved_at=case when next_status='concluido' then now() else null end
 where company_id=new.company_id and kit_id=current_row.kit_id;
 insert into public.shipment_kit_complement_events(company_id,kit_id,request_key,submission_id,status,note,created_by)
 values(new.company_id,current_row.kit_id,new.request_key,new.submission_id,next_status,new.note,new.created_by)
 on conflict(company_id,request_key,status) do nothing;
 return new;
end $$;
revoke all on function bagsync_private.sync_shipment_kit_complement_delivery() from public,anon,authenticated;
create trigger shipment_kit_complement_delivery_sync after insert on public.shipment_delivery_confirmations
 for each row execute function bagsync_private.sync_shipment_kit_complement_delivery();

-- Serialize follow-up creation against delivery confirmation and reject duplicate in-route/closed complements.
-- Current dispatches do not create inventory operations; confirmation follows positive checklist quantities.
create or replace function public.confirm_shipment_delivery(p_request_key uuid,p_submission_id uuid,p_note text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare cid uuid; existing public.shipment_delivery_confirmations; sid uuid; op uuid; kit uuid; nid uuid;
begin
 cid:=bagsync_private.lock_company(array['gerente_logistico','motorista']);
 if p_request_key is null or p_submission_id is null or length(coalesce(p_note,''))>2000 then
  raise exception using errcode='22023',message='Dados da confirmação inválidos.';
 end if;
 select * into existing from public.shipment_delivery_confirmations where company_id=cid and request_key=p_request_key;
 if found then
  if existing.submission_id is distinct from p_submission_id or existing.note is distinct from coalesce(p_note,'') then
   raise exception using errcode='22023',message='Chave já usada com outros dados.';
  end if;
  return jsonb_build_object('confirmation_id',existing.id);
 end if;
 select s.id,s.operation_id,s.kit_id into sid,op,kit from public.kit_checklist_submissions s
 where s.company_id=cid and s.id=p_submission_id;
 if sid is null then raise exception using errcode='22023',message='Romaneio indisponível para entrega.';end if;
 perform 1 from public.shipment_kits k where k.company_id=cid and k.id=kit and k.excluded_at is null for update;
 if not found
  or (op is not null and exists(select 1 from public.inventory_operations where company_id=cid and reversal_of=op))
  or (op is null and not exists(select 1 from public.kit_checklist_answers a where a.company_id=cid and a.submission_id=sid and a.quantity>0)) then
  raise exception using errcode='22023',message='Romaneio sem quantidade enviada, estornado ou indisponível para entrega.';
 end if;
 if exists(select 1 from public.shipment_delivery_confirmations where company_id=cid and submission_id=sid) then
  raise exception using errcode='22023',message='Entrega já confirmada. Atualize a consulta.';
 end if;
 insert into public.shipment_delivery_confirmations(company_id,submission_id,request_key,note,created_by)
 values(cid,sid,p_request_key,coalesce(p_note,''),auth.uid()) returning id into nid;
 return jsonb_build_object('confirmation_id',nid);
end $$;
revoke all on function public.confirm_shipment_delivery(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.confirm_shipment_delivery(uuid,uuid,text) to authenticated;

create or replace function public.submit_shipment_checklist_review(
 p_request_key uuid,p_kit_id uuid,p_answers jsonb,p_note text default null,p_incomplete boolean default false
) returns jsonb language plpgsql security definer set search_path='' as $$
declare cid uuid; prior public.kit_checklist_submissions; result_data jsonb; sid uuid; dispatch_type text; parent_id uuid; lifecycle_status text;
begin
 cid:=bagsync_private.lock_company(array['gerente_logistico']);
 perform 1 from public.shipment_kits where company_id=cid and id=p_kit_id and excluded_at is null for update;
 if not found then raise exception using errcode='22023',message='Remessa inválida ou arquivada.';end if;
 select * into prior from public.kit_checklist_submissions where company_id=cid and request_key=p_request_key;
 if not found then
  select status into lifecycle_status from public.shipment_kit_complements where company_id=cid and kit_id=p_kit_id;
  if lifecycle_status='em_rota' then raise exception using errcode='22023',message='O complemento já está na rota. Aguarde a confirmação do motorista.';end if;
  if lifecycle_status='concluido' then raise exception using errcode='22023',message='Este pedido já teve o complemento entregue.';end if;
 end if;
 result_data:=public.submit_shipment_checklist(p_request_key,p_kit_id,p_answers,p_note);
 perform public.set_shipment_kit_review(p_request_key,p_kit_id,p_incomplete,p_note);
 sid:=(result_data->>'submission_id')::uuid;
 select s.dispatch_type,s.complement_of_submission_id into dispatch_type,parent_id from public.kit_checklist_submissions s where s.company_id=cid and s.id=sid;
 select c.status into lifecycle_status from public.shipment_kit_complements c where c.company_id=cid and c.kit_id=p_kit_id;
 return result_data||jsonb_build_object(
  'kit_status',(select status from public.shipment_kit_status where company_id=cid and kit_id=p_kit_id),
  'dispatch_type',dispatch_type,'complement_of_submission_id',parent_id,'complement_status',lifecycle_status
 );
end $$;
revoke all on function public.submit_shipment_checklist_review(uuid,uuid,jsonb,text,boolean) from public,anon,authenticated;
grant execute on function public.submit_shipment_checklist_review(uuid,uuid,jsonb,text,boolean) to authenticated;

create or replace view public.shipment_dispatches with(security_invoker=true) as
select s.company_id,s.id as submission_id,s.kit_id,s.operation_id,s.created_at as issued_at,s.note,
 k.order_id,k.workshop_id,k.bag_id,k.bag_quantity,
 c.id as confirmation_id,c.created_at as delivered_at,c.note as delivery_note,
 case when r.id is not null then 'estornado' when c.id is not null then 'entregue' else 'a_entregar' end as delivery_status,
 s.dispatch_type,s.complement_of_submission_id
from public.kit_checklist_submissions s
join public.shipment_kits k on k.company_id=s.company_id and k.id=s.kit_id
left join public.shipment_delivery_confirmations c on c.company_id=s.company_id and c.submission_id=s.id
left join public.inventory_operations r on r.company_id=s.company_id and r.reversal_of=s.operation_id
where k.excluded_at is null and exists(
 select 1 from public.kit_checklist_answers a where a.company_id=s.company_id and a.submission_id=s.id and a.quantity>0
);
comment on table public.shipment_kit_complements is 'Estado atual da pendência de uma remessa incompleta, mantido após a primeira entrega até a entrega integral do complemento.';
comment on table public.shipment_kit_complement_events is 'Histórico transacional de pendência, complemento em rota e complemento entregue.';
notify pgrst,'reload schema';
