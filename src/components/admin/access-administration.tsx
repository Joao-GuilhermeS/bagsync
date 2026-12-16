import type {AccessContext,Role} from "@/lib/auth/authorization";
import {roleLabels} from "@/lib/auth/features";
import {roles} from "@/lib/auth/authorization";
import type {AccessAdministration} from "@/lib/auth/admin-validation";
import {PageHeader} from "@/components/ui/page-header";
import {Badge} from "@/components/ui/badge";
import {ConsultationRows} from "@/components/ui/consultation-rows";
import {DropdownMenu} from "@/components/ui/dropdown-menu";
import {AccountForm,RoleLimitForm,AccessDrawer} from "@/app/painel/administracao/forms";
export type AdministrationKeys={create:string;limits:Record<Role,string>;users:Record<string,string>};
export function AdministrationView({access,data,keys}:{access:AccessContext;data:AccessAdministration;keys:AdministrationKeys}){
 return <section className="min-w-0 space-y-4"><PageHeader title="Contas e permissões" description={access.isPrimary?"Defina os limites de cada perfil e acompanhe os acessos da empresa.":"Crie e administre acessos dentro dos limites definidos pela conta principal."} actions={<AccessDrawer title="Criar conta de acesso" trigger="Nova conta" description="Cadastre a senha inicial e escolha as funcionalidades disponíveis."><AccountForm limits={data.limits} grantable={data.grantable} requestKey={keys.create}/></AccessDrawer>}/>
 {!access.isPrimary&&!data.grantable.length&&<p className="rounded-xl border bg-amber-50 p-3 text-sm">A conta principal ainda não liberou funcionalidades para você conceder. Solicite a definição desse limite antes de criar acessos operacionais.</p>}
 {access.isPrimary&&<section className="rounded-xl border bg-white p-4 shadow-sm"><h2 className="text-sm font-semibold">Limites por perfil · Conta principal</h2><p className="mt-1 text-xs text-slate-500">Somente esta conta altera os limites. As demais só concedem as funcionalidades que você permitir para cada perfil.</p><div className="mt-3 grid gap-3 sm:grid-cols-3">{roles.map(role=><div key={role} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"><div><h3 className="text-sm font-medium">{roleLabels[role]}</h3><p className="mt-1 text-xs text-slate-500">{data.limits[role].length} funcionalidades</p></div><AccessDrawer title={`Limites: ${roleLabels[role]}`} trigger="Configurar" variant="secondary"><RoleLimitForm role={role} permissions={data.limits[role]} grants={data.grants[role]} requestKey={keys.limits[role]}/></AccessDrawer></div>)}</div></section>}
 <ConsultationRows label="Contas da empresa" empty="Nenhuma conta nesta página."
  fields={[{label:"Usuário / E-mail",kind:"primary"},{label:"Perfil"},{label:"Acesso"},{label:"Funcionalidades"},{label:"Ações",kind:"actions"}]}
  items={data.users.map(account=>{
   const canEdit=!account.primary&&account.id!==access.userId&&account.permissions.every(feature=>data.grantable.includes(feature));
   return {id:account.id,cells:[
    <><p className="font-semibold">{account.name}</p><p className="mt-1 text-xs text-text-secondary">{account.email}</p></>,
    roleLabels[account.role],
    <><Badge tone={account.active?"success":"neutral"}>{account.primary?"Principal protegida":account.active?"Ativo":"Bloqueado"}</Badge>
     {!canEdit&&!account.primary&&<p className="mt-1 text-xs text-text-secondary">{account.id===access.userId?"Sua conta":"Fora do seu limite"}</p>}</>,
    `${account.permissions.length} permitidas`,
    canEdit&&<DropdownMenu label={`Ações de ${account.name}`}>
     <AccessDrawer title={`Acesso: ${account.name}`} trigger="Editar acesso" variant="secondary">
      <AccountForm account={account} limits={data.limits} grantable={data.grantable} requestKey={keys.users[account.id]}/>
     </AccessDrawer>
    </DropdownMenu>,
   ]};
  })}/>
 <section className="rounded-xl border bg-white p-4"><h2 className="text-sm font-semibold">Alterações recentes</h2><p className="mt-1 text-xs text-slate-500">Últimos 20 eventos. Senhas não são registradas no histórico.</p><ul className="mt-3 divide-y">{data.events.map((event,index)=><li key={index} className="flex flex-wrap justify-between gap-2 py-2 text-xs"><span>{event.operation==="criacao"?"Conta criada":event.operation==="limite"?"Limite de perfil alterado":"Acesso atualizado"}</span><span className="text-slate-500">{new Date(event.created_at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</span></li>)}</ul>{!data.events.length&&<p className="mt-3 text-xs text-slate-500">Nenhuma alteração registrada.</p>}</section>
 </section>;
}
