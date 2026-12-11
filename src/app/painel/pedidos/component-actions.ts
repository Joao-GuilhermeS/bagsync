"use server";
import {revalidatePath} from "next/cache";
import {requireAccess} from "@/lib/auth/context";
import {hasFeature} from "@/lib/auth/features";
import {createClient} from "@/lib/supabase/server";
import {parseComponents} from "@/lib/production/components-validation";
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
