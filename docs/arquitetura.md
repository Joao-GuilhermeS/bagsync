# Arquitetura

## Atualização — Expedição e entregas (27/10/2026)

Expedição e entrega são etapas separadas: baixa transacional na emissão, confirmação imutável via RPC sem estoque. Rotas canônicas /painel/expedicao e /painel/entregas; aliases de remessas preservados. Contrato vigente em [Expedição e entregas](expedicao-entregas.md), que substitui descrições históricas divergentes abaixo.

## Controle de saída — atualização em 26/10/2026

Acompanhamento posterior: production_tracking e production_kit_distribution são views SECURITY INVOKER que agregam separadamente remessas, recebimentos e notas. Histórico consultado sob demanda por RPC de leitura STABLE/SECURITY INVOKER. Observações acrescentadas por RPC idempotente autorizada aos três perfis, sem abrir escrita direta ou conceder operações de estoque ao Gestor. [Contrato e testes](tela-acompanhamento.md).

O preenchimento de checklist usa ação de servidor autenticada → RPC submit_shipment_checklist → validação do snapshot/empresa/perfil → operação de entrega existente → respostas e movimento na mesma transação. Preenchimentos sem envio são registros independentes, sem operação de estoque fictícia. Históricos imutáveis separados de template e previsão. PDF gerado no servidor com fonte local, consulta sujeita a RLS e resposta privada/no-store. [Contrato e limites](controle-saida.md).

## Observada

- src/app/page.tsx: demonstração do scaffold.
- src/app/layout.tsx: layout, metadados padrão, idioma en e fontes Geist via next/font/google.
- src/app/globals.css: import Tailwind e estilos globais.
- public/: SVGs do scaffold.
- next.config.ts: cacheComponents, partialPrefetching e @tailwindcss/turbopack declarados; compatibilidade pendente.
- tsconfig.json: strict habilitado e alias @/* para src/*.
- ESLint e package-lock.json presentes.

## Direção definida

Next.js App Router, React e TypeScript; Tailwind e shadcn/ui; backend e autenticação Supabase; PostgreSQL relacional.
Integração Supabase, sessão, autorização, shadcn/ui e schema não implementados. Validar entradas e permissões no servidor; controles visuais não substituem autorização. Políticas RLS devem refletir regras aprovadas.

## Pendências

Confirmar modelo de empresas, vínculos, perfis, fluxos de autenticação, entidades, integrações, capacidade e hospedagem antes de detalhar módulos ou camadas.

## Atualização — requisitos recebidos

Multi-tenancy confirmado, sem filiais, usuário em uma empresa. Três perfis conforme regras-de-negocio.md. Base de autorização tipada iniciada, ainda sem rotas protegidas ou conexão Supabase. Modelo inicial e sequência em modelo-relacional.md e desenvolvimento.md substituem pendências já respondidas acima.

## Integração de autenticação implementada

Sessão Supabase SSR por cookies, renovação em src/proxy.ts, getUser no servidor e vínculo em company_users sob RLS. /painel impede acesso sem sessão; usuário sem vínculo vê acesso pendente. Bibliotecas oficiais fixadas em package.json. Interface PT-BR com Tailwind; shadcn/ui ainda não instalado. Sem cache compartilhado dos dados autenticados. Referência: https://supabase.com/docs/guides/getting-started/tutorials/with-nextjs.

## Telas de catálogos

/painel usa layout autenticado e navegação. /painel/cadastros/[catalog] permite somente quatro recursos conhecidos, com consultas SSR e paginação. Server Action aplica validação por campos permitidos, perfil e empresa da sessão antes de gravar sob RLS. Não há API privilegiada ou chave administrativa. [Contrato e verificações](telas-cadastros.md).

## Interface de produção/estoque

Server Components consultam views/tabelas sob sessão/RLS; numeric é selecionado como texto para preservar precisão. Server Action valida por perfil e envia RPC transacional, sem empresa/autor do formulário. Snapshot em memória e chave por intenção preservam retry enquanto o componente permanecer aberto. [Detalhes e limitações](telas-operacoes.md).

## Composição integrada

Nova rota /painel/cadastros/bolsas/[id]/composicao e Server Action usam a tabela bag_materials existente sob RLS. Chave completa em edição/exclusão, quantidade decimal em texto e perfil validado no servidor. Sem alteração estrutural, consumo automático ou snapshot por pedido. [Validação](composicao-bolsas.md).

## Checklists por componente do pedido

O catálogo global `bag_checklist_items` serve como padrão. `production_order_checklist_items` mantém uma cópia independente para cada `production_orders` (componente), criada para registros existentes na migration e por trigger nos novos. Edições autorizadas são limitadas à própria empresa e ao Gerente Logístico com permissão de cadastros. A Expedição consulta essa cópia, valida itens ativos configurados e grava em `shipment_kit_items` tanto o snapshot legível quanto a referência do item copiado. Assim, editar o checklist de um pedido não afeta outro pedido nem uma remessa já criada. Migration `20261211152615_production_order_checklists.sql` preparada localmente; aplicação remota e publicação aguardam aprovação explícita conforme AGENTS.md. Teste transacional de isolamento em `supabase/tests/production_order_checklists.sql`.

## Exportações integradas

Downloads Node via Route Handlers com Auth/vínculo validados, sem cache compartilhado e sem service_role. RPC SECURITY INVOKER reúne um snapshot sob RLS; quantidade textual e CSV protegido contra fórmulas. PDFKit com fontes locais licenciadas e tracing explícito. Limites técnicos evitam truncamento silencioso. [Contrato e QA](exportacoes.md).

## Administração de acessos — banco e Edge aplicados em 31/10/2026

Contexto autenticado consulta permissões efetivas no banco; navegação, páginas, Server Actions, RPCs e RLS aplicam as restrições. Principal identificada por UUID/empresa. Limites de uso e concessão são independentes, com prevenção de escalada administrativa. Criação direta passa pela Edge Function create-account, única camada que usa chave administrativa do runtime para Auth Admin. Finalização empresarial transacional e recuperação idempotente compensam a ausência de transação única entre Auth e banco. Não há chave privilegiada no Next.js. [Contrato e estado da implantação](administracao-acessos.md).
