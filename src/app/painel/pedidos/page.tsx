import {hasFeature} from "@/lib/auth/features";
import {PageSkeleton} from "@/components/ui/skeleton";
import {FormDrawer} from "@/components/ui/drawer";
import {PageHeader} from "@/components/ui/page-header";
import {Badge} from "@/components/ui/badge";
import {Suspense} from "react";
import {randomUUID} from "node:crypto";
import Link from "next/link";
import {workspace,productionBagOptions} from "@/lib/operations/data";
import {formatQuantity} from "@/lib/operations/validation";
import {pageNumber} from "@/lib/catalogs/validation";
import type {OrderOverview} from "@/lib/production/components-validation";
import {OrderComponentsForm} from "./order-components-form";
import {DeleteOrderControl} from "./delete-order-control";
import {Pagination} from "../operacoes/pagination";
async function Orders({searchParams}:{searchParams:Promise<{pagina?:string}>}) {
 const {access,client}=await workspace();const page=pageNumber((await searchParams).pagina);
 const [models,result]=await Promise.all([productionBagOptions(client,access.companyId),client.from("production_order_overview").select("id,name,created_at,grouped,component_count::text,components,expected_quantity::text,received_quantity::text,remaining_quantity::text,excess_receipt",{count:"exact"}).eq("company_id",access.companyId).order("created_at",{ascending:false}).order("id").range((page-1)*25,page*25-1)]);
 if(result.error){if(result.error.code==="42P01"||result.error.code==="PGRST205")return <section><PageHeader title="Pedidos de produção" description="Organização da produção por componentes."/><p className="surface p-5">A atualização de componentes precisa ser aplicada ao banco antes de abrir os pedidos.</p></section>;throw new Error("Falha ao carregar pedidos.");}
 const orders=result.data as unknown as OrderOverview[];
 return <section><PageHeader eyebrow="Fábrica" title="Pedidos de produção" description="Um pedido reúne bolsas, estojos e outros componentes, cada um com seu acompanhamento." actions={hasFeature(access,"pedidos")&&<FormDrawer title="Novo pedido de produção" trigger="Novo pedido" description="Informe o pedido e inclua os componentes com suas quantidades."><OrderComponentsForm requestKey={randomUUID()} models={models}/></FormDrawer>}/>
  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
   {!orders.length&&<p className="surface p-8 text-sm text-slate-500 md:col-span-2 xl:col-span-3">Nenhum pedido nesta página. Cadastre os modelos dos produtos para começar.</p>}
   {orders.map(order=><article key={order.id} className="surface relative p-5 hover:border-olive/40">
    <Link href={`/painel/pedidos/${order.id}`} className="block rounded-lg after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-olive">
     <div className="mb-4 flex flex-wrap gap-2"><Badge tone={order.excess_receipt?"pending":order.remaining_quantity==="0"?"success":"progress"}>{order.excess_receipt?"Com excedente":order.remaining_quantity==="0"?"Quantidade atendida":"Produção pendente"}</Badge><Badge>{order.component_count} componente(s)</Badge></div>
     <h2 className="break-words text-lg font-semibold">{order.name}</h2><p className="mt-2 break-words text-sm text-slate-500">{order.components}</p>
     <div className="mt-5 grid grid-cols-2 gap-4 border-t pt-4">{[["Peças previstas",order.expected_quantity],["Recolhidas",order.received_quantity]].map(([label,quantity])=><div key={label}><p className="text-xs text-slate-500">{label}</p><p className="mt-1 break-all text-lg font-semibold tabular-nums">{formatQuantity(quantity)}</p></div>)}</div>
     <p className="mt-4 text-sm font-medium text-forest">Acompanhar pedido →</p>
    </Link>
    {access.role==="gerente_logistico"&&hasFeature(access,"pedidos")&&<div className="relative z-10 mt-4 border-t pt-4"><DeleteOrderControl orderId={order.id} orderName={order.name} componentCount={order.component_count}/></div>}
   </article>)}
  </div><Pagination page={page} count={result.count??0}/>
 </section>;
}
export default function OrdersPage(props:{searchParams:Promise<{pagina?:string}>}){return <Suspense fallback={<PageSkeleton label="Carregando pedidos…" variant="cards"/>}><Orders {...props}/></Suspense>;}
