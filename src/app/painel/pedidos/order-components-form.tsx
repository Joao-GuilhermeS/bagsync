"use client";
import {useActionState,useEffect,useId,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {PendingButton} from "@/components/ui/pending-button";
import {useActionToast} from "@/components/ui/toast";
import type {Option,TransactionState} from "@/lib/operations/types";
import {saveOrderComponents} from "./component-actions";
export function OrderComponentsForm({requestKey,models,groupId}:{requestKey:string;models:Option[];groupId?:string}){
 const router=useRouter();
 const prefix=useId(),next=useRef(1),snapshot=useRef<FormData|null>(null);
 const [rows,setRows]=useState([0]);
 const initial:TransactionState={success:false,uncertain:false,message:"",warnings:[]};
 const [state,action,pending]=useActionState(async(previous:TransactionState,form:FormData)=>{
  const payload=previous.uncertain&&snapshot.current?snapshot.current:form;snapshot.current=payload;
  return saveOrderComponents(previous,payload);
 },initial);
 useActionToast(state);
 useEffect(()=>{if(state.success&&state.id)router.push(`/painel/modelos/${state.id}`);},[router,state.id,state.success]);
 if(state.success)return <div className="space-y-3"><p role="status" className="rounded-xl bg-emerald-50 p-4 text-emerald-900">{state.message}</p><Link href={`/painel/pedidos/${state.id}`} className="btn-secondary">Acompanhar pedido</Link></div>;
 return <form action={action} className="space-y-5">
  <input type="hidden" name="request_key" value={requestKey}/>{groupId&&<input type="hidden" name="group_id" value={groupId}/>}
  <fieldset disabled={pending||state.uncertain} className="min-w-0 space-y-5">
   {!groupId&&<div><label htmlFor={`${prefix}-name`} className="mb-2 block text-sm font-medium">Nome do pedido / prefeitura</label><input id={`${prefix}-name`} name="name" required maxLength={120} className="field-input" placeholder="Ex.: Itaitinga"/></div>}
   <div><h3 className="font-semibold">{groupId?"Novos modelos":"Modelos do pedido"}</h3><p className="mt-1 text-sm leading-6 text-slate-500">Adicione uma linha para cada produto destinado ao município. Cada linha define o nome do componente, o modelo/ficha técnica e a quantidade prevista; o checklist é independente. <Link href="/painel/cadastros/bolsas" className="font-medium text-primary underline">Consultar modelos padrão</Link></p></div>
   <div className="divide-y rounded-xl border border-slate-200 bg-white">{rows.map((row,index)=><div key={row} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem]">
    <div><label htmlFor={`${prefix}-label-${row}`} className="mb-1 block text-xs font-medium">Nome deste produto {index+1}</label><input id={`${prefix}-label-${row}`} name="component_name" required maxLength={120} className="field-input" placeholder="Ex.: Mochila fundamental ou estojo"/></div>
    <div><label htmlFor={`${prefix}-model-${row}`} className="mb-1 block text-xs font-medium">Modelo / ficha técnica</label><select id={`${prefix}-model-${row}`} name="component_bag_id" required defaultValue="" className="field-input"><option value="" disabled>Selecione</option>{models.map(model=><option key={model.id} value={model.id}>{model.name}</option>)}</select></div>
    <div><label htmlFor={`${prefix}-quantity-${row}`} className="mb-1 block text-xs font-medium">Qtd. prevista</label><input id={`${prefix}-quantity-${row}`} name="component_quantity" required inputMode="numeric" pattern="[0-9]+" className="field-input"/></div>
    {rows.length>1&&<button type="button" className="min-h-11 justify-self-start text-sm text-red-800 sm:col-span-3" onClick={()=>setRows(rows.filter(item=>item!==row))}>Remover componente {index+1}</button>}
   </div>)}</div>
   <button type="button" className="btn-secondary" disabled={rows.length>=50} onClick={()=>setRows([...rows,next.current++])}>+ Adicionar componente</button>
  </fieldset>
  {!models.length&&<p className="text-sm text-amber-900">Cadastre os modelos dos produtos antes de salvar o pedido.</p>}
  {state.message&&<p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{state.message}</p>}
  {state.uncertain&&<p className="text-sm text-slate-500">A tentativa original foi preservada. Se recarregar, consulte o pedido antes de enviar novamente.</p>}
  <PendingButton pending={pending} pendingLabel="Salvando…" disabled={pending||!models.length} className="btn-primary">{state.uncertain?"Repetir mesma tentativa":groupId?"Acrescentar componentes":"Criar pedido"}</PendingButton>
 </form>;
}
