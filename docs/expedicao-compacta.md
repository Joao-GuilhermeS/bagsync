# Expedição compacta e revisão de kits

## Objetivo e critérios de aceite

Listar remessas em tabela compacta com busca, filtros contados e 12 registros por página; conferir materiais por quantidade direta e botão OK; sinalizar e corrigir alertas manuais sem ocultar faltas reais ou baixar estoque duas vezes. Padronizar a lista técnica do modelo e preservar os tipos checkbox/texto, unidades predefinidas, snapshots, permissões e histórico.

## Interface

- `/painel/expedicao`: colunas modelo/facção, status de logística e kit, quantidade/data, progresso quantitativo e ações Checklist, Romaneio e Histórico. PDF somente após emissão; ausência é informada, sem botão inoperante.
- Pills Todas, Pendentes, Em Trânsito, Kits Incompletos e Entregues. Contadores respeitam busca e escopo pedido/facção. Incompleto pode coexistir com entregue/em trânsito. Busca e status precedem paginação local de 12, sem truncar as consultas existentes por empresa.
- Checklist compartilhado em criação e complemento: linhas com material/unidade, previsão opcional na criação, quantidade a enviar agora e OK. Sem botão separado de parcial. Digitar quantidade seleciona envio parcial; clicar no botão da linha confirma essa quantidade sem substituí-la pelo saldo previsto. OK sem quantidade registra a conferência com o saldo restante calculado no servidor; zero continua pendente. Os valores ficam no histórico do checklist sem baixar materiais do estoque.
- Complemento não edita lançamentos passados: envia novas quantidades; correções de movimentos existentes continuam por estorno. Previsões históricas não são reescritas.
- Cadastro técnico do modelo usa tabela compacta com material/unidade, tipo, posição, ativo e edição em gaveta. `/painel/modelos` apresenta pedidos e checklists independentes por componente; o catálogo de bolsas permanece como padrão reutilizável. O histórico e os snapshots da remessa são preservados.

## Alerta manual — regra confirmada

O responsável confirmou que o alerta manual pode existir mesmo com todas as quantidades enviadas. Kit Completo exige simultaneamente itens existentes, nenhuma falta quantitativa e nenhum alerta manual ativo. Marcar como Corrigido remove o alerta, mas não elimina faltas, não confirma entrega e não movimenta estoque por si só.

Gerente Logístico marca/desmarca no formulário. Uma remessa com falta quantitativa já aparece em Kits Incompletos sem depender do toggle. Progresso mede itens atendidos quantitativamente: pode mostrar 100% e ainda exigir revisão manual, identificada na linha.

## Complementos e rota

Ao marcar uma saída como incompleta, `shipment_kit_complements` mantém o pedido na aba Incompletos após a confirmação da primeira entrega. A ação Preparar complemento usa os saldos restantes do checklist. A nova submissão é vinculada ao romaneio inicial, registrada como `complemento` e enviada como outro cartão da rota, com o rótulo “Complemento do Pedido …”. Um complemento em rota bloqueia uma segunda emissão até o motorista confirmar a entrega. Depois da confirmação, o estado vira `concluido` quando todos os itens foram atendidos e o alerta manual foi retirado; se restarem quantidades, volta para Incompleto para uma nova viagem. Eventos preservam as transições e os snapshots.

Confirmação de rota aceita tanto remessas legadas com operação de estoque quanto as atuais, que gravam quantidades de checklist sem criar movimentos de insumo. Respostas pendentes ou sem quantidade positiva não liberam cartões ao motorista.

## Banco e segurança

Migration nova `20261029194628_shipment_kit_manual_review.sql`:

- `shipment_kit_review_events`: eventos imutáveis com empresa, remessa, chave única por empresa, flag, observações, autor, data e sequência de ordenação. FK composta garante empresa/remessa coerentes. RLS permite leitura somente na empresa da sessão; sem escrita direta dos perfis.
- `set_shipment_kit_review`: somente Gerente Logístico, empresa/autor da sessão, bloqueio transacional existente da empresa e replay validando o mesmo payload. Nenhum movimento de estoque.
- `submit_shipment_checklist_review`: wrapper transacional de conferência/baixa e evento de revisão. Falha no evento reverte a conferência; replay não duplica movimento nem evento. APIs anteriores preservadas, sem sobrescrever o alerta manual.
- `shipment_kit_status`: mantém mesmas colunas e SECURITY INVOKER; estado quantitativo combinado com último alerta. Eventos antigos não são inventados. Dashboard e consultas que já usam a view passam a enxergar o alerta.
- Histórico da remessa apresenta últimas 25 revisões, com total explícito, notas e datas. Autor permanece auditável no banco.

Nova remessa continua usando duas transações distintas (criação e emissão). Salvar previsão e sua marcação também são chamadas distintas: a previsão pode persistir se a marcação falhar. Repetir usa as chaves e corpo originais; retenção apenas em memória, sem promessa offline.

## Implantação

A migration precisa estar aplicada antes de usar os novos formulários/RPCs. Não reexecutar ou alterar migrations anteriores. Aplicação remota depende de autorização específica; estado e resultados finais são registrados no checkpoint. Sem dependências novas, credenciais alteradas ou acesso ao projeto antigo.

## Validação e aplicação — 29/10/2026

- `npm run lint`, TypeScript e build Webpack final aprovados (38 páginas). Uma checagem isolada de tipos executada junto do build encontrou arquivos temporários `.next/types` ausentes; repetida sequencialmente após o build, passou.
- `node --test tests/*.test.mjs`: 73 testes aprovados.
- `node tmp/deadline-db/run.mjs`: todas as migrations e dez suítes SQL locais aprovadas.
- Suíte `shipment_kit_manual_review.sql` aprovada também no BagSync remoto em BEGIN/ROLLBACK: permissões de gerente/motorista/gestor/anônimo, isolamento entre empresas, replay, payload divergente, atomicidade e nenhuma baixa ao apenas corrigir o alerta.
- Migration aplicada com autorização explícita no projeto ppgeveafuhgoymtvvrya. Nome local alinhado à versão registrada pelo Supabase: 20261029194628_shipment_kit_manual_review.sql (arquivo proposto originalmente com horário 192344). Nenhuma migration anterior foi reescrita.
- Verificação posterior: RLS ativa, view SECURITY INVOKER, nenhum evento/material/empresa de teste restante e perfil gerente preservado.
- `node tests/http-access.mjs`: login 200, 35 rotas protegidas, quatro arquivos e histórico negados sem sessão.
- Playwright/Edge em prévia isolada: filtros e busca, vazio, parcial direto, OK, zero pendente, alerta/corrigido, edição do tipo em gaveta, Escape, etapas de criação e ausência de overflow horizontal em 375×812. Desktop inspecionado em 1366×768. Preview usa snapshots existentes e não grava; a marcação manual ativa foi simulada apenas como estado de UI para testar o botão Corrigido.
- Inspeção visual encontrou herança indevida de alinhamento à direita na gaveta da tabela; corrigida explicitamente para esquerda no FormDrawer compartilhado.
- `git diff --check` sem erros. Sem dependências novas, commit, push ou publicação de frontend.

Limites: não foi feita emissão ou marcação manual persistente pela interface autenticada. O PDF usa a emissão existente e os testes de PDF da suíte Node; não foi gerado romaneio de negócio novo. A tabela comporta 12 registros por página; quantidade visível sem rolar depende da altura da tela e conteúdo, sem altura forçada ou corte de dados.

Verificação final adicional: OK sem saldo fica desabilitado; com saldo positivo é habilitado. Gaveta alinhada à esquerda e Escape validados no navegador. Consulta autenticada remota retornou cinco kits visíveis da RL Bolsas e zero de outras empresas.

## Quantidade de material opcional — 30/11/2026
Previsões de material em novas remessas podem ficar vazias ou ser zero enquanto o estoque não estiver em uso. OK fica disponível sem previsão e grava a conferência mesmo quando a quantidade é zero. Quantidade de bolsas do kit, pedido, facção e prazo continuam obrigatórios. Migration `20261130120000_optional_shipment_material_quantities.sql` aplicada no BagSync em 10/12/2026.

## Quantidade por bolsa no checklist — 16/12/2026
O item do checklist guarda quantidade unitária por bolsa/unidade. Na criação da remessa, o navegador recalcula a previsão como quantidade unitária × bolsas do kit; o botão OK exibe o total e confirma esse valor. O servidor recalcula e grava o resultado em `shipment_kit_items.expected_quantity`. Itens sem OK preservam sua quantidade pendente exata e a RPC registra automaticamente o estado de kit incompleto, que alimenta a aba Incompletos e o fluxo de complementos. O PDF do romaneio usa as quantidades do snapshot e da conferência, sem multiplicar novamente nem alterar históricos.

## Estoque isolado e saída do planejamento — 10/12/2026
As quantidades conferidas contam como distribuição operacional e não criam movimentos de estoque de insumos. O saldo físico de materiais fica fora desta etapa; a conferência emitida inicia o acompanhamento do pedido. Pedidos em aberto informam quantas bolsas ainda faltam para completar o previsto, e o retorno precisa ser registrado com a quantidade efetivamente recolhida.

A mensagem de sucesso e o histórico consultam `shipment_dispatches`, não `operation_id`: quantidade positiva libera romaneio à rota mesmo sem movimento de estoque. Checklist sem quantidades positivas permanece apenas no histórico e não inicia a distribuição do pedido.

Gerente Logístico pode retirar uma remessa do planejamento central. A ação é uma exclusão lógica com autor, data, chave idempotente e observação opcional. Ela remove a remessa dos totais, prazos, motorista e listas operacionais; registros e movimentos do razão permanecem consultáveis. A migration `20261210172037_exclude_shipment_from_planning.sql` implementa a regra e precisa ser aplicada antes da publicação do código.
