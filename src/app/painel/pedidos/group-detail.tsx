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
import {ArchiveComponentControl} from "./archive-component-control";
export async function GroupDetail({client,company,group,models,canEdit}:{client:SupabaseClient;company:string;group:OrderOverview;models:Option[];canEdit:boolean}){
 const components:ComponentProgress[]=[];
 for(let offset=0;;offset+=500){
  const result=await client.from("production_component_progress").select("id,group_id,component_name,bag_id,model_name,expected_quantity::text,distributed_quantity::text,received_quantity::text,remaining_quantity::text,excess_receipt,archived_at").eq("company_id",company).eq("group_id",group.id).order("created_at").order("id").range(offset,offset+499);
  if(result.error)throw new Error("Não foi possível consultar os componentes.");components.push(...result.data as unknown as ComponentProgress[]);if(result.data.length<500)break;
 }
 return <GroupDetailView group={group} models={models} canEdit={canEdit} components={components}/>;
}
export function GroupDetailView({group,models,canEdit,components}:{group:OrderOverview;models:Option[];canEdit:boolean;components:ComponentProgress[]}){
 return <section>
  <Link href="/painel/pedidos" className="mb-4 inline-flex min-h-11 items-center text-sm font-medium text-slate-600">← Voltar aos pedidos</Link>
  <PageHeader eyebrow="Acompanhar pedido" title={group.name} description="Quantidades e andamento de cada modelo deste pedido." actions={<div className="flex flex-wrap gap-2"><Link href={`/painel/modelos/${group.id}`} className="btn-primary">Gerenciar modelos e checklists</Link>{canEdit&&<FormDrawer title="Adicionar modelos ao pedido" trigger="+ Adicionar modelo" description="Cada modelo terá quantidade e checklist próprios. Os registros existentes serão preservados."><OrderComponentsForm requestKey={randomUUID()} models={models} groupId={group.id}/></FormDrawer>}</div>}/>
  <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Componentes",group.component_count],["Peças previstas",group.expected_quantity],["Recolhidas",group.received_quantity],["A recolher do previsto",group.remaining_quantity]].map(([label,value])=><div key={label} className="surface p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 break-all text-2xl font-semibold tabular-nums">{formatQuantity(value)}</p></div>)}</div>
  <div className="surface overflow-x-auto"><table className="w-full min-w-[820px] text-left text-sm"><caption className="sr-only">Modelos ativos do pedido {group.name}</caption><thead className="border-b bg-slate-50 text-xs text-slate-500"><tr>{["Componente / modelo","Previsto","Distribuído","Recolhido","A recolher do previsto","Situação","Ações"].map(label=><th key={label} scope="col" className="px-4 py-3 font-medium">{label}</th>)}</tr></thead><tbody className="divide-y">
   {components.filter(item=>!item.archived_at).map(item=>{const remaining=BigInt(item.remaining_quantity);const status=item.excess_receipt?"Acima do previsto":remaining>BigInt(0)?`Pendente · faltam ${formatQuantity(item.remaining_quantity)} bolsas`:"Completo";return <tr key={item.id} className="align-top hover:bg-slate-50/70"><th scope="row" className="px-4 py-4 font-medium"><p>{item.component_name}</p><p className="mt-1 text-xs font-normal text-slate-500">Modelo: {item.model_name}</p></th>{[item.expected_quantity,item.distributed_quantity,item.received_quantity,item.remaining_quantity].map((value,index)=><td key={index} className="px-4 py-4 tabular-nums">{formatQuantity(value)}</td>)}<td className="px-4 py-4"><Badge tone={item.excess_receipt?"pending":remaining===BigInt(0)?"success":"progress"}>{status}</Badge></td><td className="px-4 py-3"><div className="flex flex-col items-start gap-2"><Link className="btn-secondary whitespace-nowrap" href={`/painel/modelos/componentes/${item.id}/checklist`}>Checklist</Link><Link className="btn-secondary whitespace-nowrap" href={`/painel/producao/${item.bag_id}?pedido=${item.id}`}>Acompanhar produção</Link><Link className="min-h-11 py-2 text-xs font-medium text-primary underline" href={`/painel/pedidos/${item.id}`}>Registrar/consultar recolhimentos</Link>{canEdit&&<ArchiveComponentControl orderId={item.id} requestKey={randomUUID()}/>}</div></td></tr>})}
   {!components.some(item=>!item.archived_at)&&<tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-500">O pedido ainda não tem modelos ativos. Adicione um modelo para continuar.</td></tr>}
  </tbody></table></div>
  {components.some(item=>item.archived_at)&&<section className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4"><h2 className="font-semibold">Modelos removidos da composição</h2><ul className="mt-3 space-y-2 text-sm text-slate-600">{components.filter(item=>item.archived_at).map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-2"><span>{item.component_name} · {item.model_name}</span><Badge>Removido em {new Date(item.archived_at!).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"})}</Badge></li>)}</ul></section>}
  <p className="mt-3 text-xs leading-5 text-slate-500">Uma conferência emitida conta como distribuição, mesmo sem movimentação física de estoque. Para concluir uma linha pendente, registre a quantidade real de bolsas recolhidas no histórico do componente; sem esse registro, a pendência permanece. Excedentes não compensam faltas de outros componentes.</p>
 </section>;
}
