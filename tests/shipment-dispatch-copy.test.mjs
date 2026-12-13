import test from "node:test";
import assert from "node:assert/strict";
import {dispatchResultMessage,submissionHistoryMessage,checklistPdfNotice} from "../src/lib/shipments/dispatch-copy.ts";

test("quantidade positiva libera a rota sem depender de operação de estoque",()=>{
 assert.match(dispatchResultMessage("a_entregar"),/enviado à rota/);
 assert.match(submissionHistoryMessage("a_entregar",false),/aguardando entrega/);
 assert.match(checklistPdfNotice(false,false,true)?.title??"",/ENCAMINHADO À ROTA/);
});

test("checklist sem quantidade fica no histórico e não anuncia envio",()=>{
 assert.match(dispatchResultMessage(null),/sem quantidades enviadas/);
 assert.match(submissionHistoryMessage(null,false),/nenhum romaneio/);
 assert.match(checklistPdfNotice(false,false,false)?.title??"",/SEM ENVIO/);
});

test("estornos continuam explícitos e preservados",()=>{
 assert.match(dispatchResultMessage("estornado"),/estornado/);
 assert.match(submissionHistoryMessage("estornado",true),/estornado/);
 assert.match(submissionHistoryMessage("a_entregar",true),/aguardando entrega/);
 assert.equal(checklistPdfNotice(true,true,true)?.title,"ENVIO ESTORNADO");
 assert.equal(checklistPdfNotice(false,true,true),null);
});
