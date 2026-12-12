export function complementRouteLabel(order:string):string{
 const name=order.trim();
 return `Complemento do ${/^pedido(?:\s|#|$)/i.test(name)?name:`Pedido ${name||"sem identificação"}`}`;
}
