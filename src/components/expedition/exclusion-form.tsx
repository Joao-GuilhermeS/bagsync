"use client";
import {useActionState} from "react";
import {PendingButton} from "@/components/ui/pending-button";
import {excludeShipmentKit} from "@/app/painel/expedicao/exclude-action";
import type {ExclusionState} from "@/app/painel/expedicao/exclude-action";

export function ExclusionForm({kitId,requestKey}:{kitId:string;requestKey:string}){
 const [state,action,pending]=useActionState<ExclusionState,FormData>(excludeShipmentKit,{success:false,message:""});
 return <details className="relative text-left">
  <summary className="btn-secondary min-h-11 cursor-pointer px-3 py-2 text-xs text-red-800">Excluir</summary>
  <form action={action} className="absolute right-0 z-20 mt-2 w-72 space-y-3 rounded-xl border bg-white p-4 text-left shadow-lg">
   <input type="hidden" name="kit_id" value={kitId}/><input type="hidden" name="request_key" value={requestKey}/>
   <p className="text-sm font-medium">Retirar do planejamento?</p>
   <p className="text-xs leading-5 text-slate-600">A expedição some dos totais e listas operacionais. Os lançamentos do estoque e o histórico de auditoria permanecem.</p>
   <label className="flex items-start gap-2 text-xs leading-5"><input type="checkbox" name="confirm" value="sim" required className="mt-0.5 size-4 shrink-0"/>Confirmo a retirada desta expedição do planejamento.</label>
   <label className="block text-xs font-medium">Observação (opcional)<textarea name="note" maxLength={2000} rows={2} className="field-input mt-1 py-2 text-sm"/></label>
   {state.message&&<p role={state.success?"status":"alert"} className={`rounded-lg p-2 text-xs ${state.success?"bg-emerald-50 text-emerald-900":"bg-amber-50 text-amber-950"}`}>{state.message}</p>}
   <PendingButton pending={pending} pendingLabel="Excluindo…" className="min-h-11 w-full rounded-lg bg-red-800 px-3 text-xs font-semibold text-white">Confirmar exclusão</PendingButton>
  </form>
 </details>;
}
