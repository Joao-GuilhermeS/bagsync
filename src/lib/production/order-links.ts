export const ordersPath = "/painel/pedidos";

export function componentPath(orderId: string, componentId: string) {
 return `${ordersPath}/${orderId}/componentes/${componentId}`;
}
