# Cadastro real — Itaitinga

Solicitado pelo responsável em 23/11/2026, exclusivamente na empresa LIRA SERVICES, projeto BagSync `ppgeveafuhgoymtvvrya`. Não é demonstração e não utiliza quantidades da ficha física como entrada de estoque.

## Pedido

| Componente | Modelo / ficha técnica | Quantidade prevista | Itens ativos no checklist |
| --- | --- | ---: | ---: |
| Fundamental | Itaitinga - Fundamental | 9.621 | 25 |
| Infantil | Itaitinga - Infantil | 3.248 | 25 |
| Estojo | Itaitinga - Estojo | 9.621 | 0 — a definir posteriormente |
| **Total** | **Um pedido principal: Itaitinga** | **22.490** | **50 itens entre os dois modelos** |

Pedido principal confirmado no banco: `30fdf42a-29bc-4b93-95cd-838ba99a4357`.

## Materiais cadastrados

Unidades explicitamente aprovadas pelo responsável. Peças cortadas/acessórios em un; zíper, elástico, vivo, emenda do vivo e gorgurão em m; linha em un, considerando um cone. Nenhuma conversão automática ou composição quantitativa foi presumida.

| Ordem | Material | Unidade |
| --- | --- | --- |
| 1 | Corpo | un |
| 2 | Fole | un |
| 3 | Parte do zíper | un |
| 4 | Pala do bolso | un |
| 5 | Bolso | un |
| 6 | Batida | un |
| 7 | Orla | un |
| 8 | Tela | un |
| 9 | Linha | un |
| 10 | Cursor | un |
| 11 | Alça | un |
| 12 | Forro | un |
| 13 | Pegador | un |
| 14 | Alça de baixo | un |
| 15 | Castelinho plástico | un |
| 16 | Elástico | m |
| 17 | Pegador de borracha | un |
| 18 | Zíper | m |
| 19 | Vivo | m |
| 20 | Emenda do vivo | m |
| 21 | Manta | un |
| 22 | Triângulo | un |
| 23 | Plástico | un |
| 24 | Forro do bolso | un |
| 25 | Gorgurão | m |

Itens configurados no padrão caixa OK da ficha física. O campo de quantidade parcial e as anotações já existentes na saída continuam disponíveis. Não foi criada uma linha adicional para “Alça fita/manta”, pois o responsável confirmou os quatro itens manuscritos e o conjunto de 25 materiais. Não foram cadastrados nomes de pessoas, remessas, prazos ou quantidades de insumos da fotografia.

## Execução e validação

- Migration de componentes `20261123125728` aplicada permanentemente no SQL Editor do BagSync, com transação e registro em `supabase_migrations.schema_migrations`. Aplicação necessária ao cadastro solicitado; sem alteração do projeto antigo.
- Suíte SQL de componentes executada no remoto com identidade/empresa próprias temporárias e ROLLBACK; consulta posterior confirmou zero pedidos reais antes do cadastro.
- Roteiro de cadastro `supabase/demo/20261123_cadastro_real_itaitinga.sql` (cadastro real, apesar da pasta histórica). Transação, guardas de empresa/perfil, reaproveitamento de materiais/modelos por nome e rejeição de configurações divergentes. Por padrão termina em ROLLBACK.
- Roteiro testado em PGlite isolado: simulação revertida, cadastro e replay sem duplicação; 25 materiais, três modelos, 50 itens e três componentes. Nenhuma dependência instalada.
- Simulação no remoto concluída em ROLLBACK e aplicação posterior do mesmo conteúdo com COMMIT.
- Escritas de catálogo em contexto authenticated da conta responsável, com RLS ativa; pedido pela RPC create_production_group. Não equivale a novo login de usuário e não altera senhas/permissões/vínculos.
- Consulta independente autenticada após COMMIT confirmou três componentes e quantidades exatas, checklists 25/25/0, total 22.490, 25 materiais, zero saldos diferentes de zero e zero movimentos de estoque.
- Sem mudanças executáveis no aplicativo nesta etapa; não foram repetidos lint/build. `git diff --check` executado. Sem commit, push ou deploy.

## Próximo passo

Publicar a interface local de pedidos com componentes para consultar o agrupamento no site. Dados já estão persistidos no banco. Posteriormente definir checklist do estojo, lançar entradas reais de materiais e informar previsões de insumos ao preparar remessas. Não usar quantidades fictícias para completar essas etapas.
