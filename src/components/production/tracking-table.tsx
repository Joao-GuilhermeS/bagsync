"use client";

import Link from "next/link";
import {useMemo} from "react";
import {createColumnHelper, tableFeatures, useTable} from "@tanstack/react-table";
import {TableHeader, TableHead, TableRow, TableBody} from "../ui/table";
import {ConsultationCell, ConsultationTable, type ConsultationField} from "../ui/consultation-table";
import {DropdownMenu, menuItemClass} from "../ui/dropdown-menu";
import {Badge} from "../ui/badge";
import {ProductionDetails} from "./production-details";
import {formatQuantity} from "@/lib/operations/validation";
import type {ProductionRow} from "@/lib/production/tracking-types";

export type TrackingTableRow = ProductionRow & {phone: string | null};
const features = tableFeatures({});
const helper = createColumnHelper<typeof features, TrackingTableRow>();
const fields: Record<string, ConsultationField> = {
 workshop_name: {label: "Facção / Costureiro", kind: "primary"},
 distributed_quantity: {label: "Distribuídas"},
 received_quantity: {label: "Recolhidas"},
 remaining_quantity: {label: "A recolher"},
 dates: {label: "Datas", kind: "wide"},
 actions: {label: "Ações", kind: "actions"},
};
const formatter = new Intl.DateTimeFormat("pt-BR", {dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo"});
const amountClass = "text-base font-semibold tabular-nums [overflow-wrap:anywhere]";

function EventDate({label, value}: {label: string; value: string | null}) {
 return <div className="flex flex-wrap gap-x-1.5">
  <dt className="text-text-secondary">{label}</dt>
  <dd><time dateTime={value ?? undefined}>{value ? formatter.format(new Date(value)) : "—"}</time></dd>
 </div>;
}

export function TrackingTable({historyPath, bag, rows, canNote}: {historyPath: string; bag: string; rows: TrackingTableRow[]; canNote: boolean}) {
 const columns = useMemo(() => helper.columns([
  helper.accessor("workshop_name", {cell: ({row: {original}}) => <>
   <p className="font-semibold">{original.workshop_name}</p>
   <p className="mt-1 text-xs text-text-secondary">{original.phone || "Contato não informado"}</p>
  </>}),
  helper.accessor("distributed_quantity", {cell: ({row: {original}, getValue}) => <>
   <strong className={amountClass}>{formatQuantity(getValue())}</strong>
   {original.unstarted_kit_count !== "0" && <p className="mt-1 text-xs text-text-secondary"
    title="Remessas sem saída válida não entram na quantidade distribuída.">{original.unstarted_kit_count} sem saída válida</p>}
  </>}),
  helper.accessor("received_quantity", {cell: ({row: {original}, getValue}) => <>
   <strong className={amountClass}>{formatQuantity(getValue())}</strong>
   {original.has_excess && <p className="mt-1 text-xs text-amber-900">{formatQuantity(original.excess_quantity)} acima do distribuído</p>}
  </>}),
  helper.accessor("remaining_quantity", {cell: ({row: {original}, getValue}) => <>
   <strong className={amountClass}>{formatQuantity(getValue())}</strong>
   <div className="mt-1" title={original.has_pending ? undefined : "Saldo pendente zerado. O pedido pode continuar aberto."}>
    <Badge tone={original.has_pending ? "pending" : "success"}>{original.has_pending ? "Pendente" : "Concluído"}</Badge>
   </div>
  </>}),
  helper.display({id: "dates", cell: ({row: {original}}) => <dl className="space-y-1 text-xs">
   <EventDate label="1ª distribuição" value={original.first_distribution_at}/>
   {original.last_distribution_at !== original.first_distribution_at &&
    <EventDate label="Última distribuição" value={original.last_distribution_at}/>}
   <EventDate label="Último recolhimento" value={original.last_receipt_at}/>
  </dl>}),
  helper.display({id: "actions", cell: ({row: {original}}) => <DropdownMenu label={`Ações de ${original.workshop_name}`}>
   <ProductionDetails historyPath={historyPath} canNote={canNote} bag={bag} row={original}/>
   <Link href={`/painel/entregador/${bag}/${original.workshop_id}?pedido=${original.order_id}`} className={menuItemClass}
    aria-label={`Ver movimentações: ${original.workshop_name} — ${original.order_name}`}>Ver movimentações</Link>
  </DropdownMenu>}),
 ]), [historyPath, bag, canNote]);
 const table = useTable({features, data: rows, columns, getRowId: row => `${row.order_id}:${row.workshop_id}`});

 return <ConsultationTable label="Distribuições, recolhimentos e saldos por facção">
  <TableHeader>{table.getHeaderGroups().map(group => <TableRow key={group.id}>
   {group.headers.map(({id, column}) => <TableHead key={id} data-consultation-kind={fields[column.id].kind}>{fields[column.id].label}</TableHead>)}
  </TableRow>)}</TableHeader>
  <TableBody>{table.getRowModel().rows.map(row => <TableRow key={row.id}>
   {row.getAllCells().map(cell => <ConsultationCell key={cell.id} field={fields[cell.column.id]}><table.FlexRender cell={cell}/></ConsultationCell>)}
  </TableRow>)}{!rows.length && <TableRow><ConsultationCell colSpan={6} className="py-8 text-center text-text-secondary">
   Nenhuma facção com distribuição válida para estes filtros.
  </ConsultationCell></TableRow>}</TableBody>
 </ConsultationTable>;
}
