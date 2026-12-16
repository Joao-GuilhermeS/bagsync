import Link from "next/link";
import {allowedPath} from "@/lib/auth/features";
import type {Role,AccessContext} from "@/lib/auth/authorization";
import type {DashboardData} from "@/lib/dashboard";
import {formatQuantity} from "@/lib/operations/validation";
import {Icon,type IconName} from "../ui/icon";
import {Badge} from "../ui/badge";
export function DashboardWidgets({data,role,models,access}:{data:DashboardData;role:Role;models:{id:string}[];access?:AccessContext}) {
 const ids=new Set(models.map(model=>model.id));const alerts=data.alerts.filter(alert=>ids.has(alert.bag_id));
 const shortcuts:{label:string;href:string;icon:IconName}[]=role==="gerente_logistico"?[
  {label:"Nova Remessa",href:"/painel/expedicao/nova",icon:"box"},{label:"Registrar Recolhimento",href:"/painel/entregador?operacao=recolhimentos",icon:"truck"},{label:"Cadastrar Modelo",href:"/painel/cadastros/bolsas",icon:"plus"},
 ]:role==="motorista"?[
  {label:"Confirmar entrega",href:"/painel/entregador",icon:"truck"},{label:"Registrar Recolhimento",href:"/painel/entregador?operacao=recolhimentos",icon:"bag"},{label:"Consultar modelos",href:"/painel/cadastros/bolsas",icon:"layers"},
 ]:[{label:"Consultar produção",href:"/painel/pedidos",icon:"chart"},{label:"Consultar prazos",href:"/painel/prazos",icon:"orders"},{label:"Relatórios",href:"/painel/exportacoes",icon:"file"}];
 return <div className="grid items-stretch gap-4 lg:grid-cols-3">
  <section className="min-w-0 rounded-xl border bg-white p-4 shadow-sm"><h2 className="mb-2 text-sm font-semibold">Acesso Rápido</h2><div>{shortcuts.filter(item=>!access||allowedPath(access,item.href)).map(item=><AllowedLink access={access} key={item.href} href={item.href} className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-xs text-slate-600 transition-colors hover:bg-mint"><Icon name={item.icon} className="size-4 shrink-0 text-olive"/>{item.label}<Icon name="chevron" className="ml-auto size-3"/></AllowedLink>)}</div></section>
  <section className="min-w-0 rounded-xl border bg-white p-4 shadow-sm"><div className="mb-2 flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Alertas & Pendências</h2><AllowedLink access={access} className="inline-flex min-h-6 items-center text-xs text-olive underline" href="/painel/prazos">Ver prazos</AllowedLink></div><ul className="space-y-1">{([{kind:"atrasado",label:"remessa(s) atrasada(s)",href:"/painel/prazos",tone:"danger"},{kind:"a_vencer",label:"remessa(s) perto do prazo",href:"/painel/prazos",tone:"pending"},{kind:"incompleto",label:"kit(s) incompleto(s)",href:"/painel/expedicao",tone:"pending"},{kind:"sem_prazo",label:"remessa(s) sem prazo definido",href:"/painel/prazos",tone:"neutral"}] as const).map(item=>{const count=alerts.filter(alert=>alert.kind===item.kind).length;return count>0?<li key={item.kind}><AllowedLink access={access} href={item.href} className="flex min-h-6 items-center gap-2 rounded-lg px-1 text-xs text-slate-600 hover:bg-slate-50"><Badge tone={item.tone}>{count}</Badge>{item.label}</AllowedLink></li>:null;})}</ul>{!alerts.length&&<p className="py-5 text-xs text-slate-500">Nenhuma pendência nos modelos filtrados.</p>}</section>
  <section className="min-w-0 rounded-xl border bg-white p-4 shadow-sm"><div className="mb-2 flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Recolhimentos Recentes</h2><AllowedLink access={access} href="/painel/movimentacoes" className="inline-flex min-h-6 items-center text-xs text-olive underline">Ver todos</AllowedLink></div><p className="mb-1 text-[10px] text-slate-500">Últimos registros da empresa</p>{data.recent.length?<ul aria-label="Últimos três recolhimentos da empresa" className="divide-y">
   {data.recent.slice(0,3).map(event=><li key={event.id} className="space-y-1.5 py-2 text-xs">
    <div className="flex flex-wrap items-baseline justify-between gap-x-2"><strong className="min-w-0 [overflow-wrap:anywhere]" title={`${event.order} · ${event.workshop}`}>{event.model}</strong>
     <span className="font-semibold tabular-nums [overflow-wrap:anywhere]">{formatQuantity(event.quantity)}</span>
    </div><div className="flex flex-wrap items-center justify-between gap-2 text-text-secondary">
     <time dateTime={event.date}>{new Date(event.date).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit"})}</time>
     <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${event.reversed?"bg-rose-50 text-rose-800":"bg-mint text-olive"}`}>{event.reversed?"Estornado":"Recolhido"}</span>
    </div></li>)}</ul>:<p className="py-5 text-xs text-slate-500">Nenhum recolhimento registrado.</p>}</section>
 </div>;
}

function AllowedLink({access,href,className,children}:{access?:AccessContext;href:string;className?:string;children:React.ReactNode}){return access&&!allowedPath(access,href)?<span className={className}>{children}</span>:<Link href={href} className={className}>{children}</Link>;}
