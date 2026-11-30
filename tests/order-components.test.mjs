import test from 'node:test';
import assert from 'node:assert/strict';
import {parseComponents} from '../src/lib/production/components-validation.ts';
const key='11111111-1111-4111-8111-111111111111';
function form(rows=[['Fundamental',key,'00100'],['Estojo',key,'900719925474099312345']]){const f=new FormData();f.set('request_key',key);f.set('name',' Itaitinga ');for(const [name,model,quantity] of rows){f.append('component_name',name);f.append('component_bag_id',model);f.append('component_quantity',quantity);}return f;}
test('pedido com vários componentes mantém quantidades exatas e nomes',()=>{const r=parseComponents(form());assert.equal(r.name,'Itaitinga');assert.equal(r.components[0].quantity,'100');assert.equal(r.components[1].quantity,'900719925474099312345');});
test('acréscimo vincula pedido existente sem exigir novo nome',()=>{const f=form();f.delete('name');f.set('group_id',key);assert.equal(parseComponents(f).groupId,key);});
test('nomes repetidos, referências falsas, frações e quantidade zero são rejeitados',()=>{
 for(const rows of [[['Estojo',key,'1'],[' estojo ',key,'2']],[['Bolsa','forjado','1']],[['Bolsa',key,'1.5']],[['Bolsa',key,'0']],[[' ',key,'3']]])assert.throws(()=>parseComponents(form(rows)));
 const f=form();f.delete('component_bag_id');assert.throws(()=>parseComponents(f));
});
test('payload sem itens ou com excesso de itens não é aceito',()=>{assert.throws(()=>parseComponents(form([])));assert.throws(()=>parseComponents(form(Array.from({length:51},(_,i)=>['Item '+i,key,'1']))));});
