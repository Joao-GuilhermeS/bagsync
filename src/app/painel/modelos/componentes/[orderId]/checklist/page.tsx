import {notFound} from "next/navigation";
import Link from "next/link";
import {randomUUID} from "node:crypto";
import {workspace} from "@/lib/operations/data";
import {hasFeature} from "@/lib/auth/features";
import {checklistMaterials} from "@/lib/checklists/data";
import {checklistIsConfigured} from "@/lib/production/order-checklists";
import {PageHeader} from "@/components/ui/page-header";
import {Badge} from "@/components/ui/badge";
import {FormDrawer} from "@/components/ui/drawer";
import {OrderChecklistForm} from "@/app/painel/modelos/order-checklist-form";
import {ProductionOrderChecklistTable} from "@/app/painel/modelos/production-order-checklist-table";
import {CopyModelChecklistButton} from "@/app/painel/modelos/copy-model-checklist-button";
export default async function OrderChecklistPage({params}:{params:Promise<{orderId:string}>}){
 const {access,client}=await workspace();const {orderId}=await params;
 const [component,items,materials]=await Promise.all([
  client.from("production_component_progress").select("id,group_id,component_name,name,model_name,bag_id,expected_quantity::text,archived_at").eq("company_id",access.companyId).eq("id",orderId).maybeSingle(),
  client.from("production_order_checklist_items").select("id,production_order_id,source_template_item_id,material_id,label,position,active,input_type,default_quantity::text").eq("company_id",access.companyId).eq("production_order_id",orderId).order("position").order("id"),
  checklistMaterials(client,access.companyId)
 ]);
 if(component.error||items.error)throw new Error("Não foi possível carregar o checklist do pedido.");if(!component.data)notFound();
 const order=component.data;const rows=items.data??[];const configured=checklistIsConfigured(rows);const editable=access.role==="gerente_logistico"&&hasFeature(access,"cadastros")&&!order.archived_at;
 const parent=order.group_id??order.id;
 return <section><div className="mb-4"><Link href={`/painel/modelos/${parent}`} className="btn-secondary">← Voltar ao pedido</Link></div>
  <PageHeader eyebrow="Checklist por pedido" title={order.component_name??order.name} description={`Modelo padrão: ${order.model_name}. Esta configuração pertence somente a este componente e não altera o checklist global ou outros pedidos.`} actions={editable?<><FormDrawer title="Adicionar item ao checklist" trigger="+ Adicionar item" description="Defina material, tipo de resposta e posição. As remessas existentes ficam intactas."><OrderChecklistForm orderId={orderId} requestId={randomUUID()} materials={materials}/></FormDrawer><Link href="/painel/cadastros/bolsas" className="btn-secondary">Modelos padrão</Link></>:undefined}/>
  {order.archived_at&&<p role="status" className="mb-4 rounded-xl bg-slate-100 p-4 text-sm text-slate-700">Este modelo foi removido da composição. O checklist está disponível somente para consulta.</p>}
  <div className="mb-4 flex flex-wrap items-center gap-2"><Badge tone={configured?"success":"pending"}>{configured?"Checklist configurado":"Pendente de configuração"}</Badge><Badge>{rows.filter(item=>item.active).length} item(ns) ativo(s)</Badge><span className="text-sm text-slate-500">Previsto no pedido: {order.expected_quantity}</span></div>
  {!rows.length&&editable&&<div className="mb-4 rounded-xl border bg-mint p-4"><p className="mb-3 text-sm text-forest">Este componente ainda não tem uma cópia de checklist. Você pode copiar o padrão atual ou montar uma lista própria.</p><CopyModelChecklistButton orderId={orderId}/></div>}
  <ProductionOrderChecklistTable items={rows} materials={materials} orderId={orderId} editable={editable}/>
 </section>;
}
