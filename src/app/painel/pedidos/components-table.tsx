"use client";

import Link from "next/link";
import {createColumnHelper, tableFeatures, useTable} from "@tanstack/react-table";
import {Badge} from "@/components/ui/badge";
import {DropdownMenu, menuItemClass} from "@/components/ui/dropdown-menu";
import {TableBody, TableHead, TableHeader, TableRow} from "@/components/ui/table";
import {ConsultationCell, ConsultationTable, type ConsultationField} from "@/components/ui/consultation-table";
import {formatQuantity} from "@/lib/operations/validation";
import type {ComponentProgress} from "@/lib/production/components-validation";
import {componentPath} from "@/lib/production/order-links";
import {ArchiveComponentControl} from "./archive-component-control";

type Row = ComponentProgress & {orderId: string; archiveKey?: string};
const features = tableFeatures({});
const column = createColumnHelper<typeof features, Row>();
const fields: Record<string, ConsultationField> = {
 component: {label: "Componente", kind: "primary"},
 expected_quantity: {label: "Previsto"}, distributed_quantity: {label: "Distribuído"},
 received_quantity: {label: "Recolhido"}, remaining_quantity: {label: "A Recolher"},
 status: {label: "Situação"}, actions: {label: "Ações", kind: "actions"},
};
const detail = (row: Row) => componentPath(row.orderId, row.id);
const columns = column.columns([
 column.display({id: "component", header: "Componente", cell: ({row: {original}}) =>
  <div><Link href={detail(original)} className="font-semibold text-olive underline underline-offset-4">
   {original.component_name ?? original.model_name}
  </Link><p className="mt-1 text-xs text-text-secondary">Modelo: {original.model_name}</p></div>}),
 column.accessor("expected_quantity", {header: "Previsto", cell: ({getValue}) => formatQuantity(getValue())}),
 column.accessor("distributed_quantity", {header: "Distribuído", cell: ({getValue}) => formatQuantity(getValue())}),
 column.accessor("received_quantity", {header: "Recolhido", cell: ({getValue}) => formatQuantity(getValue())}),
 column.accessor("remaining_quantity", {header: "A Recolher", cell: ({getValue}) => formatQuantity(getValue())}),
 column.display({id: "status", header: "Situação", cell: ({row: {original}}) => {
  const complete = BigInt(original.remaining_quantity) <= BigInt(0);
  return <Badge tone={original.excess_receipt ? "pending" : complete ? "success" : "progress"}>
   {original.excess_receipt ? "Acima do previsto" : complete ? "Completo" : "Pendente"}
  </Badge>;
 }}),
 column.display({id: "actions", header: "Ações", cell: ({row: {original}}) =>
  <DropdownMenu label={`Ações de ${original.component_name ?? original.model_name}`}>
   <Link className={menuItemClass} href={detail(original)}>Acompanhar componente</Link>
   <Link className={menuItemClass} href={`${detail(original)}?movimentos=sim#movimentos`}>Registrar/consultar recolhimentos</Link>
   <Link className={menuItemClass} href={`/painel/modelos/componentes/${original.id}/checklist`}>Checklist</Link>
   {original.archiveKey && <div className="border-t p-1">
    <ArchiveComponentControl orderId={original.id} requestKey={original.archiveKey}/>
   </div>}
  </DropdownMenu>}),
]);

export function ComponentsTable({rows, title}: {rows: Row[]; title: string}) {
 const table = useTable({features, data: rows, columns, getRowId: row => row.id});
 return <section aria-label={title}>
  <h2 className="mb-2 break-words text-base font-semibold">{title}</h2>
   <ConsultationTable label={title}>
    <TableHeader>{table.getHeaderGroups().map(group =>
     <TableRow key={group.id}>{group.headers.map(header =>
      <TableHead key={header.id} data-consultation-kind={fields[header.column.id].kind}><table.FlexRender header={header}/></TableHead>
     )}</TableRow>
    )}</TableHeader>
    <TableBody>{table.getRowModel().rows.map(row =>
     <TableRow key={row.id}>{row.getAllCells().map(cell =>
      <ConsultationCell key={cell.id} field={fields[cell.column.id]} className="tabular-nums"><table.FlexRender cell={cell}/></ConsultationCell>
     )}</TableRow>
    )}{!rows.length && <TableRow><ConsultationCell colSpan={7} className="py-8 text-center text-text-secondary">
     O pedido ainda não tem componentes ativos.
    </ConsultationCell></TableRow>}</TableBody>
   </ConsultationTable>
 </section>;
}
