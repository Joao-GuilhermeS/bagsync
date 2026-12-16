import {Suspense} from "react";
import {redirect} from "next/navigation";
import {workspace} from "@/lib/operations/data";
import {legacyDeliveriesPath, type DriverSearch} from "@/lib/shipments/driver-navigation";

type Props = {searchParams: Promise<DriverSearch>};

async function LegacyDeliveries({searchParams}: Props): Promise<never> {
 await workspace();
 redirect(legacyDeliveriesPath(await searchParams));
}

export default function LegacyDeliveriesPage(props: Props) {
 return <Suspense><LegacyDeliveries {...props}/></Suspense>;
}
