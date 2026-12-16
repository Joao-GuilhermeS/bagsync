import {DropdownMenu,menuItemClass} from "@/components/ui/dropdown-menu";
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
import {ArchiveComponentControl} from "@/app/painel/pedidos/archive-component-control";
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
  <PageHeader eyebrow="Configuração de produção" title={order.name} description="Cada modelo tem seu checklist editável. Mudanças valem para novas remessas; romaneios já emitidos conservam o snapshot original." actions={<>
   {canEdit&&<FormDrawer title="Adicionar modelos ao pedido" trigger="+ Adicionar modelo" description="Cada novo modelo recebe uma cópia editável do checklist padrão atual."><OrderComponentsForm requestKey={randomUUID()} models={models} groupId={id}/></FormDrawer>}
   <Link href="/painel/cadastros/bolsas" className="btn-secondary">Modelos padrão</Link>
  </>}/>
  <div className="grid gap-4">{components.filter(component=>!component.archived_at).map(component=>{
   const componentItems=items.filter(item=>item.production_order_id===component.id);const configured=checklistIsConfigured(componentItems);
   return <article key={component.id} className="surface flex flex-wrap items-center justify-between gap-4 p-5">
    <div className="min-w-0"><div className="mb-2 flex flex-wrap gap-2"><Badge tone={configured?"success":"pending"}>{configured?"Checklist configurado":"Pendente de configuração"}</Badge><Badge>{componentItems.filter(item=>item.active).length} item(ns) ativo(s)</Badge></div><h2 className="break-words text-lg font-semibold">{component.component_name??component.name}</h2><p className="mt-1 break-words text-sm text-slate-500">Modelo padrão: {component.model_name} · previsto: {component.expected_quantity}</p></div>
    <DropdownMenu label={`Ações de ${component.component_name??component.name}`}>
     <Link href={`/painel/modelos/componentes/${component.id}/checklist`} className={menuItemClass}>{canEdit?"Editar checklist":"Ver checklist"}</Link>
     {canEdit&&component.group_id&&<ArchiveComponentControl orderId={component.id} requestKey={randomUUID()}/>}
    </DropdownMenu>
   </article>;
  })}{!components.some(component=>!component.archived_at)&&<p className="surface p-6 text-sm text-slate-600">Este pedido ainda não tem modelos ativos. Adicione um modelo para começar.</p>}</div>
  {components.some(component=>component.archived_at)&&<section className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-5"><h2 className="font-semibold">Modelos removidos da composição</h2><ul className="mt-3 divide-y">{components.filter(component=>component.archived_at).map(component=><li key={component.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><span>{component.component_name??component.name} · {component.model_name}</span><Badge>Removido em {new Date(component.archived_at!).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"})}</Badge></li>)}</ul></section>}
 </section>;
}
