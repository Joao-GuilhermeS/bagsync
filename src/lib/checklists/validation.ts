import {isUuid} from "../catalogs/validation.ts";
import {positiveQuantity} from "../operations/validation.ts";

function field(form:FormData,name:string):string {
 const value=form.get(name);return typeof value==="string"?value.trim():"";
}
export function parseChecklist(form:FormData) {
 const operation=field(form,"operation");
 if(operation!=="insert"&&operation!=="update")throw new Error("Ação de checklist inválida.");
 const bag_id=field(form,"bag_id"),id=field(form,"id"),material_id=field(form,"material_id");
 if(!isUuid(bag_id)||!isUuid(id)||!isUuid(material_id))throw new Error("Modelo, item ou material inválido.");
 const position=field(form,"position"),input_type=field(form,"input_type");
 if(input_type!=="checkbox"&&input_type!=="text")throw new Error("Escolha caixa de marcação ou texto livre.");
 if(!/^\d+$/.test(position)||BigInt(position)>BigInt("2147483647"))throw new Error("Informe uma posição inteira entre 0 e 2147483647.");
 const rawDefault=field(form,"default_quantity");
 const default_quantity=/^(?:0+(?:[.,]0+)?)?$/.test(rawDefault)?"0":positiveQuantity(rawDefault);
 return {operation,id,bag_id,material_id,input_type,position:Number(position),default_quantity,active:form.get("active")==="sim"};
}
