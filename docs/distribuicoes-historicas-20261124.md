# Distribuições históricas de produção

## Requisitos confirmados em 24/11/2026

Responsável solicitou lançar as quantidades e datas da lista de costureiros no componente Fundamental de Itaitinga. Confirmou novembro de 2026, Meire uma única vez e registro somente de peças distribuídas, sem presumir insumos enviados, conferência de checklist ou recolhimentos.

| Costureiro | Peças | Data operacional |
| --- | ---: | --- |
| Ademir | 1.000 | 11/11/2026 |
| Adson | 500 | 12/11/2026 |
| Alessandra | 400 | 13/11/2026 |
| Gean | 2.000 | 11/11/2026 |
| Iago | 300 | 13/11/2026 |
| Louro | 1.000 | 12/11/2026 |
| Luan | 400 | 12/11/2026 |
| Meire | 200 | 16/11/2026 |
| Reinaldo | 200 | 13/11/2026 |
| Saynara | 500 | 12/11/2026 |
| **Total distribuído** | **6.500** | |

O previsto do Fundamental continua em 9.621. Essas distribuições não significam bolsas prontas nem novas previsões de pedido. Os dez cadastros existentes serão reaproveitados; nenhum nome ou contato será duplicado.

## Modelo e regra excepcional de início de operação

A regra normal continua contando produção pela primeira saída válida de material. Para registrar a produção já distribuída antes de usar o sistema, `shipment_kits.historical_distributed_on` guarda uma data explícita, com autoria e instante real de importação nos campos existentes. Isso representa uma remessa de saldo inicial de peças, sem itens de insumos ou saídas financeiras/de estoque. Não alterar created_at retroativamente.

RPC `register_historical_distribution`: Gerente Logístico com permissão pedidos, empresa derivada da sessão, referências da própria empresa, quantidade inteira positiva, origem obrigatória, datas até hoje em Brasília e chave idempotente. Sem escrita direta pelo aplicativo. Histórico imutável; não se inclui edição/exclusão dessas distribuições nesta etapa.

`production_kit_distribution` considera a data inicial quando explicitamente cadastrada e continua atendendo às views de produção, componentes, painel e prazos. Para compatibilidade de timestamp a data é normalizada à meia-noite de Brasília; não é uma alegação de horário de saída. Interface de histórico exibe apenas a data operacional nesse caso.

Saldo inicial não é kit completo/incompleto nem expedição pendente: excluído da view shipment_kit_status e da listagem da Expedição. Detalhe mostra origem histórica e atalho de recolhimento, sem impressão de romaneio de materiais. RPCs de conferência e envio de materiais rejeitam o saldo inicial, impedindo baixas fictícias.

Recolhimentos futuros podem ser vinculados ao saldo inicial no fluxo já existente, incluindo parciais, excedentes e estornos. Remessas normais continuam exigindo saída válida. Sem prazo informado para o histórico: não atribuir vencimento. Prazos mostra Sem prazo até definição autorizada posterior.

## Execução e validação

Migration nova: 20261124125026_historical_production_distributions.sql, criada pela CLI. Diagnóstico remoto confirmou LIRA SERVICES, dez costureiros, os três componentes e zero remessas/movimentos antes deste incremento. Resultados de testes e aplicação serão registrados após a execução.

## Resultado confirmado

Aplicada permanentemente em 24/11/2026 somente no projeto BagSync ppgeveafuhgoymtvvrya. Script de cadastro: supabase/demo/20261124_distribuicoes_itaitinga_fundamental.sql (simulação com ROLLBACK por padrão; executado com COMMIT após simulação).

Conferência independente remota: 10 distribuições, 6.500 peças distribuídas, 10 costureiros reaproveitados, zero movimentos de estoque e zero envios de materiais. Fundamental permanece com previsão de 9.621; faltam distribuir 3.121. Meire possui somente um lançamento de 200. Datas operacionais conferidas individualmente conforme tabela.

Validação: 17 migrations e 13 suítes SQL locais aprovadas; suíte histórica também aprovada no remoto com ROLLBACK; importação local executada duas vezes sem duplicação; 84 testes Node aprovados; lint e git diff --check aprovados. Build webpack aprovado na segunda execução; a primeira foi interrompida pelo aviso de vulnerabilidade conhecida do Next.js 16.4.3. Atualização de segurança pendente, sem instalar dependências nesta tarefa.

Ajustes de interface e documentação permanecem locais, sem commit/push/deploy automático. Os dados e as views de acompanhamento já estão atualizados no Supabase.
