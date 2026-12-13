"use server";
import {revalidatePath} from "next/cache";
import {requireAccess} from "@/lib/auth/context";
import {hasFeature} from "@/lib/auth/features";
import {createClient} from "@/lib/supabase/server";
import {isUuid} from "@/lib/catalogs/validation";
import {positiveQuantity} from "@/lib/operations/validation";
export type ChecklistActionState={success:boolean;message:string};
const fail=(message:string):ChecklistActionState=>({success:false,message});
async function canConfigure(){const access=await requireAccess();return access?.role==="gerente_logistico"&&hasFeature(access,"cadastros")?access:null;}
function parseItem(form:FormData){
 const operation=form.get("operation"),id=form.get("id"),orderId=form.get("production_order_id"),materialId=form.get("material_id"),inputType=form.get("input_type"),position=form.get("position"),raw=form.get("default_quantity");
 if((operation!=="insert"&&operation!=="update")||!isUuid(id)||!isUuid(orderId)||!isUuid(materialId))throw new Error("Modelo, item ou material inválido.");
 if(inputType!=="checkbox"&&inputType!=="text")throw new Error("Escolha o tipo de resposta.");
 if(typeof position!=="string"||!/^\d+$/.test(position)||!Number.isSafeInteger(Number(position))||Number(position)>2147483647)throw new Error("Informe uma posição inteira válida.");
 if(typeof raw!=="string")throw new Error("Quantidade padrão inválida.");
 const defaultQuantity=/^(?:0+(?:[.,]0+)?)?$/.test(raw.trim())?"0":positiveQuantity(raw);
 return {operation,id,orderId,materialId,inputType,position:Number(position),defaultQuantity,active:form.get("active")==="sim"};
}
export async function saveProductionOrderChecklistItem(_previous:ChecklistActionState,form:FormData):Promise<ChecklistActionState>{
 const access=await canConfigure();if(!access)return fail("Seu acesso não permite configurar checklists.");
 let item:ReturnType<typeof parseItem>;try{item=parseItem(form);}catch(error){return fail(error instanceof Error?error.message:"Dados inválidos.");}
 try{
  const client=await createClient();
  const [order,material]=await Promise.all([
   client.from("production_orders").select("id,archived_at").eq("company_id",access.companyId).eq("id",item.orderId).maybeSingle(),
   client.from("materials").select("name").eq("company_id",access.companyId).eq("id",item.materialId).maybeSingle()
  ]);
  if(order.error||!order.data)return fail("Componente do pedido não encontrado.");if(order.data.archived_at)return fail("Este modelo foi removido da composição e não aceita novas alterações.");
  if(material.error||!material.data)return fail("Material não encontrado ou sem permissão.");
  const values={material_id:item.materialId,label:material.data.name,input_type:item.inputType,position:item.position,default_quantity:item.defaultQuantity,active:item.active,updated_at:new Date().toISOString()};
  const result=item.operation==="insert"
   ?await client.from("production_order_checklist_items").insert({...values,id:item.id,company_id:access.companyId,production_order_id:item.orderId}).select("id")
   :await client.from("production_order_checklist_items").update(values).eq("company_id",access.companyId).eq("production_order_id",item.orderId).eq("id",item.id).select("id");
  if(result.error)return fail(result.error.code==="23505"?"Este item já foi copiado para o checklist.":"Não foi possível salvar o item do checklist.");
  if(!result.data?.length)return fail("Item não encontrado ou sem permissão.");
  revalidatePath("/painel/modelos");revalidatePath(`/painel/modelos/componentes/${item.orderId}/checklist`);revalidatePath("/painel/expedicao/nova");
  return {success:true,message:item.operation==="insert"?"Item adicionado ao checklist do pedido.":"Item do checklist atualizado."};
 }catch{return fail("Não foi possível salvar. Confira o checklist antes de repetir a tentativa.");}
}
export async function archiveProductionOrderChecklistItem(_previous:ChecklistActionState,form:FormData):Promise<ChecklistActionState>{
 const access=await canConfigure();if(!access)return fail("Seu acesso não permite configurar checklists.");
 const orderId=form.get("production_order_id"),itemId=form.get("id");if(!isUuid(orderId)||!isUuid(itemId))return fail("Componente ou item inválido.");
 const client=await createClient();const order=await client.from("production_orders").select("archived_at").eq("company_id",access.companyId).eq("id",orderId).maybeSingle();if(order.error||!order.data)return fail("Componente do pedido não encontrado.");if(order.data.archived_at)return fail("Este modelo foi removido da composição e não aceita novas alterações.");
 const result=await client.from("production_order_checklist_items").update({active:false,updated_at:new Date().toISOString()}).eq("company_id",access.companyId).eq("production_order_id",orderId).eq("id",itemId).select("id");
 if(result.error||!result.data?.length)return fail("Não foi possível remover o item do checklist.");
 revalidatePath("/painel/modelos");revalidatePath(`/painel/modelos/componentes/${orderId}/checklist`);revalidatePath("/painel/expedicao/nova");
 return {success:true,message:"Item removido das novas remessas. Histórico preservado."};
}
export async function copyModelChecklistToProductionOrder(_previous:ChecklistActionState,form:FormData):Promise<ChecklistActionState>{
 const access=await canConfigure();if(!access)return fail("Seu acesso não permite configurar checklists.");
 const orderId=form.get("production_order_id");if(!isUuid(orderId))return fail("Componente do pedido inválido.");
 try{
  const client=await createClient();const [order,existing]=await Promise.all([
   client.from("production_orders").select("bag_id,archived_at").eq("company_id",access.companyId).eq("id",orderId).maybeSingle(),
   client.from("production_order_checklist_items").select("id").eq("company_id",access.companyId).eq("production_order_id",orderId).limit(1)
  ]);
  if(order.error||!order.data)return fail("Componente do pedido não encontrado.");if(order.data.archived_at)return fail("Este modelo foi removido da composição e não aceita novas alterações.");if(existing.error)return fail("Não foi possível conferir o checklist atual.");if(existing.data.length)return fail("O checklist já tem itens. Edite ou desative os itens existentes.");
  const templates=await client.from("bag_checklist_items").select("id,material_id,label,position,active,input_type,default_quantity::text").eq("company_id",access.companyId).eq("bag_id",order.data.bag_id).order("position").order("id");
  if(templates.error)return fail("Não foi possível carregar o checklist padrão do modelo.");if(!templates.data.length)return fail("O modelo padrão ainda não tem itens para copiar.");
  const rows=templates.data.map(item=>({company_id:access.companyId,production_order_id:orderId,source_template_item_id:item.id,material_id:item.material_id,label:item.label,position:item.position,active:item.active,input_type:item.input_type,default_quantity:item.default_quantity}));
  const inserted=await client.from("production_order_checklist_items").insert(rows);
  if(inserted.error)return fail("Não foi possível copiar o checklist padrão.");
  revalidatePath("/painel/modelos");revalidatePath(`/painel/modelos/componentes/${orderId}/checklist`);revalidatePath("/painel/expedicao/nova");
  return {success:true,message:"Checklist padrão copiado. Agora esta cópia pode ser editada sem alterar outros pedidos."};
 }catch{return fail("Não foi possível copiar o checklist padrão.");}
}
