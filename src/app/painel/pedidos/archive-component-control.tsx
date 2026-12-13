"use client";
import {useActionState,useEffect} from "react";
import {useRouter} from "next/navigation";
import {archiveProductionComponent} from "./component-actions";
import {PendingButton} from "@/components/ui/pending-button";
import {useActionToast} from "@/components/ui/toast";
import type {TransactionState} from "@/lib/operations/types";

const initial:TransactionState={success:false,uncertain:false,message:"",warnings:[]};
export function ArchiveComponentControl({orderId,requestKey}:{orderId:string;requestKey:string}){
 const router=useRouter();const [state,action,pending]=useActionState(async(_previous:TransactionState,form:FormData)=>archiveProductionComponent(form),initial);
 useActionToast(state);
 useEffect(()=>{if(state.success)router.refresh();},[router,state.success]);
 return <div className="space-y-2">
  <form action={action}>
   <input type="hidden" name="order_id" value={orderId}/><input type="hidden" name="request_key" value={requestKey}/>
   <PendingButton pending={pending} pendingLabel="Removendo…" disabled={pending||state.success} className="btn-secondary border-red-200 text-red-800">Remover do pedido</PendingButton>
  </form>
  {state.message&&<p role={state.success?"status":"alert"} className={`max-w-xs rounded-lg p-2 text-xs ${state.success?"bg-emerald-50 text-emerald-900":"bg-amber-50 text-amber-950"}`}>{state.message}</p>}
 </div>;
}
