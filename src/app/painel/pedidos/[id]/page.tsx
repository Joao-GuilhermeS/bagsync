import {hasFeature} from "@/lib/auth/features";
import {PageSkeleton} from "@/components/ui/skeleton";
import {Suspense} from "react";
import {notFound, redirect} from "next/navigation";
import {workspace, productionBagOptions} from "@/lib/operations/data";
import {isUuid} from "@/lib/catalogs/validation";
import {findComponent} from "@/lib/production/order-data";
import {componentPath} from "@/lib/production/order-links";
import type {OrderOverview} from "@/lib/production/components-validation";
import {GroupDetail} from "../group-detail";

type Props = {params: Promise<{id: string}>; searchParams: Promise<{pagina?: string}>};
async function OrderContent({params, searchParams}: Props) {
 const {access, client} = await workspace();
 const {id} = await params;
 if (!isUuid(id)) notFound();
 const result = await client.from("production_order_overview").select("id,name,created_at,grouped,component_count::text,components,expected_quantity::text,received_quantity::text,remaining_quantity::text,excess_receipt")
  .eq("company_id", access.companyId).eq("id", id).maybeSingle();
 if (result.error) throw new Error("Não foi possível consultar o pedido.");
 if (!result.data) {
  const component = await findComponent(client, access.companyId, id);
  if (!component?.group_id) notFound();
  const page = (await searchParams).pagina;
  const query = new URLSearchParams({movimentos: "sim", ...(page ? {pagina: page} : {})});
  redirect(`${componentPath(component.group_id, component.id)}?${query}#movimentos`);
 }
 const canEdit = access.role === "gerente_logistico" && hasFeature(access, "pedidos");
 const models = canEdit ? await productionBagOptions(client, access.companyId) : [];
 return <GroupDetail client={client} company={access.companyId} group={result.data as unknown as OrderOverview} models={models} canEdit={canEdit}/>;
}
export default function OrderPage(props: Props) {
 return <Suspense fallback={<PageSkeleton label="Carregando pedido…" variant="table"/>}><OrderContent {...props}/></Suspense>;
}
