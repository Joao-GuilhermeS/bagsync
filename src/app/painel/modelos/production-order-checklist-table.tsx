"use client";

import {useActionState} from "react";
import {ConsultationRows} from "@/components/ui/consultation-rows";
import {DropdownMenu} from "@/components/ui/dropdown-menu";
import {FormDrawer} from "@/components/ui/drawer";
import {Badge} from "@/components/ui/badge";
import {PendingButton} from "@/components/ui/pending-button";
import {useActionToast} from "@/components/ui/toast";
import {OrderChecklistForm} from "./order-checklist-form";
import {archiveProductionOrderChecklistItem, type ChecklistActionState} from "./checklist-actions";
import type {ProductionOrderChecklistItem} from "@/lib/production/order-checklists";

type Props = {items: ProductionOrderChecklistItem[]; materials: {id: string; name: string}[]; orderId: string; editable: boolean};
export function ProductionOrderChecklistTable({items, materials, orderId, editable}: Props) {
 return <ConsultationRows label="Checklist do componente" empty="Nenhum item no checklist deste componente."
  fields={[{label: "Item", kind: "primary"}, {label: "Resposta"}, {label: "Qtd./bolsa"}, {label: "Ordem"},
   {label: "Status"}, {label: "Ações", kind: "actions"}]}
  items={items.map(item => ({id: item.id, cells: [
   <><p className="font-semibold">{item.label}</p><p className="mt-1 text-xs text-text-secondary">
    {materials.find(material => material.id === item.material_id)?.name ?? "Material indisponível"}
   </p></>,
   item.input_type === "checkbox" ? "Caixa OK" : item.input_type === "text" ? "Texto livre" : "Pendente",
   item.default_quantity && item.default_quantity !== "0" ? item.default_quantity : "—",
   item.position,
   <Badge key="status" tone={item.active ? "success" : "neutral"}>{item.active ? "Ativo" : "Inativo"}</Badge>,
   editable && <DropdownMenu label={`Ações de ${item.label}`}>
    <FormDrawer title={`Editar ${item.label}`} trigger="Editar" variant="secondary">
     <OrderChecklistForm orderId={orderId} requestId={item.id} materials={materials} item={item}/>
    </FormDrawer>
    {item.active && <FormDrawer title={`Remover ${item.label}`} trigger="Remover" variant="danger"
     description="O item deixa de aparecer nas próximas remessas. Remessas e checklists já registrados são preservados.">
     <ArchiveItem orderId={orderId} itemId={item.id}/>
    </FormDrawer>}
   </DropdownMenu>,
  ]}))}/>
}

function ArchiveItem({orderId, itemId}: {orderId: string; itemId: string}) {
 const initial: ChecklistActionState = {success: false, message: ""};
 const [state, action, pending] = useActionState(archiveProductionOrderChecklistItem, initial);
 useActionToast(state);
 return <form action={action} className="space-y-3">
  <input type="hidden" name="production_order_id" value={orderId}/><input type="hidden" name="id" value={itemId}/>
  {state.message && <p role={state.success ? "status" : "alert"} className="text-sm">{state.message}</p>}
  <PendingButton pending={pending} pendingLabel="Removendo…" className="btn-secondary text-red-800">Desativar item</PendingButton>
 </form>;
}
