import test from "node:test";
import assert from "node:assert/strict";
import {parseShipment} from "../src/lib/checklists/shipment-validation.ts";
import {ordersWithConfiguredChecklists} from "../src/lib/shipments/expedition.ts";
const id="12345678-1234-1234-1234-123456789abc";
function form(){
 const data=new FormData();
 for(const [key,value] of Object.entries({request_key:id,order_id:id,workshop_id:id,bag_quantity:"1000",due_on:"2026-11-10",template_item_id:id,expected_quantity:"001,2500",note:" Observação livre ",company_id:"outra",created_by:"outro"}))data.set(key,value);
 return data;
}
test("remessa preserva precisão, previsões manuais e anotações sem aceitar empresa/autor do cliente",()=>{
 assert.deepEqual(parseShipment(form()),{p_request_key:id,p_order_id:id,p_workshop_id:id,p_bag_quantity:"1000",p_items:[{template_item_id:id,expected_quantity:"1.25"}],p_note:"Observação livre",p_due_on:"2026-11-10"});
});
test("remessa rejeita previsão ausente, referência inválida e quantidade de bolsas fracionária",()=>{
 for(const [key,value] of [["request_key","x"],["order_id",""],["workshop_id","x"],["bag_quantity","1.5"],["expected_quantity","NaN"]]){const data=form();data.set(key,value);assert.throws(()=>parseShipment(data));}
 const missing=form();missing.delete("expected_quantity");assert.throws(()=>parseShipment(missing));
 assert.equal(parseShipment(form()).p_items[0].expected_quantity,"1.25");
 const zero=form();zero.set("expected_quantity","0");assert.equal(parseShipment(zero).p_items[0].expected_quantity,"0");
});
test("remessa rejeita itens repetidos mesmo com UUID em outra capitalização",()=>{
 const data=form();data.append("template_item_id",id.toUpperCase());data.append("expected_quantity","5");assert.throws(()=>parseShipment(data));
});
test("expedição lista somente componentes com checklist ativo e tipos configurados",()=>{
 const orders=[{id:"1",name:"Fundamental A",bag_id:"a"},{id:"2",name:"Fundamental B",bag_id:"a"},{id:"3",name:"Estojo",bag_id:"b"},{id:"4",name:"Infantil",bag_id:"c"},{id:"5",name:"Legado",bag_id:"d"}];
 const templates=[
  {production_order_id:"1",active:true,input_type:"checkbox"},{production_order_id:"1",active:true,input_type:"text"},
  {production_order_id:"2",active:false,input_type:"checkbox"},
  {production_order_id:"3",active:true,input_type:"checkbox"},{production_order_id:"3",active:true,input_type:null},
  {production_order_id:"4",active:true,input_type:null},
 ];
 assert.deepEqual(ordersWithConfiguredChecklists(orders,templates),[orders[0]]);
});
test("checklist inativo não substitui checklist ativo válido e mantém componente correspondente",()=>{
 const orders=[{id:"1",name:"Ativo",bag_id:"a"},{id:"2",name:"Sem checklist",bag_id:"a"}];
 const templates=[{production_order_id:"1",active:false,input_type:null},{production_order_id:"1",active:true,input_type:"checkbox"}];
 assert.deepEqual(ordersWithConfiguredChecklists(orders,templates),[orders[0]]);
});
