import Link from "next/link";
import {Icon} from "../ui/icon";
import {Badge} from "../ui/badge";
import {WorkSteps} from "./work-steps";
import {Pagination} from "@/app/painel/operacoes/pagination";
import {driverPath} from "@/lib/shipments/driver-navigation";

export function DriverModelsView({models, count, page}: {models: {id: string; name: string}[]; count: number; page: number}) {
 return <section>
  <WorkSteps active={1}/>
  <div className="mb-4 flex items-center justify-between gap-3">
   <h2 className="font-semibold">Modelos com recolhimento em aberto</h2><Badge>{count} modelo(s)</Badge>
  </div>
  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{models.map(model =>
   <Link key={model.id} href={`${driverPath}/${model.id}`} className="surface group flex min-h-36 flex-col p-5 hover:border-olive/40">
    <div className="mb-4 flex items-center justify-between">
     <span className="grid size-11 place-items-center rounded-xl bg-mint text-olive"><Icon name="bag"/></span>
     <Icon name="arrow" className="size-5 text-text-secondary"/>
    </div>
    <h3 className="break-words text-lg font-semibold">{model.name}</h3>
   </Link>)}</div>
  {!models.length && <p className="surface p-6 text-sm text-text-secondary">
   {count ? "Nenhum modelo nesta página." : "Nenhum modelo com bolsas pendentes de recolhimento."}
  </p>}
  <Pagination page={page} count={count} query={{operacao: "recolhimentos"}}/>
 </section>;
}
