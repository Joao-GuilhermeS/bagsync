import Link from "next/link";
import {InfoTooltip} from "../ui/info-tooltip";

type Props = {href: string; workshops: {id: string; name: string}[]; filters: Record<string, string>; count: number};

export function TrackingHeader({href, workshops, filters, count}: Props) {
 return <>
  <div className="flex items-center gap-2">
   <h2 className="text-lg font-semibold">Costureiros e facções</h2>
   <InfoTooltip text="Cada remessa conta uma vez, na primeira conferência válida. Complementos não duplicam a distribuição. Concluído indica que o saldo a recolher da facção está zerado."/>
  </div>
  <form key={`${filters.faccao ?? ""}:${filters.pendentes ?? ""}`} method="get" className="flex flex-wrap items-end gap-3 rounded-xl border bg-surface p-3">
   <div className="min-w-40 flex-1">
    <label htmlFor="tracking-workshop" className="mb-1 block text-xs font-medium text-text-secondary">Facção / costureiro</label>
    <select id="tracking-workshop" name="faccao" defaultValue={filters.faccao ?? ""} className="field-input min-h-11 w-full text-sm">
     <option value="">Todas as facções que receberam o componente</option>
     {workshops.map(workshop => <option key={workshop.id} value={workshop.id}>{workshop.name}</option>)}
    </select>
   </div>
   <label className="flex min-h-11 items-center gap-2 text-xs text-text-secondary">
    <input type="checkbox" name="pendentes" value="sim" defaultChecked={!!filters.pendentes} className="size-4 rounded"/>
    Somente com saldo a recolher
   </label>
   <button className="btn-primary px-4 py-2 text-xs">Filtrar</button>
   <Link href={href} className="inline-flex min-h-11 items-center px-2 text-xs text-olive">Limpar</Link>
  </form>
  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary">
   <p>{count} facção(ões) / costureiro(s)</p><span>Horário de Brasília</span>
  </div>
 </>;
}
