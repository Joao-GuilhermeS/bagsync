import {positiveQuantity} from "../operations/validation.ts";
import {isUuid} from "../catalogs/validation.ts";
export function parseComponents(form:FormData){
 const requestKey=form.get("request_key");
 if(!isUuid(requestKey))throw new Error("Atualize o formulário antes de salvar.");
 const groupId=form.get("group_id");
 if(groupId!==null&&!isUuid(groupId))throw new Error("Pedido inválido.");
 const names=form.getAll("component_name"),models=form.getAll("component_bag_id"),quantities=form.getAll("component_quantity");
 if(!names.length||names.length>50||names.length!==models.length||names.length!==quantities.length)throw new Error("Inclua de 1 a 50 componentes por envio.");
 const seen=new Set<string>();
 const components=names.map((raw,index)=>{
  if(typeof raw!=="string"||!raw.trim()||raw.trim().length>120)throw new Error("Informe o nome de cada componente (até 120 caracteres).");
  const name=raw.trim(),key=name.toLocaleLowerCase("pt-BR");
  if(seen.has(key))throw new Error("Não repita nomes de componentes no pedido.");seen.add(key);
  const bag_id=models[index];if(!isUuid(bag_id))throw new Error("Selecione o modelo de cada componente.");
  return {name,bag_id,quantity:positiveQuantity(quantities[index],true)};
 });
 const rawName=form.get("name"),name=typeof rawName==="string"?rawName.trim():"";
 if(!groupId&&(!name||name.length>120))throw new Error("Informe o nome do pedido (até 120 caracteres).");
 return {requestKey,groupId:groupId as string|null,name,components};
}

export type ComponentProgress={id:string;group_id:string|null;name:string;component_name:string|null;bag_id:string;model_name:string;expected_quantity:string;distributed_quantity:string;received_quantity:string;remaining_quantity:string;excess_receipt:boolean;archived_at:string|null};
export type OrderOverview={id:string;name:string;created_at:string;grouped:boolean;component_count:string;expected_quantity:string;received_quantity:string;remaining_quantity:string;excess_receipt:boolean;components:string};
