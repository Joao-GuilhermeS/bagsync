import type {ComponentProps, ReactNode} from "react";
import {Table, TableCell} from "./table";

export type ConsultationField = {label: string; kind?: "primary" | "wide" | "actions"};

export function ConsultationTable({label, children}: {label: string; children: ReactNode}) {
 return <div className="consultation-container min-w-0">
  <Table className="consultation-table" role="table" aria-label={label}>{children}</Table>
 </div>;
}

export function ConsultationCell({field, children, className = "", ...props}: ComponentProps<"td"> & {field?: ConsultationField}) {
 return <TableCell role="cell" data-consultation-kind={field?.kind} className={className} {...props}>
  {field && (!field.kind || field.kind === "wide") &&
   <span className="consultation-label" aria-hidden="true">{field.label}</span>}
  {children}
 </TableCell>;
}
