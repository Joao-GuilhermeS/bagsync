import Link from "next/link";
import {Suspense} from "react";
import {randomUUID} from "node:crypto";
import {notFound} from "next/navigation";
import {hasFeature} from "@/lib/auth/features";
import {PageSkeleton} from "@/components/ui/skeleton";
import {WorkSteps} from "@/components/driver/work-steps";
import {workspace, operationOptions} from "@/lib/operations/data";
import {isUuid, pageNumber} from "@/lib/catalogs/validation";
import {formatQuantity} from "@/lib/operations/validation";
import {sumBagMovements} from "@/lib/production/driver-progress";
import {driverPath} from "@/lib/shipments/driver-navigation";
import {TransactionForm} from "../../../operacoes/transaction-form";
import {History} from "../../../operacoes/history";

type Props = {
 params: Promise<{bag: string; workshop: string}>;
 searchParams: Promise<{pedido?: string; pagina?: string; remessa?: string}>;
};
type OpenKit = {kit_id: string; order_id: string; order_name: string; bag_quantity: string; remaining_quantity: string; due_on: string | null};

async function DriverOperations({params, searchParams}: Props) {
 const {access, client} = await workspace();
 const {bag, workshop} = await params;
 const search = await searchParams;
 if (!isUuid(bag) || !isUuid(workshop) || (search.pedido !== undefined && !isUuid(search.pedido)) ||
     (search.remessa !== undefined && !isUuid(search.remessa))) notFound();
 const company = access.companyId;
 const [model, faction, openKits] = await Promise.all([
  client.from("bags").select("name").eq("company_id", company).eq("id", bag).maybeSingle(),
  client.from("workshops").select("name,phone,street,address_number,address_complement,neighborhood,city,state,postal_code")
   .eq("company_id", company).eq("id", workshop).maybeSingle(),
  (async () => {
   const kits: OpenKit[] = [];
   for (let offset = 0; ; offset += 500) {
    const result = await client.from("driver_open_receipts")
     .select("kit_id,order_id,order_name,bag_quantity,remaining_quantity,due_on")
     .eq("company_id", company).eq("bag_id", bag).eq("workshop_id", workshop)
     .order("due_on", {nullsFirst: false}).order("kit_id").range(offset, offset + 499);
    if (result.error) throw new Error("Não foi possível consultar as remessas em aberto.");
    kits.push(...result.data);
    if (result.data.length < 500) return kits;
   }
  })(),
 ]);
 if (model.error || faction.error) throw new Error("Não foi possível carregar modelo e facção.");
 if (!model.data || !faction.data) notFound();

 const orders = [...new Map(openKits.map(kit => [kit.order_id, kit.order_name]))]
  .map(([id, name]) => ({id, name})).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
 const orderId = search.pedido?.toLowerCase() ?? (orders.length === 1 ? orders[0].id : undefined);
 const kitId = search.remessa?.toLowerCase();
 const kits = openKits.filter(kit => kit.order_id === orderId);
 const staleSelection = Boolean((orderId && !kits.length) || (kitId && !kits.some(kit => kit.kit_id === kitId)));
 const path = `${driverPath}/${bag}/${workshop}`;
 const back = <Link href={`${driverPath}/${bag}`} className="inline-block py-3 text-olive underline">Voltar às facções</Link>;
 if (!orders.length) return <section><WorkSteps active={3}/>{back}
  <p className="surface p-5 text-text-secondary">Nenhum recolhimento em aberto para esta facção neste modelo.</p>
 </section>;

 const address = [faction.data.street, faction.data.address_number, faction.data.address_complement,
  faction.data.neighborhood, [faction.data.city, faction.data.state].filter(Boolean).join(" / "), faction.data.postal_code]
  .filter(Boolean).join(", ");

 return <section>
  <WorkSteps active={3}/>{back}
  <h1 className="break-words text-3xl font-semibold">{faction.data.name}</h1>
  <p className="my-3 text-text-secondary">Modelo: {model.data.name}</p>
  <div className="surface my-4 p-4 text-sm">
   <p className="font-medium">Contato e endereço da facção</p>
   <p className="mt-2 break-words">{faction.data.phone || "Telefone não informado"}</p>
   <p className="mt-1 break-words">{address || "Endereço não informado"}</p>
  </div>
  {staleSelection && <p role="status" className="my-4 rounded-xl bg-amber-50 p-4 text-amber-950">
   O pedido ou a remessa selecionada está indisponível para recolhimento nesta facção. Selecione um pedido em aberto.
  </p>}
  {(orders.length > 1 || staleSelection) && <form action={path} method="get" className="surface my-6 flex flex-wrap items-end gap-3 p-4">
   <div className="min-w-0 flex-1">
    <label htmlFor="driver-order" className="mb-2 block font-medium">Pedido em aberto</label>
    <select id="driver-order" name="pedido" defaultValue={staleSelection ? "" : orderId ?? ""} required className="field-input w-full">
     <option value="">Selecione o pedido</option>
     {orders.map(order => <option key={order.id} value={order.id}>{order.name}</option>)}
    </select>
   </div>
   <button className="btn-primary">Abrir</button>
  </form>}
  {orderId && !staleSelection && <OrderReceipts context={{access, client}} bag={bag} workshop={workshop} workshopName={faction.data.name}
   orderId={orderId} kits={kits} kitId={kitId} page={pageNumber(search.pagina)}/>}
 </section>;
}

async function OrderReceipts({context: {access, client}, bag, workshop, workshopName, orderId, kits, kitId, page}: {
 context: Awaited<ReturnType<typeof workspace>>;
 bag: string; workshop: string; workshopName: string; orderId: string; kits: OpenKit[]; kitId?: string; page: number;
}) {
 const company = access.companyId;
 const canCollect = hasFeature(access, "motorista");
 const [options, tracking] = await Promise.all([
  operationOptions(client, company),
  client.from("production_tracking").select("received_quantity").eq("company_id", company)
   .eq("bag_id", bag).eq("order_id", orderId).eq("workshop_id", workshop).maybeSingle(),
 ]);
 if (tracking.error) throw new Error("Não foi possível consultar as bolsas recolhidas.");
 const kitOptions = kits.map(kit => ({id: kit.kit_id,
  name: `Remessa ${kit.kit_id.slice(0, 8)} · ${formatQuantity(kit.remaining_quantity)} de ${formatQuantity(kit.bag_quantity)} bolsas pendentes · ${kit.due_on ?? "Sem prazo"}`}));
 const formOptions = {...options, workshops: [{id: workshop, name: workshopName}], bags: options.bags.filter(model => model.id === bag)};
 const pending = sumBagMovements(kits.map(kit => kit.remaining_quantity));
 return <div className={`mt-6 grid items-start gap-6 ${canCollect ? "lg:grid-cols-[minmax(0,1fr)_22rem]" : ""}`}>
  <div className="min-w-0">
   <dl className="mb-5 grid gap-3 sm:grid-cols-2">
    <div className="surface p-4">
     <dt className="text-sm text-text-secondary">Bolsas recolhidas</dt>
     <dd className="mt-2 break-all text-2xl font-semibold">{formatQuantity(tracking.data?.received_quantity ?? "0")}</dd>
    </div>
    <div className="rounded-xl border bg-mint p-4">
     <dt className="text-sm text-olive">Bolsas a recolher</dt>
     <dd className="mt-2 break-all text-2xl font-semibold">{formatQuantity(pending)}</dd>
    </div>
   </dl>
   <h2 className="mb-4 text-xl font-semibold">Histórico do pedido nesta facção</h2>
   <History client={client} company={company} manager={hasFeature(access, "estoque")} options={formOptions} page={page}
    orderId={orderId} workshopId={workshop} paginationQuery={{pedido: orderId, ...(kitId ? {remessa: kitId} : {})}}/>
  </div>
  {canCollect && <aside className="surface p-5">
   <h2 className="mb-4 font-semibold">Registrar recolhimento</h2>
   <TransactionForm key={`${orderId}:${kitId ?? ""}`} task="operation" requestKey={randomUUID()} kinds={["bag_receipt"]}
    kits={kitOptions} kitId={kitId ?? (kitOptions.length === 1 ? kitOptions[0].id : undefined)}
    orderId={orderId} workshopId={workshop} options={formOptions}/>
  </aside>}
 </div>;
}

export default function DriverOperationsPage(props: Props) {
 return <Suspense fallback={<PageSkeleton label="Carregando recolhimentos…" variant="form"/>}><DriverOperations {...props}/></Suspense>;
}
