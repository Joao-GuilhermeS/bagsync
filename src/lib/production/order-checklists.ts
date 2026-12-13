import type {SupabaseClient} from "@supabase/supabase-js";

export type ProductionComponent={id:string;group_id:string|null;name:string;component_name:string|null;bag_id:string;model_name:string;expected_quantity:string;received_quantity:string;remaining_quantity:string;distributed_quantity:string;excess_receipt:boolean;archived_at:string|null};
export type ProductionOrderChecklistItem={id:string;production_order_id:string;source_template_item_id:string|null;material_id:string;label:string;position:number;active:boolean;input_type:"checkbox"|"text"|null;default_quantity:string|null};
const componentFields="id,group_id,name,component_name,bag_id,model_name,expected_quantity::text,received_quantity::text,remaining_quantity::text,distributed_quantity::text,excess_receipt,archived_at";

async function rowsBy<T>(client:SupabaseClient,table:string,fields:string,company:string,column:string,ids:string[]):Promise<T[]>{
 if(!ids.length)return [];
 const rows:T[]=[];
 for(let offset=0;;offset+=500){
  const result=await client.from(table).select(fields).eq("company_id",company).in(column,ids).order("id").range(offset,offset+499);
  if(result.error)throw new Error("Não foi possível carregar os modelos do pedido.");
  rows.push(...result.data as unknown as T[]);if(result.data.length<500)return rows;
 }
}

export async function componentsForOrders(client:SupabaseClient,company:string,groupIds:string[],legacyOrderIds:string[]):Promise<ProductionComponent[]>{
 const [grouped,legacy]=await Promise.all([
  rowsBy<ProductionComponent>(client,"production_component_progress",componentFields,company,"group_id",groupIds),
  rowsBy<ProductionComponent>(client,"production_component_progress",componentFields,company,"id",legacyOrderIds)
 ]);
 return [...grouped,...legacy].sort((a,b)=>(a.component_name??a.model_name).localeCompare(b.component_name??b.model_name,"pt-BR"));
}

export async function checklistItemsForOrders(client:SupabaseClient,company:string,orderIds:string[]):Promise<ProductionOrderChecklistItem[]>{
 if(!orderIds.length)return [];
 const rows:ProductionOrderChecklistItem[]=[];
 for(let offset=0;;offset+=500){
  const result=await client.from("production_order_checklist_items").select("id,production_order_id,source_template_item_id,material_id,label,position,active,input_type,default_quantity::text").eq("company_id",company).in("production_order_id",orderIds).order("position").order("id").range(offset,offset+499);
  if(result.error)throw new Error("Não foi possível carregar os checklists dos componentes.");
  rows.push(...result.data as unknown as ProductionOrderChecklistItem[]);if(result.data.length<500)return rows;
 }
}

export function checklistIsConfigured(items:readonly ProductionOrderChecklistItem[]):boolean{
 const active=items.filter(item=>item.active);
 return active.length>0&&active.every(item=>item.input_type==="checkbox"||item.input_type==="text");
}
