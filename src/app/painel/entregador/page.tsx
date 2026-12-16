import Link from "next/link";
import {Suspense} from "react";
import {notFound} from "next/navigation";
import {hasFeature} from "@/lib/auth/features";
import {PageSkeleton} from "@/components/ui/skeleton";
import {PageHeader} from "@/components/ui/page-header";
import {DriverModelsView} from "@/components/driver/models";
import {workspace} from "@/lib/operations/data";
import {pageNumber} from "@/lib/catalogs/validation";
import {collectionsPath, deliveryTabs, dispatchQuery, dispatchSearch, driverPath, type DriverSearch} from "@/lib/shipments/driver-navigation";
import {DispatchList} from "./dispatch-list";

type Props = {searchParams: Promise<DriverSearch>};

async function DriverContent({searchParams}: Props) {
 const {access, client} = await workspace();
 const search = await searchParams;
 const collections = search.operacao === "recolhimentos";
 const filters = dispatchSearch(search);
 if (!filters || (search.operacao !== undefined && !collections)) notFound();
 const page = pageNumber(typeof search.pagina === "string" ? search.pagina : undefined);
 const company = access.companyId;
 const models = collections ? await client.from("driver_collection_models").select("id,name", {count: "exact"})
  .eq("company_id", company).order("name").order("id").range((page - 1) * 25, page * 25 - 1) : null;
 if (models?.error) throw new Error("Não foi possível carregar os modelos com recolhimentos pendentes.");

 return <section>
  <PageHeader title="Entregas e recolhimentos" description="Confirme os romaneios da rota e registre as bolsas recolhidas nas facções."/>
  <nav aria-label="Operações do motorista" className="mb-6 flex flex-wrap gap-2">
   {deliveryTabs.map(({status, label}) => {
    const active = !collections && status === filters.status;
    const query = new URLSearchParams(dispatchQuery(status, filters.order, filters.workshop));
    return <Link key={status} href={`${driverPath}?${query}`} aria-current={active ? "page" : undefined}
     className={active ? "btn-primary" : "btn-secondary"}>{label}</Link>;
   })}
   <Link href={collectionsPath} aria-current={collections ? "page" : undefined}
    className={collections ? "btn-primary" : "btn-secondary"}>Recolhimentos</Link>
  </nav>
  {models ? <DriverModelsView models={models.data} count={models.count ?? 0} page={page}/> :
   <DispatchList client={client} company={company} canConfirm={hasFeature(access, "motorista")} page={page} {...filters}/>}
 </section>;
}

export default function DriverPage(props: Props) {
 return <Suspense fallback={<PageSkeleton label="Carregando entregas e recolhimentos…" variant="cards"/>}><DriverContent {...props}/></Suspense>;
}
