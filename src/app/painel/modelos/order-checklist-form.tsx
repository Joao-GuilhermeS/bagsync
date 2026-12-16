"use client";
import {useActionState,useId,useState} from "react";
import {PendingButton} from "@/components/ui/pending-button";
import {useActionToast} from "@/components/ui/toast";
import {saveProductionOrderChecklistItem,type ChecklistActionState} from "./checklist-actions";
type Item={id:string;material_id:string;label:string;position:number;active:boolean;input_type:"checkbox"|"text"|null;default_quantity:string|null};
type Props={orderId:string;requestId:string;materials:{id:string;name:string}[];item?:Item};
export function OrderChecklistForm(props:Props){const [session,setSession]=useState({key:0,requestId:props.requestId});return <Session key={session.key} {...props} requestId={props.item?.id??session.requestId} onAnother={()=>setSession(value=>({key:value.key+1,requestId:crypto.randomUUID()}))}/>;}
function Session({orderId,requestId,materials,item,onAnother}:Props&{onAnother:()=>void}){
 const prefix=useId();const initial:ChecklistActionState={success:false,message:""};const [state,action,pending]=useActionState(saveProductionOrderChecklistItem,initial);useActionToast(state);
 const input="field-input min-h-11";
 return <form action={action} className="space-y-4">
  <input type="hidden" name="operation" value={item?"update":"insert"}/><input type="hidden" name="id" value={item?.id??requestId}/><input type="hidden" name="production_order_id" value={orderId}/>
  <fieldset disabled={pending||(!item&&state.success)} className="grid gap-4 sm:grid-cols-2">
   <div><label htmlFor={`${prefix}-material`} className="mb-1 block text-sm font-medium">Material / componente</label><select id={`${prefix}-material`} name="material_id" required defaultValue={item?.material_id??""} className={input}><option value="" disabled>Selecione</option>{materials.map(material=><option key={material.id} value={material.id}>{material.name}</option>)}</select><p className="mt-1 text-xs text-slate-500">O nome do item acompanha o cadastro do material.</p></div>
   <div><label htmlFor={`${prefix}-type`} className="mb-1 block text-sm font-medium">Tipo de resposta</label><select id={`${prefix}-type`} name="input_type" required defaultValue={item?.input_type??""} className={input}><option value="" disabled>Selecione</option><option value="checkbox">Caixa de conferência (OK)</option><option value="text">Texto livre</option></select></div>
   <div><label htmlFor={`${prefix}-position`} className="mb-1 block text-sm font-medium">Ordem no checklist</label><input id={`${prefix}-position`} name="position" type="number" min="0" step="1" required defaultValue={item?.position??0} className={input}/></div>
   <div><label htmlFor={`${prefix}-quantity`} className="mb-1 block text-sm font-medium">Quantidade por bolsa/unidade</label><input id={`${prefix}-quantity`} name="default_quantity" type="number" min="0" step="any" required inputMode="decimal" defaultValue={item?.default_quantity??"0"} className={input}/><p className="mt-1 text-xs text-slate-500">O romaneio calcula este valor multiplicado pelas bolsas do kit.</p></div>
   <label className="flex min-h-11 items-center gap-3 sm:col-span-2"><input name="active" type="checkbox" value="sim" defaultChecked={item?.active??true} className="size-5"/>Ativo nas próximas remessas</label>
  </fieldset>
  {state.message&&<p role={state.success?"status":"alert"} className={`rounded-lg p-3 text-sm ${state.success?"bg-mint text-forest":"bg-amber-50 text-amber-950"}`}>{state.message}</p>}
  {!item&&state.success?<button type="button" onClick={onAnother} className="btn-secondary">Adicionar outro item</button>:<PendingButton pending={pending} pendingLabel="Salvando…" className="btn-primary">{item?"Salvar item":"Adicionar item"}</PendingButton>}
 </form>;
}
