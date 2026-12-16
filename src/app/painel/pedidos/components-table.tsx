"use client";

import Link from "next/link";
import {createColumnHelper, tableFeatures, useTable} from "@tanstack/react-table";
import {Badge} from "@/components/ui/badge";
import {DropdownMenu} from "@/components/ui/dropdown-menu";
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from "@/components/ui/table";
import {formatQuantity} from "@/lib/operations/validation";
import type {ComponentProgress} from "@/lib/production/components-validation";
import {componentPath} from "@/lib/production/order-links";
import {ArchiveComponentControl} from "./archive-component-control";

type Row = ComponentProgress & {orderId: string; archiveKey?: string};
const features = tableFeatures({});
const column = createColumnHelper<typeof features, Row>();
const itemClass = "block rounded-lg px-3 py-3 text-sm hover:bg-surface-hover";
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
   <Link className={itemClass} href={detail(original)}>Acompanhar componente</Link>
   <Link className={itemClass} href={`${detail(original)}?movimentos=sim#movimentos`}>Registrar/consultar recolhimentos</Link>
   <Link className={itemClass} href={`/painel/modelos/componentes/${original.id}/checklist`}>Checklist</Link>
   {original.archiveKey && <div className="border-t p-1">
    <ArchiveComponentControl orderId={original.id} requestKey={original.archiveKey}/>
   </div>}
  </DropdownMenu>}),
]);

export function ComponentsTable({rows, title}: {rows: Row[]; title: string}) {
 const table = useTable({features, data: rows, columns, getRowId: row => row.id});
 return <section aria-label={title}>
  <h2 className="mb-2 break-words text-base font-semibold">{title}</h2>
  <div className="surface overflow-x-auto" role="region" aria-label={`Tabela: ${title}`} tabIndex={0}>
   <Table className="min-w-[720px] tabular-nums">
    <TableHeader>{table.getHeaderGroups().map(group =>
     <TableRow key={group.id}>{group.headers.map(header =>
      <TableHead key={header.id}><table.FlexRender header={header}/></TableHead>
     )}</TableRow>
    )}</TableHeader>
    <TableBody>{table.getRowModel().rows.map(row =>
     <TableRow key={row.id}>{row.getAllCells().map(cell =>
      <TableCell key={cell.id}><table.FlexRender cell={cell}/></TableCell>
     )}</TableRow>
    )}{!rows.length && <TableRow><TableCell colSpan={7} className="py-8 text-center text-text-secondary">
     O pedido ainda não tem componentes ativos.
    </TableCell></TableRow>}</TableBody>
   </Table>
  </div>
 </section>;
}
