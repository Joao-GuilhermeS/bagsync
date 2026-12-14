# Pedidos com componentes — 23/11/2026

## Requisitos confirmados e aceite

O pedido de uma prefeitura, por exemplo Itaitinga, pode reunir bolsa fundamental, bolsa infantil e estojo. Cada componente tem quantidade prevista, distribuição, recolhimentos parciais, saldo e checklist próprios. O responsável confirmou essas duas regras explicitamente. Componentes podem ser acrescentados depois de o pedido ter sido cadastrado e sua produção iniciada, preservando os lançamentos anteriores. Os indicadores devem aparecer em Acompanhar pedido.

Esta regra substitui a limitação comercial de um único modelo por pedido. O nome da prefeitura identifica o pedido principal; os modelos/fichas técnicas identificam os produtos dos componentes. O município físico de uma facção continua sendo endereço. Não há novo cadastro de municípios, vendas ou contratos.

## Funcionamento

1. Cadastrar os modelos/fichas técnicas dos produtos. O checklist de cada modelo pode ser configurado antes ou depois da criação do pedido.
2. Criar pedido com nome e uma ou mais linhas: nome do componente, modelo/ficha técnica, quantidade inteira positiva.
   O seletor mostra todos os modelos cadastrados da empresa. Criar o pedido/componente não depende do checklist nem movimenta o estoque. Cada checklist continua associado ao seu modelo e deve ser configurado antes de preparar expedições daquele componente; conferências sem saída física seguem as regras próprias de checklist/remessa.
3. A listagem mostra o pedido principal uma vez, seus componentes e o total de peças.
4. Acompanhar pedido mostra por componente: previsto, distribuído na primeira conferência emitida, recolhido, diferença para o previsto e situação. Uma conferência conta mesmo quando não há baixa física de insumos. Excedente fica sinalizado na linha, sem compensar a pendência de outro produto.
5. Adicionar componente abre o mesmo formulário no pedido existente. Acréscimo é transacional, auditado por lote e idempotente. Não modifica previsão de componentes antigos, remessas ou estoque.
6. A aba Modelos mostra cada pedido e seus componentes, com o estado de configuração dos checklists. Ao criar um componente, o checklist global do modelo é copiado para uma lista editável exclusiva daquele componente. A cópia pode ser ajustada sem alterar o modelo padrão nem outros pedidos. Componentes antigos recebem uma cópia inicial na migração; componentes sem itens podem copiar o padrão ou montar uma lista própria. A Expedição mostra somente componentes com pelo menos um item ativo e todos os itens ativos com tipo de resposta configurado. Cada remessa grava um snapshot da lista e mantém os itens mesmo após edições posteriores.
7. Pedidos antigos continuam consultáveis. Acrescentar componentes a um pedido antigo cria seu agrupamento e mantém o componente original, IDs, previsão e todo o histórico. Não há migração destrutiva nem agrupamento inferido de pedidos diferentes.

8. Em Acompanhar pedido e em Modelos há acesso explícito a Gerenciar modelos e checklists. O gerente pode acrescentar modelos ao pedido, editar o checklist individual de cada componente e retirar da composição um componente ainda sem remessas, operações ou observações. A retirada é lógica e auditada; não apaga a linha. Se já houver histórico, a operação é recusada. O nome pode ser usado de novo para um componente novo depois da retirada.
9. Modelos retirados deixam de aparecer em novas expedições, distribuição/produção ativa e recolhimentos. Tentativas por ID antigo também são bloqueadas no banco. As remessas existentes permanecem com seus snapshots originais. Alterações de checklist valem para novas remessas e não reescrevem romaneios já emitidos.
10. Na tela **Pedidos de produção**, Gerente Logístico com permissão `pedidos` pode excluir definitivamente um pedido principal (inclusive todos os componentes) ou um pedido legado. A confirmação exige digitar o nome completo. A transação remove checklists, lotes de componentes, notas, romaneios, conferências, pendências e complementos, entregas/recolhimentos, operações, estornos e movimentos de estoque vinculados. Ao remover os movimentos, os saldos derivados são recalculados. Não há recuperação depois da confirmação; a lista e o formulário alertam sobre o efeito antes da exclusão. Uma tentativa repetida após resposta perdida é segura e não repete a exclusão.

Não há encerramento automático: uma linha permanece pendente enquanto o número real de bolsas recolhidas não atender o previsto. A tela informa quantas bolsas faltam; o usuário registra o retorno explícito no histórico do componente. O saldo físico de insumos não bloqueia a conferência nem a distribuição nesta etapa. Total de peças soma produtos contáveis; não é conversão de unidades de insumos.

## Banco e segurança

- `production_order_groups`: pedido principal, empresa, nome, chave/payload inicial, autor e data.
- `production_orders`: unidade operacional existente passa a aceitar group_id e component_name. FK composta impede cruzar empresas; nome do componente é único no grupo, sem diferenciar maiúsculas ou espaços externos.
- `production_component_batches`: registro de cada inclusão, com chave, payload, autor e data. Sem edição/exclusão pelo aplicativo.
- RPCs `create_production_group` e `add_production_components`: identidade e empresa derivadas da sessão, Gerente Logístico com permissão pedidos, lock por empresa, validação de modelos e rollback integral em falhas. Mesmo pedido suporta várias facções por componente.
- `production_component_progress` e `production_order_overview`: views security_invoker, respeitando RLS; sem duplicar quantidades nas junções.
- Leitura da própria empresa pelos perfis existentes. Escrita direta negada. RPCs SECURITY DEFINER com search_path vazio, grants somente authenticated e verificações internas.
- A API antiga create_production_order permanece compatível; não reconstruímos o razão de estoque nem mudamos migrations aplicadas.
- `production_order_checklist_items` relaciona cada componente aos seus itens editáveis; `source_template_item_id` registra apenas de qual item padrão a cópia partiu. `create_shipment_kit` lê exclusivamente essa lista por componente e grava seu ID na remessa; respostas e baixas continuam seguindo as RPCs existentes.
- `production_orders.archived_at`, `archived_by` e `archive_request_key` guardam retirada lógica de componentes sem histórico. `archive_production_component` exige Gerente Logístico com permissão `pedidos`, serializa pela empresa, valida que não haja remessas/operações/notas e é idempotente. Triggers bloqueiam novas remessas, operações e notas para componentes retirados. A view de acompanhamento de pedidos e os seletores operacionais incluem apenas componentes ativos.

## Implantação e validação

Migration original `20261123125728_production_order_components.sql`, aplicada no BagSync em 23/11/2026. A extensão de gerenciamento `20261213174215_manage_production_order_components.sql` foi aplicada no BagSync em 13/12/2026. A exclusão definitiva está versionada em `20261214120000_delete_production_orders.sql` e foi aplicada no BagSync em 14/12/2026; a correção `20261214131024_allow_excluded_shipment_deletion_unlink.sql` também está aplicada, permitindo excluir pedidos com remessas arquivadas sem liberar edição normal do histórico. A migração `20261214131457_delete_unreferenced_bag_model.sql` remove modelos e seus templates quando não houver referência operacional. A interface é publicada no projeto Vercel `bagsync-rl` via `main`.

`supabase/tests/delete_production_orders.sql` valida, com rollback, a exclusão de pedido agrupado e legado, recusa de nome incorreto, limpeza de históricos e estoque, preservação de pedidos não relacionados, repetição segura e bloqueio de perfil sem permissão. Não usar pedido real para teste destrutivo.

Validação local concluída:

- `node tmp/deadline-db/run.mjs`: 16 migrations e 12 suítes SQL aprovadas em banco PGlite isolado. A suíte nova usa identidade e empresa transacionais próprias, sem alterar principal real. Cobre criação/replay, chave divergente, duplicidade, inclusão posterior à distribuição/recolhimento, atomicidade, saldo por componente, estorno, pedido legado, leitura/RLS entre empresas, modelo forjado de outra empresa, escrita direta negada, Gestor/Motorista/gerente sem permissão e anônimo.
- `node --test tests/*.test.mjs`: 84 testes aprovados, incluindo quatro novos de payload/precisão/duplicidade/limites de componentes.
- Lint e build webpack aprovados (40 páginas).
- Playwright em prévia isolada dos componentes reais: tabela e formulário revisados em 1440×900 e 375×812; abertura do painel, seleção do modelo, inclusão e remoção de linhas preservando a linha restante, Escape e ausência de overflow da página aprovados. A seleção duplicada no primeiro roteiro de teste foi corrigida para escopo do dialog; não foi falha da aplicação.
- Prévia com dados apenas em memória e ações de gravação substituídas por stub local, sem sessão, Auth ou escrita remota. Não equivale a aceite autenticado integrado ao Supabase. Capturas locais em output/playwright/order-components-*.png, ignoradas pelo Git.

Validação remota posterior: suíte order_components.sql aprovada com ROLLBACK e sem resíduos na empresa real. Em seguida foi cadastrado o pedido real de Itaitinga, por solicitação específica do responsável; ver docs/cadastro-itaitinga-20261123.md. Sem dados demonstrativos permanentes, commit, push ou deploy.
