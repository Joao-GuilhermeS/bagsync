import {hasFeature} from "@/lib/auth/features";
import {Suspense} from "react";
import {randomUUID} from "node:crypto";
import Link from "next/link";
import {workspace, configuredBagOptions} from "@/lib/operations/data";
import {PageHeader} from "@/components/ui/page-header";
import {PageSkeleton} from "@/components/ui/skeleton";
import {OrderComponentsForm} from "../order-components-form";

async function NewOrder() {
  const {access,client}=await workspace();
  if(!hasFeature(access,"pedidos"))return <section><PageHeader title="Novo pedido de produção" description="Criação de pedidos restrita ao perfil responsável."/><p>Somente o Gerente Logístico pode criar pedidos.</p><Link href="/painel/pedidos" className="btn-secondary mt-4">Consultar pedidos</Link></section>;
  const models=await configuredBagOptions(client,access.companyId);
  return <section><PageHeader title="Novo pedido de produção" description="Organize os produtos do pedido e informe a quantidade de cada componente." actions={<Link href="/painel/pedidos" className="btn-secondary">Voltar aos pedidos</Link>}/><div className="surface max-w-4xl p-5 sm:p-6"><OrderComponentsForm requestKey={randomUUID()} models={models}/></div></section>;
}

export default function NewOrderPage() {
  return <Suspense fallback={<PageSkeleton label="Carregando novo pedido…" variant="form"/>}><NewOrder/></Suspense>;
}
