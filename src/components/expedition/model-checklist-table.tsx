import {ConsultationRows} from "../ui/consultation-rows";
import {DropdownMenu} from "../ui/dropdown-menu";
import {FormDrawer} from "../ui/drawer";
import {Badge} from "../ui/badge";
import {ChecklistForm, type ChecklistItem} from "@/app/painel/cadastros/bolsas/checklist-form";

export function ModelChecklistTable({items, materials, bagId, manager}: {
 items: ChecklistItem[]; materials: {id: string; name: string}[]; bagId: string; manager: boolean;
}) {
 return <ConsultationRows label="Itens do checklist do modelo" empty="Checklist sem itens. Adicione os materiais da saída."
  fields={[{label: "Item / Material e unidade", kind: "primary"}, {label: "Tipo de resposta"}, {label: "Qtd. padrão"},
   {label: "Ordem"}, {label: "Status"}, {label: "Ações", kind: "actions"}]}
  items={items.map(item => ({id: item.id, cells: [
   <><p className="font-semibold">{item.label}</p><p className="mt-1 text-xs text-text-secondary">
    {materials.find(material => material.id === item.material_id)?.name}
   </p></>,
   item.input_type === "checkbox" ? "✓ Caixa OK" : item.input_type === "text" ? "Texto livre + quantidade" : "Não configurado",
   item.default_quantity && item.default_quantity !== "0" ? item.default_quantity : "—",
   item.position,
   <Badge key="status" tone={item.active ? "success" : "neutral"}>{item.active ? "Ativo" : "Inativo"}</Badge>,
   manager && <DropdownMenu label={`Ações de ${item.label}`}>
    <FormDrawer title={`Editar ${item.label}`} trigger="Editar" variant="secondary">
     <ChecklistForm bagId={bagId} requestId={item.id} materials={materials} item={item}/>
    </FormDrawer>
   </DropdownMenu>,
  ]}))}/>
}
