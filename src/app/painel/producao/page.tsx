import {Suspense} from "react";
import {redirect} from "next/navigation";
import {workspace} from "@/lib/operations/data";
import {ordersPath} from "@/lib/production/order-links";

async function LegacyProduction(): Promise<never> {
 await workspace();
 redirect(ordersPath);
}
export default function LegacyProductionPage() {
 return <Suspense><LegacyProduction/></Suspense>;
}
