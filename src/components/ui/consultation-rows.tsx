"use client";

import type {ReactNode} from "react";
import {createColumnHelper, tableFeatures, useTable} from "@tanstack/react-table";
import {ConsultationCell, ConsultationTable, type ConsultationField} from "./consultation-table";
import {TableBody, TableHead, TableHeader, TableRow} from "./table";

type Item = {id: string; cells: ReactNode[]};
const features = tableFeatures({});
const column = createColumnHelper<typeof features, Item>();

export function ConsultationRows({label, fields, items, empty}: {
 label: string; fields: ConsultationField[]; items: Item[]; empty: string;
}) {
 const columns = column.columns(fields.map((field, index) => column.display({
  id: String(index), header: field.label, cell: ({row}) => row.original.cells[index],
 })));
 const table = useTable({features, data: items, columns, getRowId: item => item.id});

 return <ConsultationTable label={label}>
  <TableHeader>{table.getHeaderGroups().map(group => <TableRow key={group.id}>
   {group.headers.map(header => <TableHead key={header.id} data-consultation-kind={fields[Number(header.column.id)].kind}>
    <table.FlexRender header={header}/>
   </TableHead>)}
  </TableRow>)}</TableHeader>
  <TableBody>{table.getRowModel().rows.map(row => <TableRow key={row.id}>
   {row.getAllCells().map(cell => <ConsultationCell key={cell.id} field={fields[Number(cell.column.id)]}>
    <table.FlexRender cell={cell}/>
   </ConsultationCell>)}
  </TableRow>)}{!items.length && <TableRow><ConsultationCell colSpan={fields.length} className="py-8 text-center text-text-secondary">
   {empty}
  </ConsultationCell></TableRow>}</TableBody>
 </ConsultationTable>;
}
