# Checkpoint — checklists por pedido

**Estado:** implementação e migrações aplicadas no BagSync em 12/12/2026. Commit local `8ecbf24`; push e publicação da aplicação ainda pendentes.

## Entregue no workspace

- Mantido o checklist de catálogo como padrão e criada a cópia editável por componente do pedido.
- Pedidos existentes recebem a cópia inicial; novos componentes recebem sua cópia via trigger.
- `/painel/modelos` lista pedidos e estados; a tela do pedido lista os componentes e permite acrescentá-los; cada componente tem editor de checklist para adicionar, editar, reordenar por posição e desativar itens, ou copiar o padrão.
- A Expedição usa os itens ativos da cópia por componente. A criação da remessa salva referência e snapshot próprios; edições posteriores não mudam remessas existentes nem movimentam estoque.
- O formulário de pedido encaminha para Modelos ao concluir e exige pelo menos um componente.
- Documentação atualizada em `docs/pedidos-componentes.md` e `docs/arquitetura.md`; suíte de isolamento adicionada em `supabase/tests/production_order_checklists.sql`.

## Validação e estado externo

- `npx tsc --noEmit`, `npm run lint`, `npm run build` e `node --test tests/*.test.mjs`: aprovados na validação final; 89/89 testes Node.
- `node tmp/deadline-db/run.mjs`: as duas migrações compilam e suas suítes específicas passam. No total, 11 das 15 suítes SQL passam; quatro suítes legadas falham em cenários de API/permissões ou expectativas anteriores à mudança de emissão sem estoque: `checklists_remessas.sql`, `expedicao_entregas.sql`, `production_tracking.sql` e `shipment_checklist_submissions.sql`.
- A nova migration também corrige dois comportamentos observados na revisão: histórico de distribuição não aparece como checklist ativo; respostas pendentes sem quantidade positiva não liberam cartão ao motorista.
- Migrações aplicadas no projeto BagSync (`ppgeveafuhgoymtvvrya`): `20261212120048_production_order_checklists` e `20261212120111_shipment_incomplete_complements`.
- Commit local `8ecbf24`; não houve push nem publicação da aplicação.

## Próximo passo

Alinhar os timestamps dos arquivos de migração locais ao histórico remoto e validar o diff. Fazer push/publicação somente com autorização; nunca usar o projeto `eedbrqevettzscrjnexx`.

## Continuação — pendências e complementos da rota

- Migration `20261212120111_shipment_incomplete_complements.sql` aplicada no BagSync: o estado da pendência fica ativo após a primeira entrega; um novo envio fica vinculado ao romaneio original e passa pelos estados `incompleto`, `em_rota` e `concluido`, com eventos de histórico. A confirmação do motorista aceita remessas atuais sem operação de estoque quando há quantidade positiva no checklist e atualiza o ciclo na mesma transação.
- `/painel/expedicao?estado=incompletos` mantém o pedido visível e distingue pendência aberta, complemento em rota e complemento entregue. “Preparar complemento” usa o saldo restante e bloqueia um segundo envio enquanto o atual estiver na rota. Cartões do motorista identificam “Complemento do Pedido …” e preservam a referência do romaneio inicial.
- Validação após essa etapa: `npx tsc --noEmit`, `npm run lint`, build Next e `node --test tests/*.test.mjs` (89/89) aprovados. A suíte SQL `shipment_incomplete_complements.sql` passou no harness local, cobrindo entrega parcial, permanência, vínculo, bloqueio de duplicidade e entrega final. O harness inteiro ainda apresenta quatro suítes antigas incompatíveis com a API atual (`checklists_remessas.sql`, `expedicao_entregas.sql`, `production_tracking.sql`, `shipment_checklist_submissions.sql`); 10 das 14 passam.
- A migration de checklists por componente foi aplicada como `20261212120048_production_order_checklists`. As duas constam no histórico remoto; aplicação ainda não foi publicada pela aplicação web.
