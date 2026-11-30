# Checkpoint de versionamento — 30/11/2026

## Escopo incluído

- Pedidos principais com vários componentes, cada componente com modelo, quantidade, acompanhamento e checklist próprios. Inclui RPCs idempotentes, migração, compatibilidade com pedidos legados, telas de cadastro/consulta e documentação.
- Registro explícito de distribuição histórica de produção, sem simular saída de materiais, checklist ou recolhimento. Inclui RPC/migração, consulta de histórico e carga autorizada de 6.500 peças para Itaitinga/Fundamental.
- Expedição com quantidade prevista de materiais opcional. Campo vazio/zero é aceito; OK registra conferência sem baixa quando não há quantidade. A migration `20261130120000_optional_shipment_material_quantities.sql` altera a constraint e as funções de banco sem reescrever migrations aplicadas.

## Estado de implantação

- `20261123125728_production_order_components.sql`: documentada como aplicada no BagSync em 23/11/2026.
- `20261124125026_historical_production_distributions.sql`: documentada como aplicada no BagSync em 24/11/2026.
- `20261130120000_optional_shipment_material_quantities.sql`: preparada neste checkpoint, ainda não aplicada. A correção da Expedição só funcionará integralmente no servidor após sua aplicação autorizada.
- Scripts em `supabase/demo/` preservam verificações e transações documentadas; o reset simula e desfaz as alterações por padrão.

## Validação registrada

- Para pedidos por componentes, `docs/pedidos-componentes.md` registra 84 testes Node, 12 suítes SQL locais, lint, build Webpack e revisão visual da interface.
- Para distribuições históricas, `docs/distribuicoes-historicas-20261124.md` registra a aplicação e as validações feitas com rollback.
- Neste checkpoint de versionamento foi executado `git diff --check`, sem erros. Testes e build não foram executados novamente nesta etapa.

## Arquivos de referência

- Regras e implementação: `docs/pedidos-componentes.md`, `docs/distribuicoes-historicas-20261124.md` e `docs/expedicao-compacta.md`.
- Migrações e cargas: `supabase/migrations/README.md` e os scripts versionados em `supabase/migrations/` e `supabase/demo/`.
- Mensagem sugerida para o commit: `feat: registra pedidos por componentes e flexibiliza expedicao`.
