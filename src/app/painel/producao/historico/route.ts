import {trackingHistoryResponse} from "@/lib/production/tracking-history";

export async function GET(request: Request) {
 return trackingHistoryResponse(request);
}
