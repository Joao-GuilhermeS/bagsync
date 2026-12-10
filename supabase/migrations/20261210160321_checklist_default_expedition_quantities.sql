-- Quantidade normalmente enviada para cada material do checklist do modelo.
-- Zero representa ausência de padrão e não altera snapshots existentes.
alter table public.bag_checklist_items
 add column default_quantity numeric not null default 0
 check(default_quantity>=0 and default_quantity<'Infinity'::numeric);

comment on column public.bag_checklist_items.default_quantity is
 'Sugestão opcional de quantidade para novas expedições. Zero significa sem padrão. Não multiplica pela quantidade de bolsas nem reescreve remessas existentes.';

notify pgrst,'reload schema';
