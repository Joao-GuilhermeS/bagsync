"use client";

import Link from "next/link";
import {useId, useState} from "react";
import type {ExpeditionCardData} from "@/lib/shipments/expedition-list";
import {matchingNames} from "@/lib/catalogs/search";
import {formatQuantity} from "@/lib/operations/validation";
import {chartPercent} from "@/lib/production/dashboard-metrics";
import {incompleteKit, matchesExpeditionFilter, type ExpeditionFilter} from "@/lib/shipments/expedition-filters";
import {ExclusionForm} from "./exclusion-form";
import {Badge} from "../ui/badge";
import {ConsultationRows} from "../ui/consultation-rows";
import {DropdownMenu, menuItemClass} from "../ui/dropdown-menu";
import type {ConsultationField} from "../ui/consultation-table";

const filters = [["todos","Todas"],["pendentes","Pendentes"],["transito","Em Trânsito"],["incompletos","Kits Incompletos"],["entregues","Entregues"]] as const;
const fields: ConsultationField[] = [
 {label: "Modelo e facção", kind: "primary"}, {label: "Status"}, {label: "Quantidade e data"},
 {label: "Conferência", kind: "wide"}, {label: "Ações", kind: "actions"},
];

function expeditionItem(card: ExpeditionCardData, manager: boolean) {
 const complete = String(BigInt(card.itemCount) - BigInt(card.pendingItems));
 const percent = chartPercent(complete, card.itemCount);
 const incomplete = incompleteKit(card);
 const followup = card.complementStatus === "em_rota" ? "Complemento na rota" :
  card.complementStatus === "concluido" ? "Complemento entregue" : incomplete ? "Kit Incompleto" : "Kit Completo";
 const path = `/painel/expedicao/${card.id}`;
 const preparingComplement = Boolean(card.complementStatus || incomplete);
 return {id: card.id, cells: [
  <><p className="font-semibold">{card.model}</p><p className="mt-1 text-text-secondary">{card.workshop}</p>
   <p className="mt-1 text-xs text-text-secondary">{card.order}</p></>,
  <div key="status" className="flex flex-col items-start gap-1">
   <Badge tone={card.status === "entregues" ? "success" : card.status === "transito" ? "progress" : "neutral"}>
    {card.status === "entregues" ? "Entregue" : card.status === "transito" ? "Em Trânsito" : "Pendente"}
   </Badge>
   <Badge tone={card.complementStatus === "concluido" ? "success" : incomplete ? "pending" : "success"}>{followup}</Badge>
  </div>,
  <><strong className="tabular-nums">{formatQuantity(card.bags)} bolsas</strong>
   <time dateTime={card.date} className="mt-1 block text-xs text-text-secondary">
    {new Date(card.date).toLocaleDateString("pt-BR", {timeZone: "America/Sao_Paulo"})}
   </time></>,
  <><p className="mb-2 text-xs text-text-secondary">{complete}/{card.itemCount} itens · {percent}%</p>
   <div role="progressbar" aria-label={`Materiais atendidos: ${card.model}, ${card.workshop}`} aria-valuenow={percent}
    aria-valuemin={0} aria-valuemax={100} className="h-1.5 rounded-full bg-surface-hover">
    <div className="h-full rounded-full bg-primary" style={{width: `${percent}%`}}/>
   </div>
   {card.complementStatus === "em_rota" && <p className="mt-1 text-xs text-text-secondary">Aguardando confirmação de entrega</p>}
   {incomplete && card.pendingItems === "0" && card.complementStatus === null &&
    <p className="mt-1 text-xs text-amber-800">Revisão manual pendente</p>}
  </>,
  <DropdownMenu key="actions" label={`Ações da remessa de ${card.model} · ${card.workshop}`}>
   {manager && card.complementStatus !== "concluido" && card.complementStatus !== "em_rota" &&
    <Link href={`${path}/preencher${preparingComplement ? "?complemento=1" : ""}`} className={menuItemClass}>
     {preparingComplement ? "Preparar complemento" : "Checklist"}
    </Link>}
   {card.pdfSubmission ? <Link target="_blank" rel="noreferrer" href={`${path}/preenchimentos/${card.pdfSubmission}/pdf`}
    className={menuItemClass}>Romaneio</Link> : <p className="px-3 py-2 text-xs text-text-secondary">Romaneio disponível após a emissão</p>}
   <Link href={path} className={menuItemClass}>Histórico da remessa</Link>
   {manager && <ExclusionForm kitId={card.id} requestKey={card.requestKey}/>}
  </DropdownMenu>,
 ]};
}

export function ExpeditionList({cards, manager, order, workshop, initialFilter = "todos"}: {
 cards: ExpeditionCardData[]; manager: boolean; order?: string; workshop?: string; initialFilter?: ExpeditionFilter;
}) {
 const id = useId();
 const [search, setSearch] = useState("");
 const [status, setStatus] = useState<ExpeditionFilter>(initialFilter);
 const [requested, setPage] = useState(1);
 const scoped = cards.filter(card => (!order || card.orderId === order) && (!workshop || card.workshopId === workshop));
 const searched = matchingNames(scoped.map(card => ({...card, name: `${card.model} ${card.workshop} ${card.order}`})), search);
 const filtered = searched.filter(card => matchesExpeditionFilter(card, status));
 const pages = Math.max(1, Math.ceil(filtered.length / 12));
 const page = Math.min(requested, pages);
 const visible = filtered.slice((page - 1) * 12, page * 12);

 return <div className="min-w-0 space-y-3">
  <section aria-label="Filtrar expedições" className="surface space-y-3 p-3">
   <label htmlFor={id} className="sr-only">Buscar modelo ou facção</label>
   <input id={id} type="search" value={search} onChange={event => {setSearch(event.target.value);setPage(1);}}
    placeholder="Buscar por modelo ou facção..." className="field-input min-h-11 w-full text-sm"/>
   <div className="flex flex-wrap gap-2" role="group" aria-label="Status das remessas">
    {filters.map(([value,label]) => <button key={value} type="button" aria-pressed={status === value}
     onClick={() => {setStatus(value);setPage(1);}}
     className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs font-medium ${status === value ? "bg-primary text-primary-foreground" : "bg-surface-hover text-text-secondary hover:bg-mint"}`}>
     {label}<span className="opacity-70">({searched.filter(card => matchesExpeditionFilter(card, value)).length})</span>
    </button>)}
   </div>
  </section>
  <p className="text-xs text-text-secondary" role="status">{filtered.length} remessa(s) · Pendências incompletas permanecem aqui até a entrega do complemento.</p>
  <ConsultationRows label="Remessas da expedição" fields={fields} items={visible.map(card => expeditionItem(card, manager))}
   empty={cards.length ? "Nenhuma remessa encontrada. Revise os filtros." : "Nenhuma remessa preparada."}/>
  <footer className="surface flex flex-wrap items-center justify-between gap-3 p-3">
   <span className="text-xs text-text-secondary">Exibindo {filtered.length ? (page-1)*12+1 : 0}–{Math.min(page*12, filtered.length)} de {filtered.length}</span>
   <nav aria-label="Paginação das remessas" className="flex items-center gap-3">
    <button type="button" disabled={page===1} onClick={()=>setPage(page-1)} className="btn-secondary px-3 text-xs">Anterior</button>
    <span className="text-xs">{page}/{pages}</span>
    <button type="button" disabled={page===pages} onClick={()=>setPage(page+1)} className="btn-secondary px-3 text-xs">Próxima</button>
   </nav>
  </footer>
 </div>;
}
