import {Suspense} from "react";
import {redirect} from "next/navigation";
import {workspace} from "@/lib/operations/data";
import {isUuid} from "@/lib/catalogs/validation";
import {findComponent} from "@/lib/production/order-data";
import {componentPath, ordersPath} from "@/lib/production/order-links";

type Props = {
 params: Promise<{bag: string}>;
 searchParams: Promise<{pedido?: string; faccao?: string; pendentes?: string; pagina?: string}>;
};

async function LegacyTracking({params, searchParams}: Props): Promise<never> {
 const {access, client} = await workspace();
 const {bag} = await params;
 const {pedido, faccao, pendentes, pagina} = await searchParams;
 if (!isUuid(bag) || !isUuid(pedido)) redirect(ordersPath);
 const item = await findComponent(client, access.companyId, pedido);
 if (!item || item.bag_id !== bag.toLowerCase()) redirect(ordersPath);
 const query = new URLSearchParams();
 if (isUuid(faccao)) query.set("faccao", faccao);
 if (pendentes === "sim") query.set("pendentes", pendentes);
 if (pagina && /^[1-9]\d*$/.test(pagina)) query.set("pagina", pagina);
 redirect(`${componentPath(item.group_id ?? item.id, item.id)}${query.size ? `?${query}` : ""}`);
}
export default function LegacyTrackingPage(props: Props) {
 return <Suspense><LegacyTracking {...props}/></Suspense>;
}
