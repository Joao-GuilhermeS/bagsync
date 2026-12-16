import Link from "next/link";
import {randomUUID} from "node:crypto";
import type {SupabaseClient} from "@supabase/supabase-js";
import {PageHeader} from "@/components/ui/page-header";
import {FormDrawer} from "@/components/ui/drawer";
import {Badge} from "@/components/ui/badge";
import {formatQuantity} from "@/lib/operations/validation";
import type {Option} from "@/lib/operations/types";
import type {ComponentProgress,OrderOverview} from "@/lib/production/components-validation";
import {OrderComponentsForm} from "./order-components-form";
import {ComponentsTable} from "./components-table";
import {componentFields} from "@/lib/production/order-data";
export async function GroupDetail({client,company,group,models,canEdit}:{client:SupabaseClient;company:string;group:OrderOverview;models:Option[];canEdit:boolean}){
 const components:ComponentProgress[]=[];
 for(let offset=0;;offset+=500){
  const query=client.from("production_component_progress").select(componentFields).eq("company_id",company);
  const result=await (group.grouped?query.eq("group_id",group.id):query.eq("id",group.id).is("group_id",null)).order("created_at").order("id").range(offset,offset+499);
  if(result.error)throw new Error("Não foi possível consultar os componentes.");components.push(...result.data as unknown as ComponentProgress[]);if(result.data.length<500)break;
 }
 return <GroupDetailView group={group} models={models} canEdit={canEdit} components={components}/>;
}
export function GroupDetailView({group,models,canEdit,components}:{group:OrderOverview;models:Option[];canEdit:boolean;components:ComponentProgress[]}){
 return <section>
  <Link href="/painel/pedidos" className="mb-4 inline-flex min-h-11 items-center text-sm font-medium text-slate-600">← Voltar aos pedidos</Link>
  <PageHeader eyebrow="Acompanhar pedido" title={group.name} description="Quantidades e andamento de cada modelo deste pedido." actions={<div className="flex flex-wrap gap-2"><Link href={`/painel/modelos/${group.id}`} className="btn-primary">Gerenciar modelos e checklists</Link>{canEdit&&<FormDrawer title="Adicionar modelos ao pedido" trigger="+ Adicionar modelo" description="Cada modelo terá quantidade e checklist próprios. Os registros existentes serão preservados."><OrderComponentsForm requestKey={randomUUID()} models={models} groupId={group.id}/></FormDrawer>}</div>}/>
  <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Componentes",group.component_count],["Peças previstas",group.expected_quantity],["Recolhidas",group.received_quantity],["A recolher do previsto",group.remaining_quantity]].map(([label,value])=><div key={label} className="surface p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 break-all text-2xl font-semibold tabular-nums">{formatQuantity(value)}</p></div>)}</div>
  <ComponentsTable title={`Componentes · ${group.name}`} rows={components.filter(item=>!item.archived_at).map(item=>({...item,orderId:group.id,archiveKey:canEdit&&group.grouped?randomUUID():undefined}))}/>
  {components.some(item=>item.archived_at)&&<section className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4"><h2 className="font-semibold">Modelos removidos da composição</h2><ul className="mt-3 space-y-2 text-sm text-slate-600">{components.filter(item=>item.archived_at).map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-2"><span>{item.component_name} · {item.model_name}</span><Badge>Removido em {new Date(item.archived_at!).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"})}</Badge></li>)}</ul></section>}
  <p className="mt-3 text-xs leading-5 text-slate-500">Uma conferência emitida conta como distribuição, mesmo sem movimentação física de estoque. Para concluir uma linha pendente, registre a quantidade real de bolsas recolhidas no histórico do componente; sem esse registro, a pendência permanece. Excedentes não compensam faltas de outros componentes.</p>
 </section>;
}
