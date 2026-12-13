import Link from "next/link";
import {connection} from "next/server";
import {Suspense} from "react";
import {workspace} from "@/lib/operations/data";
import {PageHeader} from "@/components/ui/page-header";
import {PageSkeleton} from "@/components/ui/skeleton";
import {Badge} from "@/components/ui/badge";
import {Pagination} from "../operacoes/pagination";
import {pageNumber} from "@/lib/catalogs/validation";
import {componentsForOrders,checklistItemsForOrders,checklistIsConfigured} from "@/lib/production/order-checklists";
type Props={searchParams:Promise<{pagina?:string}>};
async function Orders({searchParams}:Props){
 await connection();
 const {access,client}=await workspace();const page=pageNumber((await searchParams).pagina);
 const result=await client.from("production_order_overview").select("id,name,created_at,grouped,component_count::text,components,expected_quantity::text",{count:"exact"}).eq("company_id",access.companyId).order("created_at",{ascending:false}).order("id").range((page-1)*25,page*25-1);
 if(result.error){console.error("[painel/modelos] Falha ao consultar production_order_overview",{code:result.error.code,message:result.error.message,details:result.error.details,hint:result.error.hint});throw new Error("Não foi possível carregar os pedidos para configurar os modelos.");}
 const orders=result.data??[];const groupedIds=orders.filter(row=>row.grouped).map(row=>row.id);const legacyIds=orders.filter(row=>!row.grouped).map(row=>row.id);
 const components=await componentsForOrders(client,access.companyId,groupedIds,legacyIds);const items=await checklistItemsForOrders(client,access.companyId,components.map(row=>row.id));
 const editable=access.role==="gerente_logistico";
 return <section><PageHeader eyebrow="Produção" title="Modelos e checklists" description="Configure uma cópia independente do checklist para cada componente de cada pedido." actions={<Link href="/painel/cadastros/bolsas" className="btn-secondary">Catálogo de modelos padrão</Link>}/>
  <div className="mb-4 flex flex-wrap items-center gap-2"><Badge>{result.count??0} pedido(s)</Badge>{!editable&&<span className="text-sm text-slate-500">Consulta disponível para seu perfil.</span>}</div>
  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{orders.map(order=>{
   const orderComponents=components.filter(component=>(component.group_id??component.id)===order.id&&!component.archived_at);const configured=orderComponents.filter(component=>checklistIsConfigured(items.filter(item=>item.production_order_id===component.id))).length;
   return <Link key={order.id} href={`/painel/modelos/${order.id}`} className="surface p-5 transition hover:border-olive/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive">
    <div className="mb-3 flex flex-wrap gap-2"><Badge tone={orderComponents.length>0&&configured===orderComponents.length?"success":"pending"}>{orderComponents.length>0&&configured===orderComponents.length?"Checklists configurados":"Pendente de configuração"}</Badge><Badge>{order.component_count} modelo(s)</Badge></div>
    <h2 className="break-words text-lg font-semibold">{order.name}</h2><p className="mt-2 break-words text-sm text-slate-500">{order.components||"Sem componentes"}</p><p className="mt-4 text-sm text-slate-600">{configured} de {orderComponents.length} componentes configurados</p><p className="mt-3 text-sm font-medium text-forest">Abrir pedido e configurar →</p>
   </Link>;
  })}{!orders.length&&<div className="surface p-8 text-sm text-slate-600 md:col-span-2 xl:col-span-3">Nenhum pedido cadastrado. <Link href="/painel/pedidos" className="text-olive underline">Criar pedido de produção</Link>.</div>}</div>
  <Pagination page={page} count={result.count??0}/>
 </section>;
}
export default function ModelsPage(props:Props){return <Suspense fallback={<PageSkeleton label="Carregando pedidos e checklists…" variant="cards"/>}><Orders {...props}/></Suspense>;}
