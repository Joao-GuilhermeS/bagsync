import type {SupabaseClient} from "@supabase/supabase-js";
import {ordersWithConfiguredChecklists,type ExpeditionOptions,type ExpeditionTemplate} from "./expedition";
export async function companyRows<T>(client:SupabaseClient,company:string,table:string,fields:string,order="id",activeComponentsOnly=false):Promise<T[]>{
 const rows:T[]=[];
 for(let offset=0;;offset+=500){
  let query=client.from(table).select(fields).eq("company_id",company).order(order);
  if(activeComponentsOnly)query=query.is("archived_at",null);
  const result=await query.range(offset,offset+499);
  if(result.error)throw new Error("Não foi possível carregar os dados da Expedição.");
  rows.push(...result.data as unknown as T[]);if(result.data.length<500)return rows;
 }
}
export async function expeditionOptions(client:SupabaseClient,company:string):Promise<ExpeditionOptions>{
 const [orders,groups,models,workshops,templates,materials,units]=await Promise.all([
  companyRows<Omit<ExpeditionOptions["orders"][number],"group_name">&{group_id:string|null}>(client,company,"production_orders","id,name,bag_id,group_id,component_name","id",true),
  companyRows<{id:string;name:string}>(client,company,"production_order_groups","id,name"),
  companyRows<{id:string;name:string}>(client,company,"bags","id,name"),
  companyRows<{id:string;name:string}>(client,company,"workshops","id,name"),
  companyRows<ExpeditionTemplate&{active:boolean}>(client,company,"production_order_checklist_items","id,production_order_id,source_template_item_id,material_id,label,input_type,position,active,default_quantity::text"),
  companyRows<{id:string;unit_id:string}>(client,company,"materials","id,unit_id"),
  companyRows<{id:string;symbol:string}>(client,company,"measurement_units","id,symbol"),
 ]);
 const groupName=new Map(groups.map(group=>[group.id,group.name]));
 const ordersWithNames=orders.map(order=>({...order,group_name:order.group_id?groupName.get(order.group_id)??null:null}));
 return {orders:ordersWithConfiguredChecklists(ordersWithNames,templates).sort((a,b)=>(a.group_name??a.name).localeCompare(b.group_name??b.name,"pt-BR")||(a.component_name??a.name).localeCompare(b.component_name??b.name,"pt-BR")),models,workshops:workshops.sort((a,b)=>a.name.localeCompare(b.name,"pt-BR")),templates:templates.filter(row=>row.active).map(row=>({...row,unit_symbol:units.find(unit=>unit.id===materials.find(material=>material.id===row.material_id)?.unit_id)?.symbol??""})).sort((a,b)=>a.position-b.position||a.id.localeCompare(b.id))};
}
