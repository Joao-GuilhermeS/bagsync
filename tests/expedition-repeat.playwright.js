/* eslint-disable @typescript-eslint/no-unused-expressions -- Executado pela CLI do Playwright como função. */
async (page) => {
 const origin = "http://127.0.0.1:3191";
 const id = n => "aaaaaaaa-aaaa-4aaa-8aaa-" + String(n).padStart(12, "0");
 const user = {id: id(20)};
 const session = {access_token:"local-"+user.id,refresh_token:"local",expires_at:Math.floor(Date.now()/1000)+3600,token_type:"bearer",user};
 await page.context().addCookies([{name:"sb-127-auth-token",url:origin,value:"base64-"+Buffer.from(JSON.stringify(session)).toString("base64url")}]);
 await page.setViewportSize({width:390,height:844});
 const assert = (value,message) => { if (!value) throw Error(message); };
 const field = name => page.locator('main input[name="'+name+'"]').first();
 const keys = async () => [await field("request_key").inputValue(),await field("submission_key").inputValue()];
 async function select(recipient){
  await page.getByRole("button",{name:/Pedido \/ modelo do componente/}).click();
  await page.getByRole("option",{name:/Componente principal/}).click();
  await page.getByRole("button",{name:/Facção \/ costureiro destinatário/}).click();
  await page.getByRole("option",{name:recipient,exact:true}).click();
 }
 async function prepare(bags,note,send){
  await page.getByRole("button",{name:"Continuar"}).click();
  await page.getByLabel("Prazo em dias corridos").selectOption("5");
  await page.getByLabel("Quantidade de bolsas do kit").fill(bags);
  if(send) await page.getByRole("button",{name:/^Confirmar envio de Linha para expedição/}).click();
  await page.getByRole("button",{name:"Continuar"}).click();
  await page.getByLabel("Observações gerais",{exact:true}).fill(note);
 }
 async function fresh(previous){
  await page.getByRole("button",{name:"Nova remessa",exact:true}).click();
  await page.getByRole("heading",{name:"Para quem será esta remessa?"}).waitFor();
  const active=await keys();
  assert(previous.every(key=>!active.includes(key)) && new Set(active).size===2,"Chaves reaproveitadas em remessa nova");
  for(const name of ["order_id","workshop_id","due_on","bag_quantity","note"])
   assert(await field(name).inputValue()==="",name+" herdado da remessa anterior");
  assert(await field("manual_incomplete").inputValue()==="nao","Sinalização de kit incompleto herdada");
  return active;
 }
 await page.goto(origin+"/painel/expedicao/nova?pedido="+id(4)+"&faccao="+id(101));
 await page.getByRole("heading",{name:"Para quem será esta remessa?"}).waitFor();
 const first=await keys();
 await page.getByLabel("Marcar como Kit Incompleto").check();
 await prepare("10","Primeira remessa de teste",true);
 await page.getByRole("button",{name:"Emitir Romaneio e Enviar ao Motorista"}).click();
 const retry=page.getByRole("button",{name:"Repetir mesma tentativa"});
 await retry.waitFor();
 assert(JSON.stringify(await keys())===JSON.stringify(first),"Retry trocou as chaves");
 assert(await page.getByRole("button",{name:"Nova remessa",exact:true}).count()===0,"Exibiu reinício com resultado incerto");
 await retry.click();
 await page.getByRole("heading",{name:"Romaneio enviado à rota"}).waitFor();
 const firstPdf=await page.getByRole("link",{name:"Imprimir romaneio (PDF)"}).getAttribute("href");
 const second=await fresh(first);
 await select("Facção 03");
 await prepare("12","Segunda remessa de teste",true);
 await page.getByRole("button",{name:"Emitir Romaneio e Enviar ao Motorista"}).click();
 await page.getByRole("heading",{name:"Romaneio enviado à rota"}).waitFor();
 const secondPdf=await page.getByRole("link",{name:"Imprimir romaneio (PDF)"}).getAttribute("href");
 assert(firstPdf && secondPdf && firstPdf!==secondPdf,"A segunda emissão abriu a remessa anterior");
 const third=await fresh(second);
 await select("Facção 02");
 await prepare("3","Previsão de teste",false);
 await page.getByRole("button",{name:"Salvar previsão pendente"}).click();
 await page.getByRole("heading",{name:"Previsão salva"}).waitFor();
 await fresh(third);
 console.log("Duas emissões consecutivas, repetição idempotente após falha e nova seleção após salvar previsão verificadas.");
}