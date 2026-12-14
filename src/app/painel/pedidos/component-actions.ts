"use server";
import {revalidatePath} from "next/cache";
import {requireAccess} from "@/lib/auth/context";
import {hasFeature} from "@/lib/auth/features";
import {createClient} from "@/lib/supabase/server";
import {parseComponents} from "@/lib/production/components-validation";
import {isUuid} from "@/lib/catalogs/validation";
import type {TransactionState} from "@/lib/operations/types";
export async function saveOrderComponents(_previous:TransactionState,form:FormData):Promise<TransactionState>{
 const fail=(message:string,uncertain=false):TransactionState=>({success:false,uncertain,message,warnings:[]});
 const access=await requireAccess();if(!access||!hasFeature(access,"pedidos")||access.role!=="gerente_logistico")return fail("Seu acesso não permite cadastrar componentes.");
 let input:ReturnType<typeof parseComponents>;
 try{input=parseComponents(form);}catch(error){return fail(error instanceof Error?error.message:"Dados inválidos.");}
 try{
  const client=await createClient();
  const bagIds=[...new Set(input.components.map(component=>component.bag_id))];
  const available=await client.from("bags").select("id").eq("company_id",access.companyId).in("id",bagIds);
  if(available.error)return fail("Não foi possível validar os modelos do pedido.");
  const availableIds=new Set(available.data.map(row=>row.id));
  if(bagIds.some(bagId=>!availableIds.has(bagId)))return fail("Selecione modelos cadastrados na sua empresa.");
  const args={p_request_key:input.requestKey,p_components:input.components};
  const {data,error}=input.groupId?await client.rpc("add_production_components",{...args,p_group_id:input.groupId}):await client.rpc("create_production_group",{...args,p_name:input.name});
  if(error){
   if(error.code==="PGRST202"||error.code==="42883")return fail("A atualização de componentes ainda precisa ser aplicada ao banco.");
   if(["22023","23505","23503","42501","22P02","23514","22003"].includes(error.code))return fail(error.code==="23505"?"Já existe um componente com esse nome neste pedido.":"Não foi possível salvar. Confira os componentes, modelos e permissões.");
   return fail("Resultado não confirmado. Repita a mesma tentativa sem alterar os dados.",true);
  }
  if(typeof data?.order_id!=="string")return fail("Resultado não confirmado. Repita a mesma tentativa.",true);
  revalidatePath("/painel","layout");
  return {success:true,uncertain:false,message:input.groupId?"Componentes acrescentados ao pedido.":"Pedido e componentes cadastrados.",id:data.order_id,warnings:[]};
 }catch{return fail("Resultado não confirmado. Repita a mesma tentativa antes de iniciar outra inclusão.",true);}
}

export async function archiveProductionComponent(form:FormData):Promise<TransactionState>{
 const fail=(message:string):TransactionState=>({success:false,uncertain:false,message,warnings:[]});
 const access=await requireAccess();if(!access||access.role!=="gerente_logistico"||!hasFeature(access,"pedidos"))return fail("Seu acesso não permite remover modelos do pedido.");
 const requestKey=form.get("request_key"),orderId=form.get("order_id");
 if(!isUuid(requestKey)||!isUuid(orderId))return fail("Componente ou chave de remoção inválidos.");
 try{
  const client=await createClient();const {data,error}=await client.rpc("archive_production_component",{p_request_key:requestKey,p_order_id:orderId});
  if(error){
   if(error.code==="PGRST202"||error.code==="42883")return fail("A atualização de gerenciamento de modelos ainda precisa ser aplicada ao banco.");
   if(error.code==="22023")return fail(error.message||"O componente não pode ser removido.");
   if(["42501","22P02"].includes(error.code))return fail("Seu acesso não permite remover este componente.");
   return fail("Não foi possível confirmar a remoção. Atualize o pedido antes de tentar novamente.");
  }
  if(data?.archived!==true)return fail("A remoção não foi confirmada.");
  revalidatePath("/painel","layout");
  return {success:true,uncertain:false,message:"Modelo removido da composição. O registro foi preservado para auditoria.",id:orderId,warnings:[]};
 }catch{return fail("Não foi possível confirmar a remoção. Atualize o pedido antes de tentar novamente.");}
}

export async function deleteProductionOrder(form:FormData):Promise<TransactionState>{
 const fail=(message:string):TransactionState=>({success:false,uncertain:false,message,warnings:[]});
 const access=await requireAccess();if(!access||access.role!=="gerente_logistico"||!hasFeature(access,"pedidos"))return fail("Seu acesso não permite excluir pedidos de produção.");
 const orderId=form.get("order_id"),confirmation=form.get("confirmation");
 if(!isUuid(orderId)||typeof confirmation!=="string"||!confirmation.trim())return fail("Informe o pedido e digite o nome completo para confirmar.");
 try{
  const client=await createClient();const {data,error}=await client.rpc("delete_production_order",{p_order_id:orderId,p_confirmation:confirmation});
  if(error){
   if(error.code==="PGRST202"||error.code==="42883")return fail("A migração de exclusão integral ainda precisa ser aplicada ao banco.");
   if(error.code==="22023")return fail(error.message||"O nome digitado não corresponde ao pedido.");
   if(["42501","22P02"].includes(error.code))return fail("Seu acesso não permite excluir este pedido.");
   return fail("Não foi possível confirmar a exclusão. Atualize a lista antes de tentar novamente.");
  }
  if(data?.deleted!==true)return fail("A exclusão não foi confirmada.");
  revalidatePath("/painel","layout");
  return {success:true,uncertain:false,message:`Pedido excluído com ${data.components??0} componente(s) e histórico vinculado.`,warnings:[]};
 }catch{return fail("Não foi possível confirmar a exclusão. Atualize a lista antes de tentar novamente.");}
}
