import {isUuid} from "../catalogs/validation.ts";

export const driverPath = "/painel/entregador";
export const collectionsPath = `${driverPath}?operacao=recolhimentos`;
export const deliveryTabs = [
 {status: "a_entregar", label: "Em rota"},
 {status: "entregue", label: "Entregues"},
 {status: "estornado", label: "Estornados"},
] as const;
export type DeliveryStatus = (typeof deliveryTabs)[number]["status"];
export type DriverSearch = Record<string, string | string[] | undefined>;

export function dispatchSearch(search: DriverSearch) {
 const status = deliveryTabs.find(tab => tab.status === (search.estado ?? "a_entregar"))?.status;
 if (!status || (search.pedido && !isUuid(search.pedido)) || (search.faccao && !isUuid(search.faccao))) return null;
 return {status, order: typeof search.pedido === "string" ? search.pedido : undefined,
  workshop: typeof search.faccao === "string" ? search.faccao : undefined};
}

export function dispatchQuery(status: DeliveryStatus, order?: string, workshop?: string) {
 return {estado: status, ...(order ? {pedido: order} : {}), ...(workshop ? {faccao: workshop} : {})};
}

export function legacyDeliveriesPath(search: DriverSearch) {
 const filters = dispatchSearch(search);
 if (!filters) return driverPath;
 const query = new URLSearchParams(dispatchQuery(filters.status, filters.order, filters.workshop));
 if (typeof search.pagina === "string" && /^[1-9][0-9]*$/.test(search.pagina)) query.set("pagina", search.pagina);
 return `${driverPath}?${query}`;
}
