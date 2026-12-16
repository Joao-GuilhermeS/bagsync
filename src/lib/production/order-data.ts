import type {SupabaseClient} from "@supabase/supabase-js";
import type {ComponentProgress} from "./components-validation";

export const componentFields = "id,group_id,name,component_name,bag_id,model_name,expected_quantity::text,distributed_quantity::text,received_quantity::text,remaining_quantity::text,excess_receipt,archived_at";

export async function findComponent(client: SupabaseClient, companyId: string, id: string) {
 const result = await client.from("production_component_progress").select(componentFields)
  .eq("company_id", companyId).eq("id", id).is("archived_at", null).maybeSingle();
 if (result.error) throw new Error("Não foi possível consultar o componente.");
 return result.data as unknown as ComponentProgress | null;
}

export function recipientTracking(client: SupabaseClient, companyId: string, componentId: string, bagId: string, fields: string, count?: "exact") {
 return client.from("production_tracking").select(fields, {count})
  .eq("company_id", companyId).eq("order_id", componentId).eq("bag_id", bagId).neq("distribution_count", "0");
}
