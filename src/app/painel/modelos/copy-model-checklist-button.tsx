"use client";
import {useActionState} from "react";
import {PendingButton} from "@/components/ui/pending-button";
import {useActionToast} from "@/components/ui/toast";
import {copyModelChecklistToProductionOrder,type ChecklistActionState} from "./checklist-actions";
export function CopyModelChecklistButton({orderId}:{orderId:string}){const initial:ChecklistActionState={success:false,message:""};const [state,action,pending]=useActionState(copyModelChecklistToProductionOrder,initial);useActionToast(state);return <form action={action}><input type="hidden" name="production_order_id" value={orderId}/><PendingButton pending={pending} pendingLabel="Copiando…" className="btn-secondary">Copiar checklist padrão do modelo</PendingButton>{state.message&&<p role={state.success?"status":"alert"} className="mt-2 text-sm">{state.message}</p>}</form>}
