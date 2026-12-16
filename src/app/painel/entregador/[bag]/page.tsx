import Link from "next/link";
import {Suspense} from "react";
import {notFound} from "next/navigation";
import {PageSkeleton} from "@/components/ui/skeleton";
import {WorkSteps} from "@/components/driver/work-steps";
import {Icon} from "@/components/ui/icon";
import {workspace} from "@/lib/operations/data";
import {isUuid, pageNumber} from "@/lib/catalogs/validation";
import {collectionsPath, driverPath} from "@/lib/shipments/driver-navigation";
import {Pagination} from "../../operacoes/pagination";

type Props = {params: Promise<{bag: string}>; searchParams: Promise<{pagina?: string}>};

async function Workshops({params, searchParams}: Props) {
 const {access, client} = await workspace();
 const {bag} = await params;
 if (!isUuid(bag)) notFound();
 const page = pageNumber((await searchParams).pagina);
 const [model, workshops] = await Promise.all([
  client.from("bags").select("name").eq("company_id", access.companyId).eq("id", bag).maybeSingle(),
  client.from("driver_collection_workshops").select("id,name", {count: "exact"})
   .eq("company_id", access.companyId).eq("bag_id", bag).order("name").order("id").range((page - 1) * 25, page * 25 - 1),
 ]);
 if (model.error || workshops.error) throw new Error("Não foi possível carregar as facções com pedidos em aberto.");
 if (!model.data) notFound();
 return <section>
  <WorkSteps active={2}/>
  <Link href={collectionsPath} className="inline-block py-3 text-olive underline">Voltar aos modelos</Link>
  <h1 className="break-words text-3xl font-semibold">{model.data.name}</h1>
  <h2 className="my-4 text-xl font-medium">Facções com recolhimento em aberto</h2>
  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{workshops.data.map(workshop =>
   <Link key={workshop.id} href={`${driverPath}/${bag}/${workshop.id}`} className="surface p-5 hover:border-olive/40">
    <span className="mb-4 grid size-11 place-items-center rounded-xl bg-mint text-olive"><Icon name="users"/></span>
    <h3 className="break-words text-lg font-semibold">{workshop.name}</h3>
    <p className="mt-3 text-sm text-olive">Ver recolhimentos →</p>
   </Link>
  )}</div>
  {!workshops.data.length && <p className="surface p-5 text-text-secondary">
   {workshops.count ? "Nenhuma facção nesta página." : "Nenhuma facção com bolsas a recolher neste modelo."}
  </p>}
  <Pagination page={page} count={workshops.count ?? 0}/>
 </section>;
}

export default function DriverWorkshopsPage(props: Props) {
 return <Suspense fallback={<PageSkeleton label="Carregando facções…" variant="cards"/>}><Workshops {...props}/></Suspense>;
}
