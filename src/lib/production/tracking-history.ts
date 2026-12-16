import {isUuid} from "@/lib/catalogs/validation";
import {exportWorkspace, ExportError, exportFailure, downloadHeaders} from "@/lib/exports/access";
import {findComponent, recipientTracking} from "./order-data";
import {parseTrackingHistory} from "./tracking-validation";
import type {ProductionHistoryRow} from "./tracking-types";

export async function trackingHistoryResponse(request: Request, context?: {id: string; component: string}) {
 try {
  const {client, companyId} = await exportWorkspace(context ? ["observacoes", "pedidos"] : ["observacoes"]);
  let filters: ReturnType<typeof parseTrackingHistory>;
  try {
   filters = parseTrackingHistory(new URL(request.url).searchParams);
   if (context && (!isUuid(context.id) || context.component.toLowerCase() !== filters.p_order_id)) throw new Error();
  } catch {
   throw new ExportError("Consulta de histórico inválida.", 400);
  }

  const item = await findComponent(client, companyId, filters.p_order_id);
  if (!item || item.bag_id !== filters.p_bag_id || (context && (item.group_id ?? item.id) !== context.id.toLowerCase())) {
   throw new ExportError("Contexto de produção não encontrado.", 404);
  }
  if (context) {
   const recipient = await recipientTracking(client, companyId, item.id, item.bag_id, "workshop_id")
    .eq("workshop_id", filters.p_workshop_id).maybeSingle();
   if (recipient.error) throw new ExportError("Não foi possível consultar o histórico.", 503);
   if (!recipient.data) throw new ExportError("Contexto de produção não encontrado.", 404);
  }

  const {data, error} = await client.rpc("production_tracking_history", filters);
  if (error) throw new ExportError("Não foi possível consultar o histórico.", 503);
  if (!data?.found) throw new ExportError("Contexto de produção não encontrado.", 404);
  if (!Array.isArray(data.rows) || !Number.isSafeInteger(data.count) || data.kind !== filters.p_kind) {
   throw new ExportError("Resposta de histórico inválida.", 503);
  }

  let rows = data.rows as ProductionHistoryRow[];
  if (filters.p_kind === "distributions" && rows.length) {
   const dates = await client.from("production_kit_distribution").select("kit_id,historical_distributed_on")
    .eq("company_id", companyId).eq("order_id", item.id).eq("workshop_id", filters.p_workshop_id)
    .in("kit_id", rows.map(row => row.id));
   if (dates.error) throw new ExportError("Não foi possível consultar as datas de distribuição.", 503);
   const historical = new Map(dates.data.map(row => [row.kit_id, row.historical_distributed_on]));
   rows = rows.map(row => ({...row, historical_distributed_on: historical.get(row.id) ?? row.historical_distributed_on}));
  }

  return Response.json({kind: data.kind, page: data.page, count: data.count, rows}, {headers: downloadHeaders});
 } catch (error) {
  return exportFailure(error);
 }
}
