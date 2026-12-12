import {notFound} from "next/navigation";
import Link from "next/link";
import {randomUUID} from "node:crypto";
import {workspace} from "@/lib/operations/data";
import {hasFeature} from "@/lib/auth/features";
import {PageHeader} from "@/components/ui/page-header";
import {Badge} from "@/components/ui/badge";
import {FormDrawer} from "@/components/ui/drawer";
import {OrderComponentsForm} from "@/app/painel/pedidos/order-components-form";
import {productionBagOptions} from "@/lib/operations/data";
import {componentsForOrders,checklistItemsForOrders,checklistIsConfigured} from "@/lib/production/order-checklists";
export default async function ModelOrderPage({params}:{params:Promise<{id:string}>}){
 const {access,client}=await workspace();const {id}=await params;
 const [overview,models]=await Promise.all([
  client.from("production_order_overview").select("id,name,created_at,grouped,component_count::text,components,expected_quantity::text").eq("company_id",access.companyId).eq("id",id).maybeSingle(),
  productionBagOptions(client,access.companyId)
 ]);
 if(overview.error)throw new Error("Não foi possível carregar o pedido.");if(!overview.data)notFound();
 const order=overview.data;const components=await componentsForOrders(client,access.companyId,order.grouped?[id]:[],order.grouped?[]:[id]);const items=await checklistItemsForOrders(client,access.companyId,components.map(row=>row.id));
 const canEdit=access.role==="gerente_logistico"&&hasFeature(access,"cadastros")&&hasFeature(access,"pedidos");
 return <section><div className="mb-4 flex flex-wrap gap-2"><Link href="/painel/modelos" className="btn-secondary">← Todos os pedidos</Link><Link href={`/painel/pedidos/${id}`} className="btn-secondary">Acompanhar produção</Link></div>
  <PageHeader eyebrow="Configuração de produção" title={order.name} description="Cada componente mantém seu próprio checklist. Alterações aqui não mudam o modelo padrão nem as remessas já criadas." actions={<>
   {canEdit&&<FormDrawer title="Acrescentar modelos ao pedido" trigger="+ Adicionar modelo" description="Cada novo componente recebe uma cópia editável do checklist padrão atual."><OrderComponentsForm requestKey={randomUUID()} models={models} groupId={id}/></FormDrawer>}
   <Link href="/painel/cadastros/bolsas" className="btn-secondary">Modelos padrão</Link>
  </>}/>
  <div className="grid gap-4">{components.map(component=>{
   const componentItems=items.filter(item=>item.production_order_id===component.id);const configured=checklistIsConfigured(componentItems);
   return <article key={component.id} className="surface flex flex-wrap items-center justify-between gap-4 p-5">
    <div className="min-w-0"><div className="mb-2 flex flex-wrap gap-2"><Badge tone={configured?"success":"pending"}>{configured?"Checklist configurado":"Pendente de configuração"}</Badge><Badge>{componentItems.filter(item=>item.active).length} item(ns) ativo(s)</Badge></div><h2 className="break-words text-lg font-semibold">{component.component_name??component.name}</h2><p className="mt-1 break-words text-sm text-slate-500">Modelo padrão: {component.model_name} · previsto: {component.expected_quantity}</p></div>
    <div className="flex flex-wrap gap-2">{canEdit&&<Link href={`/painel/modelos/componentes/${component.id}/checklist`} className="btn-primary">Configurar checklist</Link>}{!canEdit&&<Link href={`/painel/modelos/componentes/${component.id}/checklist`} className="btn-secondary">Ver checklist</Link>}</div>
   </article>;
  })}{!components.length&&<p className="surface p-6 text-sm text-slate-600">Este pedido ainda não tem modelos cadastrados.</p>}</div>
 </section>;
}
