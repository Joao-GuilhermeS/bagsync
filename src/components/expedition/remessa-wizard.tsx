"use client";
import {PendingButton} from "@/components/ui/pending-button";
import Link from "next/link";
import {DeadlineField} from "../deadlines/deadline-field";
import {useActionState,useId,useMemo,useRef,useState} from "react";
import {saveExpedition,type ExpeditionState} from "@/app/painel/expedicao/actions";
import {parseExpedition,emptyDraft,type ChecklistDraft,type ExpeditionOptions} from "@/lib/shipments/expedition";
import {SearchSelect} from "../ui/search-select";
import {Icon} from "../ui/icon";
import {useActionToast} from "../ui/toast";
import {ChecklistItem} from "./checklist-item";
import {multiplyQuantityByInteger} from "@/lib/operations/validation";

type WizardProps = {
 today: string; options: ExpeditionOptions; requestKey: string; submissionKey: string;
 defaultOrder?: string; defaultWorkshop?: string;
};

export function RemessaWizard(props: WizardProps) {
 const [attempt, setAttempt] = useState(() => ({
  requestKey: props.requestKey, submissionKey: props.submissionKey,
  defaultOrder: props.defaultOrder, defaultWorkshop: props.defaultWorkshop,
 }));
 return <WizardAttempt key={attempt.requestKey} today={props.today} options={props.options} {...attempt}
  onNew={() => setAttempt({
   requestKey: crypto.randomUUID(), submissionKey: crypto.randomUUID(), defaultOrder: "", defaultWorkshop: "",
  })}/>;
}

function WizardAttempt({options,requestKey,submissionKey,defaultOrder="",defaultWorkshop="",today,onNew}:WizardProps&{onNew:()=>void}){
 const id=useId();const [step,setStep]=useState(1);const [order,setOrder]=useState(defaultOrder);const [workshop,setWorkshop]=useState(defaultWorkshop);
 const [manualIncomplete,setManualIncomplete]=useState(false);
 const [due,setDue]=useState("");const [bags,setBags]=useState("");const [note,setNote]=useState("");const [draft,setDraft]=useState<Record<string,ChecklistDraft>>({});const [error,setError]=useState("");
 const snapshot=useRef<FormData|null>(null);const form=useRef<HTMLFormElement>(null);
 const [state,action,pending]=useActionState(async(previous:ExpeditionState,data:FormData)=>{
  const body=previous.uncertain&&snapshot.current?snapshot.current:data;snapshot.current=body;
  return saveExpedition(previous,body);
 },{success:false,uncertain:false,message:"",warnings:[]} as ExpeditionState);
 useActionToast(state);
 const selected=options.orders.find(row=>row.id===order);
 const items=useMemo(()=>options.templates.filter(item=>item.production_order_id===selected?.id),[options.templates,selected?.id]);
 const value=(item:typeof options.templates[number])=>{
  const unitQuantity=item.default_quantity??"0";
  let expected="0";
  try{expected=bags?multiplyQuantityByInteger(unitQuantity,bags):"0";}catch{/* A validação apresenta o erro antes de avançar. */}
  return {...(draft[item.id]??emptyDraft()),expected};
 };
 const configured=items.length>0&&items.every(item=>item.input_type);
 const anySend=items.some(item=>value(item).mode!=="pending");
 const update=(item:typeof options.templates[number],patch:Partial<ChecklistDraft>)=>setDraft(old=>({...old,[item.id]:{...(old[item.id]??emptyDraft()),...patch}}));
 const next=()=>{
  setError("");
  if(step===1){if(!selected||!workshop){setError("Selecione o pedido/componente e a facção destinatária.");return;}setStep(2);return;}
  try{if(!configured)throw new Error("Configure o checklist do modelo antes de continuar.");const data=new FormData(form.current!);data.set("intent",anySend?"emit":"draft");parseExpedition(data);setStep(3);}catch(reason){setError(reason instanceof Error?reason.message:"Revise as quantidades.");}
 };

 if(state.success)return <section className="rounded-2xl border bg-white p-6 shadow-sm"><Icon name="check" className="mb-4 size-8 text-olive"/><h2 className="text-xl font-semibold text-forest">{state.submissionId?state.dispatchCreated===true?"Romaneio enviado à rota":state.dispatchCreated===false?"Conferência salva":"Resultado registrado":"Previsão salva"}</h2><p className="mt-3 text-sm text-slate-600">{state.message}</p>{state.warnings.map((warning,index)=><p key={index} role="alert" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{warning}</p>)}<div className="mt-5 flex flex-wrap gap-3"><button type="button" onClick={onNew} className="btn-primary"><Icon name="plus"/>Nova remessa</button>{state.submissionId&&<Link className="btn-secondary" target="_blank" rel="noreferrer" href={`/painel/expedicao/${state.kitId}/preenchimentos/${state.submissionId}/pdf`}>Imprimir romaneio (PDF)</Link>}<Link href={`/painel/expedicao/${state.kitId}${state.submissionId?"":"/preencher"}`} className="btn-secondary">{state.submissionId?"Ver histórico da remessa":"Abrir checklist"}</Link><Link href="/painel/entregador" className="btn-secondary">Aba do motorista</Link><Link href="/painel/expedicao" className="btn-secondary">Voltar à Expedição</Link></div></section>;

 return <form ref={form} action={action} className="space-y-5">
  <input type="hidden" name="manual_incomplete" value={manualIncomplete?"sim":"nao"}/><input type="hidden" name="due_on" value={due}/><input type="hidden" name="request_key" value={requestKey}/><input type="hidden" name="submission_key" value={submissionKey}/><input type="hidden" name="order_id" value={order}/><input type="hidden" name="workshop_id" value={workshop}/><input type="hidden" name="bag_quantity" value={bags}/><input type="hidden" name="note" value={note}/>
  {items.map(item=>{const answer=value(item);return <div key={item.id} hidden><input name="template_item_id" value={item.id} readOnly/><input name="expected_quantity" value={answer.expected} readOnly/><input name="mode" value={answer.mode} readOnly/><input name="response_text" value={item.input_type==="text"?answer.text:""} readOnly/><input name="quantity" value={answer.mode==="partial"?answer.quantity:"0"} readOnly/></div>;})}
  <ol className="grid grid-cols-3 gap-2" aria-label="Passos da remessa">{["Seleção","Checklist","Finalização"].map((label,index)=><li key={label} aria-current={step===index+1?"step":undefined} className={`flex min-h-14 items-center gap-2 rounded-xl border p-3 text-xs sm:text-sm ${step===index+1?"border-olive/30 bg-mint text-forest":"bg-white text-slate-400"}`}><span className={`grid size-6 shrink-0 place-items-center rounded-full ${step>=index+1?"bg-primary text-white":"bg-slate-100"}`}>{step>index+1?<Icon name="check" className="size-3"/>:index+1}</span><span className="break-words">{label}</span></li>)}</ol>
  <label className="flex min-h-11 items-center gap-2 rounded-xl border bg-white px-3 text-sm"><input type="checkbox" checked={manualIncomplete} disabled={pending||state.uncertain} onChange={event=>setManualIncomplete(event.target.checked)} className="size-4"/>Marcar como Kit Incompleto</label><fieldset disabled={pending||state.uncertain} className="min-w-0 space-y-4">
   {step===1&&<section className="space-y-5 rounded-2xl border bg-white p-5 shadow-sm sm:p-6"><div><h2 className="font-semibold text-forest">Para quem será esta remessa?</h2><p className="mt-2 text-sm text-slate-500">Escolha o pedido do município, o modelo/componente e a facção. O checklist exclusivo desse componente será usado no romaneio.</p></div><SearchSelect options={options.orders.map(row=>({id:row.id,name:row.group_name?`${row.group_name} — ${row.component_name??row.name} · ficha: ${options.models.find(model=>model.id===row.bag_id)?.name??"Modelo"}`:`${row.name} · ficha: ${options.models.find(model=>model.id===row.bag_id)?.name??"Modelo"}`}))} value={order} onChange={key=>{setOrder(key);setDraft({});}} label="Pedido / modelo do componente"/><p className="-mt-3 text-xs leading-5 text-slate-500">Cada linha representa um componente vinculado ao pedido indicado. A lista inclui apenas componentes ativos com checklist configurado. <Link href="/painel/modelos" className="text-olive underline">Gerenciar modelos e checklists</Link></p><SearchSelect options={options.workshops} value={workshop} onChange={setWorkshop} label="Facção / costureiro destinatário"/>{!options.orders.length&&<p role="status" className="text-sm text-slate-600">Nenhum componente ativo com checklist configurado aparece para expedição. Cadastre pedidos em <Link href="/painel/pedidos" className="text-olive underline">Pedidos</Link> e configure os checklists em <Link href="/painel/modelos" className="text-olive underline">Modelos</Link>.</p>}{!options.workshops.length&&<Link href="/painel/cadastros/faccoes" className="inline-block py-3 text-sm text-olive underline">Cadastre uma facção destinatária.</Link>}</section>}
   {step===2&&<><section className="rounded-2xl border bg-white p-5 shadow-sm"><DeadlineField value={due} onChange={setDue} today={today}/><h2 className="mt-5 font-semibold text-forest">Materiais e conferência</h2><p className="mt-2 text-sm text-slate-500">O total esperado é calculado pela quantidade por bolsa cadastrada no checklist multiplicada pela quantidade de bolsas deste kit. Use OK para confirmar o total ou informe um envio parcial.</p><label htmlFor={`${id}-bags`} className="mt-5 mb-2 block text-sm font-medium">Quantidade de bolsas do kit</label><input id={`${id}-bags`} inputMode="numeric" value={bags} onChange={event=>setBags(event.target.value)} className="field-input max-w-sm"/></section>{!configured&&<div className="rounded-xl border bg-amber-50 p-4 text-sm text-amber-950">O modelo precisa de itens ativos com tipo de resposta configurado. {selected&&<Link className="underline" href={`/painel/cadastros/bolsas/${selected.bag_id}/checklist`}>Configurar checklist</Link>}</div>}<div className="overflow-hidden rounded-xl border bg-white">{items.map(item=><ChecklistItem key={item.id} label={item.label} unit={item.unit_symbol} inputType={item.input_type} value={value(item)} onChange={patch=>update(item,patch)} manualExpected={false}/>)}</div></>}
   {step===3&&<section className="space-y-5 rounded-2xl border bg-white p-5 shadow-sm sm:p-6"><h2 className="font-semibold text-forest">Revise e finalize</h2><dl className="grid gap-4 text-sm sm:grid-cols-2"><div><dt className="text-xs text-slate-500">Pedido / modelo</dt><dd className="mt-1 font-medium">{selected?.name} · {options.models.find(model=>model.id===selected?.bag_id)?.name}</dd></div><div><dt className="text-xs text-slate-500">Destinatário</dt><dd className="mt-1 font-medium">{options.workshops.find(row=>row.id===workshop)?.name}</dd></div><div><dt className="text-xs text-slate-500">Prazo: {due.split("-").reverse().join("/")}</dt><dt className="mt-2 text-xs text-slate-500">Bolsas do kit</dt><dd className="mt-1 font-medium">{bags}</dd></div><div><dt className="text-xs text-slate-500">Conferência desta saída</dt><dd className="mt-1 font-medium">{items.filter(item=>value(item).mode!=="pending").length}/{items.length} itens com envio informado</dd></div></dl><label htmlFor={`${id}-note`} className="block text-sm font-medium">Observações gerais</label><textarea id={`${id}-note`} rows={4} value={note} onChange={event=>setNote(event.target.value)} className="field-input py-3"/><p className="rounded-lg bg-mint p-4 text-sm text-forest">Emitir baixa os materiais informados e libera o card para o motorista. A confirmação de entrega não faz nova baixa.</p>{!anySend&&<p className="text-sm text-amber-900">Nenhum material conferido para envio. Você pode salvar apenas a previsão pendente.</p>}</section>}
  </fieldset>
  {(error||state.message)&&<p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">{error||state.message}</p>}
  {state.kitId&&!state.success&&<Link className="inline-block py-3 text-sm text-olive underline" href={`/painel/expedicao/${state.kitId}`}>Consultar remessa já preparada / histórico</Link>}
  {state.uncertain&&<p className="text-sm text-slate-500">Tentativa preservada em memória. Confira o histórico antes de sair ou recarregar; não crie outra remessa para repetir esta emissão.</p>}
  <footer className="flex flex-wrap justify-between gap-3 rounded-xl border bg-white p-4"><button type="button" className="btn-secondary" disabled={step===1||pending||state.uncertain} onClick={()=>{setStep(step-1);setError("");}}>Voltar</button>{step<3?<button type="button" onClick={next} className="btn-primary">Continuar<Icon name="arrow" className="size-4"/></button>:<div className="flex flex-wrap gap-2">{!state.uncertain&&<PendingButton pending={pending} name="intent" value="draft" className="btn-secondary">Salvar previsão pendente</PendingButton>}<PendingButton pending={pending} pendingLabel="Processando…" name="intent" value="emit" disabled={pending||(!anySend&&!state.uncertain)} className="btn-primary">{state.uncertain?"Repetir mesma tentativa":"Emitir Romaneio e Enviar ao Motorista"}</PendingButton></div>}</footer>
 </form>;
}
