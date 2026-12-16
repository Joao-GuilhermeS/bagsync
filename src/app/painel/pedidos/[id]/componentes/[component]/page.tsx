import Link from "next/link";
import {Suspense} from "react";
import {randomUUID} from "node:crypto";
import {notFound} from "next/navigation";
import {hasFeature} from "@/lib/auth/features";
import {workspace, operationOptions} from "@/lib/operations/data";
import {formatQuantity} from "@/lib/operations/validation";
import {isUuid, pageNumber} from "@/lib/catalogs/validation";
import {findComponent, recipientTracking} from "@/lib/production/order-data";
import {componentPath, ordersPath} from "@/lib/production/order-links";
import type {ProductionRow} from "@/lib/production/tracking-types";
import {PageSkeleton} from "@/components/ui/skeleton";
import {PageHeader} from "@/components/ui/page-header";
import {Badge} from "@/components/ui/badge";
import {TrackingHeader} from "@/components/production/tracking-header";
import {TrackingTable} from "@/components/production/tracking-table";
import {Pagination} from "../../../../operacoes/pagination";
import {History} from "../../../../operacoes/history";
import {TransactionForm} from "../../../../operacoes/transaction-form";

type Props = {
 params: Promise<{id: string; component: string}>;
 searchParams: Promise<{pagina?: string; faccao?: string; pendentes?: string; movimentos?: string}>;
};

async function ComponentContent({params, searchParams}: Props) {
 const {access, client} = await workspace();
 const {id, component} = await params;
 const search = await searchParams;
 if (!isUuid(id) || !isUuid(component) || (search.faccao && !isUuid(search.faccao)) ||
     (search.pendentes && search.pendentes !== "sim")) notFound();

 const item = await findComponent(client, access.companyId, component);
 if (!item || (item.group_id ?? item.id) !== id.toLowerCase()) notFound();
 const orderPath = `${ordersPath}/${id}`;
 const href = componentPath(id, item.id);
 const canReadMovements = hasFeature(access, "consultas") || hasFeature(access, "pedidos");
 const movements = canReadMovements && search.movimentos === "sim";
 const page = pageNumber(search.pagina);
 const title = item.component_name ?? item.model_name;
 const totals = [
  ["Previsto", item.expected_quantity], ["Distribuído", item.distributed_quantity],
  ["Recolhido", item.received_quantity], ["A recolher do previsto", item.remaining_quantity],
 ];
 const complete = BigInt(item.remaining_quantity) <= BigInt(0);

 return <section className="min-w-0 space-y-5">
  <Link href={orderPath} className="inline-flex min-h-11 items-center text-sm font-medium text-olive">← Voltar aos componentes</Link>
  <PageHeader eyebrow="Detalhe do componente" title={title} description={`Pedido: ${item.name} · Modelo: ${item.model_name}`}
   actions={canReadMovements && <Link className="btn-secondary" href={movements ? href : `${href}?movimentos=sim#movimentos`}>
    {movements ? "Acompanhar costureiros" : "Consultar operações de recolhimento"}
   </Link>}/>
  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{totals.map(([label, value]) =>
   <div key={label} className="surface p-4"><p className="text-xs text-text-secondary">{label}</p>
    <p className="mt-2 break-all text-2xl font-semibold tabular-nums">{formatQuantity(value)}</p></div>
  )}</div>
  <Badge tone={item.excess_receipt ? "pending" : complete ? "success" : "progress"}>
   {item.excess_receipt ? "Recolhido acima do previsto" : complete ? "Quantidade prevista atendida" : "Produção pendente"}
  </Badge>
  {movements ? <ComponentMovements orderId={item.id} page={page}/> :
   <ComponentTracking href={href} orderId={item.id} bagId={item.bag_id} page={page} search={search}/>}
 </section>;
}

async function ComponentTracking({href, orderId, bagId, page, search}: {
 href: string; orderId: string; bagId: string; page: number; search: Awaited<Props["searchParams"]>;
}) {
 const {access, client} = await workspace();
 const workshopOptions: {id: string; name: string}[] = [];
 for (let offset = 0; ; offset += 500) {
  const result = await recipientTracking(client, access.companyId, orderId, bagId, "workshop_id,workshop_name").order("workshop_name").order("workshop_id").range(offset, offset + 499);
  if (result.error) throw new Error("Não foi possível carregar os filtros.");
  const options = result.data as unknown as Pick<ProductionRow, "workshop_id" | "workshop_name">[];
  workshopOptions.push(...options.map(row => ({id: row.workshop_id, name: row.workshop_name})));
  if (result.data.length < 500) break;
 }
 let query = recipientTracking(client, access.companyId, orderId, bagId, "bag_id,order_id,workshop_id,order_name,workshop_name,distributed_quantity,received_quantity,remaining_quantity,excess_quantity,has_pending,has_excess,distribution_count,unstarted_kit_count,receipt_count,note_count,first_distribution_at,last_distribution_at,last_receipt_at", "exact");
 if (search.faccao) query = query.eq("workshop_id", search.faccao);
 if (search.pendentes) query = query.eq("has_pending", true);
 const result = await query.order("workshop_name").order("workshop_id").range((page - 1) * 25, page * 25 - 1);
 if (result.error) throw new Error("Não foi possível consultar o acompanhamento.");
 const rows = result.data as unknown as ProductionRow[];
 const phones = new Map<string, string | null>();
 if (rows.length) {
  const contacts = await client.from("workshops").select("id,phone")
   .eq("company_id", access.companyId).in("id", rows.map(row => row.workshop_id));
  if (contacts.error) throw new Error("Não foi possível consultar os contatos.");
  contacts.data.forEach(row => phones.set(row.id, row.phone));
 }
 const filters = {...(search.faccao ? {faccao: search.faccao} : {}), ...(search.pendentes ? {pendentes: "sim"} : {})};
 return <div className="space-y-4">
  <TrackingHeader href={href} workshops={workshopOptions} filters={filters} count={result.count ?? 0}/>
  <TrackingTable historyPath={`${href}/historico`} bag={bagId} canNote={hasFeature(access, "observacoes")}
   rows={rows.map(row => ({...row, phone: phones.get(row.workshop_id) ?? null}))}/>
  <Pagination page={page} count={result.count ?? 0} query={filters}/>
 </div>;
}

async function ComponentMovements({orderId, page}: {orderId: string; page: number}) {
 const {access, client} = await workspace();
 const options = await operationOptions(client, access.companyId);
 const canRegister = hasFeature(access, "motorista");
 return <div id="movimentos" className={`grid scroll-mt-28 items-start gap-6 ${canRegister ? "lg:grid-cols-[minmax(0,1fr)_22rem]" : ""}`}>
  <div className="min-w-0"><h2 className="mb-4 text-xl font-semibold">Operações do componente</h2>
   <History client={client} company={access.companyId} manager={hasFeature(access, "estoque")} options={options}
    orderId={orderId} page={page} paginationQuery={{movimentos: "sim"}}/>
  </div>
  {canRegister && <aside className="surface p-5"><h2 className="mb-5 text-xl font-semibold">Entrega ou recebimento</h2>
   <TransactionForm task="operation" requestKey={randomUUID()} options={options} orderId={orderId}/>
  </aside>}
 </div>;
}
export default function ComponentPage(props: Props) {
 return <Suspense fallback={<PageSkeleton label="Carregando componente…" variant="table"/>}><ComponentContent {...props}/></Suspense>;
}
