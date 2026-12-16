import {trackingHistoryResponse} from "@/lib/production/tracking-history";

export async function GET(request: Request, {params}: {params: Promise<{id: string; component: string}>}) {
 return trackingHistoryResponse(request, await params);
}
