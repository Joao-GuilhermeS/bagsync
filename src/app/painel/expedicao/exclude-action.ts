"use server";
import {hasFeature} from "@/lib/auth/features";
import {requireAccess} from "@/lib/auth/context";
import {createClient} from "@/lib/supabase/server";
import {isUuid} from "@/lib/catalogs/validation";
import {revalidatePath} from "next/cache";

export type ExclusionState={success:boolean;message:string};
export async function excludeShipmentKit(_previous:ExclusionState,form:FormData):Promise<ExclusionState>{
 const fail=(message:string):ExclusionState=>({success:false,message});
 const access=await requireAccess();
 if(!access||!hasFeature(access,"expedicao"))return fail("Seu perfil não pode excluir expedições.");
 const kitId=form.get("kit_id"),requestKey=form.get("request_key"),rawNote=form.get("note");
 if(typeof kitId!=="string"||!isUuid(kitId)||typeof requestKey!=="string"||!isUuid(requestKey)||form.get("confirm")!=="sim")return fail("Confirme a expedição antes de continuar.");
 if(rawNote!==null&&typeof rawNote!=="string")return fail("Observação inválida.");
 const note=(rawNote??"").trim();if(note.length>2000)return fail("A observação deve ter até 2.000 caracteres.");
 const client=await createClient();
 const {error}=await client.rpc("exclude_shipment_kit",{p_request_key:requestKey,p_kit_id:kitId,p_note:note});
 if(error){
  if(error.code==="22023"||error.code==="42501")return fail(error.message);
  return fail("Não foi possível confirmar a exclusão. Atualize a lista antes de tentar novamente.");
 }
 for(const path of ["/painel","/painel/expedicao","/painel/pedidos","/painel/producao","/painel/entregador","/painel/prazos"])revalidatePath(path,"layout");
 return {success:true,message:"Expedição retirada do planejamento. O histórico de estoque foi preservado."};
}
