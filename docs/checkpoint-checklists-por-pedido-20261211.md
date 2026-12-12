# Checkpoint — checklists por pedido

**Estado:** implementação local concluída em 11/12/2026; migration remota, commit/push e publicação ainda pendentes.

## Entregue no workspace

- Mantido o checklist de catálogo como padrão e criada a cópia editável por componente do pedido.
- Pedidos existentes recebem a cópia inicial; novos componentes recebem sua cópia via trigger.
- `/painel/modelos` lista pedidos e estados; a tela do pedido lista os componentes e permite acrescentá-los; cada componente tem editor de checklist para adicionar, editar, reordenar por posição e desativar itens, ou copiar o padrão.
- A Expedição usa os itens ativos da cópia por componente. A criação da remessa salva referência e snapshot próprios; edições posteriores não mudam remessas existentes nem movimentam estoque.
- O formulário de pedido encaminha para Modelos ao concluir e exige pelo menos um componente.
- Documentação atualizada em `docs/pedidos-componentes.md` e `docs/arquitetura.md`; suíte de isolamento adicionada em `supabase/tests/production_order_checklists.sql`.

## Validação e estado externo

- `node --test tests/*.test.mjs`: 87 aprovados (validado durante a retomada; executar novamente após os últimos ajustes).
- `npm run lint`: aprovado antes da última alteração de validação numérica; executar novamente.
- `npm run build`: compilação e geração de rotas concluídas depois do ajuste numérico.
- `node tmp/deadline-db/run.mjs`: migration compila e a suíte nova `production_order_checklists.sql` passa, inclusive isolamento entre dois pedidos e snapshot imutável. No total, 10 das 14 suítes passam; quatro suítes legadas ainda falham em cenários de API/permissões ou expectativas anteriores à mudança de emissão sem estoque: `checklists_remessas.sql`, `expedicao_entregas.sql`, `production_tracking.sql` e `shipment_checklist_submissions.sql` (a última inclui expectativa antiga de rejeitar “complete” em item de texto). Essas falhas precisam de revisão antes de afirmar validação SQL integral.
- A nova migration também corrige dois comportamentos observados na revisão: histórico de distribuição não aparece como checklist ativo; respostas pendentes sem quantidade positiva não liberam cartão ao motorista.
- Migration `20261211152615_production_order_checklists.sql` **não aplicada** ao Supabase. Não fazer deploy antes de aplicar a migration.
- Não houve commit, push ou publicação. `AGENTS.md` determina aprovação explícita antes de aplicar migrations remotas e publicação externa.

## Próximo passo

Executar verificações finais e revisar o diff. Em seguida, solicitar autorização explícita para aplicar a migration no projeto BagSync (`ppgeveafuhgoymtvvrya`) e publicar a versão validada; nunca usar o projeto `eedbrqevettzscrjnexx`.

## Continuação — pendências e complementos da rota

- Nova migration local `20261212023445_shipment_incomplete_complements.sql`: o estado da pendência fica ativo após a primeira entrega; um novo envio fica vinculado ao romaneio original e passa pelos estados `incompleto`, `em_rota` e `concluido`, com eventos de histórico. A confirmação do motorista aceita remessas atuais sem operação de estoque quando há quantidade positiva no checklist e atualiza o ciclo na mesma transação.
- `/painel/expedicao?estado=incompletos` mantém o pedido visível e distingue pendência aberta, complemento em rota e complemento entregue. “Preparar complemento” usa o saldo restante e bloqueia um segundo envio enquanto o atual estiver na rota. Cartões do motorista identificam “Complemento do Pedido …” e preservam a referência do romaneio inicial.
- Validação após essa etapa: `npx tsc --noEmit`, `npm run lint`, build Next e `node --test tests/*.test.mjs` (89/89) aprovados. A suíte SQL `shipment_incomplete_complements.sql` passou no harness local, cobrindo entrega parcial, permanência, vínculo, bloqueio de duplicidade e entrega final. O harness inteiro ainda apresenta quatro suítes antigas incompatíveis com a API atual (`checklists_remessas.sql`, `expedicao_entregas.sql`, `production_tracking.sql`, `shipment_checklist_submissions.sql`); 10 das 14 passam.
- A migration de checklists por componente e esta migration de complementos continuam sem aplicação remota. Não houve commit, push ou deploy.
