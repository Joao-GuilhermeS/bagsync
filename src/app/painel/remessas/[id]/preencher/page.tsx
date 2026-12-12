import {hasFeature} from "@/lib/auth/features";
import {PageSkeleton} from "@/components/ui/skeleton";
import Link from "next/link";
import {Suspense} from "react";
import {randomUUID} from "node:crypto";
import {notFound} from "next/navigation";
import {workspace} from "@/lib/operations/data";
import {isUuid} from "@/lib/catalogs/validation";
import {shipmentAnswerItems} from "@/lib/checklists/submission-data";
import {ShipmentChecklistForm} from "../../checklist-form";
async function Fill({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{complemento?:string}>}) {
 const {access,client}=await workspace();const {id}=await params;const search=await searchParams;if(!isUuid(id))notFound();
 const kit=await client.from("shipment_kits").select("id,order_id,workshop_id,historical_distributed_on,excluded_at").eq("company_id",access.companyId).eq("id",id).maybeSingle();
 if(kit.error)throw new Error("Não foi possível consultar a remessa.");if(!kit.data)notFound();
 if(kit.data.historical_distributed_on)return <section className="surface max-w-2xl space-y-4 p-5"><h1 className="text-xl font-semibold">Distribuição histórica</h1><p>Este registro inicial não possui conferência de materiais nem emissão de romaneio. O recolhimento pode ser registrado no fluxo do motorista.</p><Link href={`/painel/expedicao/${id}`} className="btn-secondary">Consultar distribuição</Link></section>;
 if(kit.data.excluded_at)return <section className="surface max-w-2xl space-y-4 p-5"><h1 className="text-xl font-semibold">Expedição retirada do planejamento</h1><p>Esta remessa foi arquivada e não aceita novas conferências. Seu histórico e lançamentos continuam disponíveis para consulta.</p><Link href={`/painel/remessas/${id}`} className="btn-secondary">Consultar histórico</Link></section>;
 if(!hasFeature(access,"expedicao"))return <p>A saída é preenchida na Expedição pelo Gerente Logístico. Seu perfil permite consultar o romaneio. <Link className="underline" href={`/painel/expedicao/${id}`}>Consultar remessa</Link></p>;
 const [items,workshop,order,review,followup]=await Promise.all([
  shipmentAnswerItems(client,access.companyId,id),
  client.from("workshops").select("name").eq("company_id",access.companyId).eq("id",kit.data.workshop_id).maybeSingle(),
  client.from("production_orders").select("name").eq("company_id",access.companyId).eq("id",kit.data.order_id).maybeSingle(),
  client.from("shipment_kit_review_events").select("incomplete").eq("company_id",access.companyId).eq("kit_id",id).order("sequence",{ascending:false}).limit(1),
  client.from("shipment_kit_complements").select("status").eq("company_id",access.companyId).eq("kit_id",id).maybeSingle()
 ]);
 if(review.error||followup.error)throw new Error("Não foi possível consultar o estado do complemento.");
 if(workshop.error||order.error)throw new Error("Não foi possível consultar o destinatário.");
 const complementMode=search.complemento==="1";
 if(followup.data?.status==="em_rota")return <section className="surface mx-auto max-w-3xl space-y-4 p-5"><h1 className="text-2xl font-semibold">Complemento na rota</h1><p>O motorista ainda precisa confirmar a entrega deste complemento. A pendência continua acompanhada na aba Incompletos.</p><Link href="/painel/expedicao?estado=incompletos" className="btn-secondary">Voltar aos incompletos</Link></section>;
 if(followup.data?.status==="concluido")return <section className="surface mx-auto max-w-3xl space-y-4 p-5"><h1 className="text-2xl font-semibold">Complemento entregue</h1><p>O ciclo de entrega deste pedido foi concluído. O vínculo e o histórico do pedido foram preservados.</p><Link href={`/painel/expedicao/${id}`} className="btn-secondary">Consultar histórico</Link></section>;
 return <section className="mx-auto max-w-3xl"><Link href={`/painel/expedicao/${id}`} className="inline-block py-3 text-teal-800 underline">Voltar à remessa</Link><h1 className="text-3xl font-semibold">{complementMode?"Preparar complemento":"Expedição: controle de saída"}</h1><p className="my-4 break-words">{complementMode?`Complemento do Pedido ${order.data?.name}`:`${workshop.data?.name} · ${order.data?.name}`}</p>{items.some(item=>!item.input_type)?<p className="rounded-xl border bg-white p-5">Esta remessa foi criada antes da configuração dos tipos de resposta. Seu histórico será preservado; prepare uma nova remessa com o checklist configurado.</p>:<ShipmentChecklistForm requestKey={randomUUID()} kitId={id} items={items} manualIncomplete={complementMode?false:review.data?.[0]?.incomplete??false} complementMode={complementMode}/>}</section>;
}
export default function FillPage(props:{params:Promise<{id:string}>;searchParams:Promise<{complemento?:string}>}){return <Suspense fallback={<PageSkeleton label="Carregando controle de saída…" variant="form"/>}><Fill {...props}/></Suspense>;}
