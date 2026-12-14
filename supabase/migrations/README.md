# Migrações

20261025200948_company_identity.sql aplicada no BagSync. Versão alinhada ao registro remoto; sem dados fictícios. Detalhes e validação em docs/implantacao.md e docs/desenvolvimento.md.

20261025202641_catalogos_producao.sql: facções, unidades, materiais, bolsas e composição; aplicada apenas no BagSync. Testes transacionais em ../tests/catalogos.sql. Não alterar migrações já aplicadas.

20261025204641_pedidos_movimentacoes.sql: pedidos, operações, movimentos, RPCs transacionais/idempotentes e views de saldo/progresso. Aplicada no BagSync; testes em ../tests/pedidos_movimentacoes.sql; contrato em docs/pedidos-estoque.md.

20261026074225_checklists_remessas.sql: aplicada permanentemente no BagSync após autorização. Checklist por modelo, remessa com previsão manual, entregas vinculadas ao estoque e pendências após estorno. Testes ../tests/checklists_remessas.sql aprovados antes e depois da aplicação, com rollback das fixtures. Contrato em docs/kits-remessas.md.

20261026074334_kit_delivery_reference_index.sql: aplicada no BagSync; índice composto de apoio à FK dos itens para a entrega. Aviso de FK sem índice resolvido.

20261026191246_checklist_response_types.sql: aplicada permanentemente no BagSync. Tipo checkbox/text por item do modelo e snapshot imutável nas remessas; legado sem tipo arbitrário. Arquivo antes preparado como 20261026181154 renomeado para alinhar ao histórico remoto, sem mudança do conteúdo.

20261026191312_shipment_checklist_submissions.sql: aplicada permanentemente no BagSync. Respostas/anotações imutáveis, RPC transacional e idempotente para concluir a saída, vínculo com estoque e RLS. Testes em ../tests/shipment_checklist_submissions.sql aprovados antes e depois, com rollback. Contrato em docs/controle-saida.md.

20261026194930_production_tracking_notes.sql: aplicada no BagSync; views SECURITY INVOKER de distribuição/acompanhamento, histórico paginado de leitura e observações imutáveis pelos três perfis via RPC autorizada. Gerada inicialmente como 20261026193914 e alinhada ao histórico remoto. Testes ../tests/production_tracking.sql aprovados antes e depois com rollback. Contrato em docs/tela-acompanhamento.md.

## Prazos — 29/10/2026
20261029140127_production_deadlines aplicada somente no BagSync com autorização. Prazo obrigatório em novas remessas, eventos de prorrogação e recolhimentos vinculados. Não reaplicar. Contrato e evidências: docs/prazos-producao.md.
20261123125728_production_order_components.sql: aplicada no BagSync em 23/11/2026 para o cadastro real solicitado de Itaitinga. Pedido principal com componentes independentes, inclusão posterior auditada/idempotente, compatibilidade com pedido legado e views de acompanhamento sob RLS. Suíte específica também aprovada no remoto com ROLLBACK. Contrato em docs/pedidos-componentes.md.

20261124125026_historical_production_distributions.sql: aplicada no BagSync em 24/11/2026. Saldo inicial histórico por remessa com data e origem explícitas, RPC restrita/idempotente e compatibilidade de recolhimentos. Sem movimentações de materiais; exclui saldo inicial do checklist/Expedição. Treze suítes locais e suíte específica remota aprovadas com ROLLBACK. Ver docs/distribuicoes-historicas-20261124.md.

20261130120000_optional_shipment_material_quantities.sql: aplicada no BagSync em 10/12/2026. Previsão de material vazia/zero e OK sem quantidade são permitidos na Expedição; itens de texto também completam o saldo restante ao confirmar OK. Ver docs/expedicao-compacta.md.

20261210165403_count_material_optional_dispatches.sql: aplicada no BagSync em 10/12/2026. Expedições com conferência salva contam como produção distribuída mesmo sem baixa opcional de estoque; complementos do kit incompleto mantêm a quantidade original, sem duplicar bolsas. Confirmado no projeto Supabase BagSync (ppgeveafuhgoymtvvrya).

20261210172037_exclude_shipment_from_planning.sql: aplicada no BagSync em 10/12/2026. Registra checklist e quantidades expedidas sem validar nem movimentar o estoque de insumos; os totais de pedidos e a conclusão por recolhimento continuam operacionais. Também adiciona retirada auditável da remessa ao planejamento central. Verificação no projeto: migração registrada, coluna excluded_at presente e função submit_shipment_checklist sem chamada a record_kit_delivery.

20261212120048_production_order_checklists.sql: aplicada no BagSync em 12/12/2026. Checklists editáveis por componente do pedido, com cópia inicial do padrão global e snapshot próprio nas remessas. Suíte `production_order_checklists.sql`.

20261212120111_shipment_incomplete_complements.sql: aplicada no BagSync em 12/12/2026. Mantém a pendência ativa após a primeira entrega, registra o vínculo e as etapas do complemento, bloqueia emissões simultâneas e libera confirmação de rota para respostas com quantidade positiva sem movimento de estoque. Ver `docs/expedicao-compacta.md` e `supabase/tests/shipment_incomplete_complements.sql`.
20261212205601_expedition_dispatch_without_stock_dependency.sql: aplicada no BagSync em 13/12/2026 pelo SQL Editor do projeto; versão confirmada em `supabase_migrations.schema_migrations`. Faz a produção distribuída depender de quantidade positiva no checklist, não da existência de saldo/operação de estoque.

20261213174215_manage_production_order_components.sql: aplicada no projeto BagSync (ppgeveafuhgoymtvvrya) em 13/12/2026 pelo SQL Editor e registrada em supabase_migrations.schema_migrations. Adiciona retirada lógica e auditada de componentes sem histórico, bloqueia novas remessas/operações/notas por IDs retirados e filtra os componentes ativos das views e seletores. Testes em `supabase/tests/production_order_component_archival.sql`.

20261214120000_delete_production_orders.sql: aplicada no projeto BagSync (`ppgeveafuhgoymtvvrya`) em 14/12/2026 pelo SQL Editor; versão confirmada em `supabase_migrations.schema_migrations`, função `delete_production_order(uuid,text)` validada com execução para `authenticated` e negada a `anon`. Exclusão transacional definitiva de pedido agrupado ou legado e seus históricos/movimentos de estoque, restrita a Gerente Logístico com permissão `pedidos` e confirmação pelo nome completo. Nenhum pedido real foi excluído durante a implantação. Teste local em `supabase/tests/delete_production_orders.sql`.

20261214131024_allow_excluded_shipment_deletion_unlink.sql: aplicada no BagSync em 14/12/2026. Corrige o bloqueio ao excluir pedido com remessa arquivada; a verificação remota confirmou a versão registrada, a limpeza exclusiva do vínculo entre romaneios e a permanência da trava para demais alterações no histórico arquivado.

20261214131457_delete_unreferenced_bag_model.sql: aplicada no BagSync em 14/12/2026. Adiciona exclusão transacional do modelo e dos templates globais de ficha técnica/checklist quando não houver pedidos, remessas ou movimentos de estoque vinculados; validação remota confirmou permissões restritas a `authenticated` e registro da versão.
