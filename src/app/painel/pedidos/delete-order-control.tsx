"use client";
import {useActionState,useEffect} from "react";
import {useRouter} from "next/navigation";
import {FormDrawer} from "@/components/ui/drawer";
import {PendingButton} from "@/components/ui/pending-button";
import {deleteProductionOrder} from "./component-actions";
import type {TransactionState} from "@/lib/operations/types";

const initial:TransactionState={success:false,uncertain:false,message:"",warnings:[]};
export function DeleteOrderControl({orderId,orderName,componentCount}:{orderId:string;orderName:string;componentCount:string}){
 const router=useRouter();
 const [state,action,pending]=useActionState(async(_previous:TransactionState,form:FormData)=>deleteProductionOrder(form),initial);
 useEffect(()=>{if(state.success){router.push("/painel/pedidos");router.refresh();}},[router,state.success]);
 return <FormDrawer title={`Excluir pedido ${orderName}`} trigger="Excluir pedido" variant="danger" description="Esta exclusão é definitiva e apaga todo o histórico operacional do pedido.">
  <form action={action} className="space-y-4">
   <input type="hidden" name="order_id" value={orderId}/>
   <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-950">
    <p className="font-semibold">Serão excluídos {componentCount} componente(s) e os dados vinculados:</p>
    <p className="mt-2">checklists, remessas e romaneios, entregas, recolhimentos, anotações, operações e movimentos de estoque. Os saldos serão recalculados sem esses movimentos. A exclusão não pode ser desfeita.</p>
   </div>
   <div>
    <label htmlFor={`delete-order-${orderId}`} className="mb-2 block text-sm font-medium">Digite <strong>{orderName}</strong> para confirmar</label>
    <input id={`delete-order-${orderId}`} name="confirmation" required autoComplete="off" disabled={pending||state.success} className="field-input"/>
   </div>
   <PendingButton pending={pending} pendingLabel="Excluindo…" disabled={state.success} className="min-h-11 rounded-lg bg-red-800 px-5 font-medium text-white disabled:opacity-60">Excluir pedido e histórico</PendingButton>
   {state.message&&<p role={state.success?"status":"alert"} className={`rounded-lg p-3 text-sm ${state.success?"bg-emerald-50 text-emerald-900":"bg-amber-50 text-amber-950"}`}>{state.message}</p>}
  </form>
 </FormDrawer>;
}
