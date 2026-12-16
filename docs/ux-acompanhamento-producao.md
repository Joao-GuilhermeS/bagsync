# Acompanhamento de produção — tabela e histórico

## Fluxo integrado em Pedidos de produção — 16/12/2026

Os cards em `/painel/pedidos` abrem uma tabela de componentes com ações por linha. O nome do componente abre `/painel/pedidos/[id]/componentes/[component]`, com resumo, facções destinatárias e acesso às operações de recolhimento. Um pedido legado sem grupo aparece com seu componente original e mantém os IDs operacionais.

O grupo do componente é validado na empresa da sessão. A tabela e os filtros usam a view `production_tracking` com empresa, ID operacional do componente e modelo, incluindo somente destinatários com distribuição válida. A gaveta mantém distribuições, recolhimentos, observações, romaneios, avisos e paginação. A aba de operações preserva os recolhimentos legados consultáveis pelos perfis autorizados.

A antiga entrada do menu foi removida. `/painel/producao` abre Pedidos, e links antigos por modelo com `pedido` válido abrem o detalhe do componente, preservando os filtros aplicáveis. A API antiga de histórico segue disponível para compatibilidade. As consultas usam RLS e as views e RPCs existentes.

## Leitura responsiva e ações por registro

A tabela de facções mantém quantidades, saldo, situação e datas visíveis. Quando a área de consulta tem menos de 50 rem, as mesmas linhas viram cartões empilhados com rótulos, sem rolagem lateral. O menu `…` concentra Histórico e Movimentações. A gaveta fecha com Escape e devolve o foco ao menu da linha.

Componentes, Estoque, Expedição, Cadastros, checklists e Contas reutilizam o mesmo layout. O seletor compacto do Estoque mantém disponíveis as ordenações por nome e saldo. Consultas em cartões também agrupam ações secundárias, com confirmação de entrega e acesso ao recolhimento em destaque.

## Escopo e aceite da interface anterior

Refinamento visual do detalhe por modelo em `/painel/producao/[bag]`, preservando autorização, RLS, cálculos, filtros GET e paginação de 25 combinações de pedido/facção.

- Cabeçalho compacto com retorno aos modelos e regras em tooltip acessível.
- Filtros por pedido, facção e saldo pendente; Limpar remove os filtros.
- Data Table clara com contato, quantidades exatas, datas em Brasília e ações à direita.
- Facção e ações permanecem fixas durante a rolagem horizontal. No celular, ações usam ícones com nomes acessíveis.
- Histórico em gaveta lateral, consultado ao abrir, com linha do tempo separada por distribuições, recolhimentos e observações. Cada categoria mantém paginação de 25 registros, carregamento, estado vazio e repetição após erro.
- Observações e avisos de excedente/remessas sem saída válida permanecem disponíveis. Recolhimentos estornados continuam identificados.

## Componentes

- `TrackingHeader`: cabeçalho, tooltip e filtros.
- `TrackingTable`: TanStack Table e primitivas de tabela do projeto, sem paginação duplicada no cliente.
- `ProductionDetails`: consulta autenticada existente e apresentação do histórico.
- `FormDrawer`: dialog nativo modal já utilizado no projeto, agora com ícone e callbacks opcionais. Escape fecha e o navegador restaura o foco.
- `InfoTooltip`: abertura por foco, mouse ou clique, fechamento por Escape ou interação externa.

Não foram instaladas dependências nem alterados schema, RPCs ou políticas. Os dados de contato são consultados com filtro explícito de empresa, além da RLS existente.

## Regras preservadas

A primeira saída válida distribui a quantidade da remessa uma única vez. Complementos não duplicam a quantidade e estornos continuam considerados. O badge Concluído indica somente saldo pendente zerado: não encerra o pedido e não inclui remessas sem saída válida. Quantidades permanecem textuais, sem conversão para ponto flutuante.

## Validação

Resultados técnicos e limites da validação visual registrados no checkpoint deste incremento. A prévia isolada não grava observações nem substitui o teste autenticado de escrita no ambiente real.

### Resultados em 29/10/2026

- `npm run lint`: aprovado.
- `node --test tests/*.test.mjs`: 70 testes aprovados.
- `npx next build --webpack`: aprovado, incluindo TypeScript. A primeira execução foi bloqueada por permissão em `.next`; repetição autorizada concluída.
- `node tests/http-access.mjs`: aprovado; login 200, 33 rotas protegidas, quatro arquivos e histórico negados sem sessão. Foi necessária execução autorizada para conexão local.
- Playwright/Edge: prévia isolada dos componentes reais em 1366×768 e 375×812, com snapshot de dados existentes. Histórico carregou distribuições, recolhimentos e observações; tooltip acessível por foco e fechado por Escape. Gaveta e formulário de observação inspecionados no celular, sem submissão.
- Em 375px, documento sem overflow horizontal; com tabela rolada 400px, facção permaneceu em x=17 e ações até x=358. A rolagem fica restrita ao contêiner.
- Não foi executada gravação autenticada de observação neste incremento. Filtros/paginação mantêm o contrato GET existente; a prévia isolada não executa consultas autenticadas de navegação.
