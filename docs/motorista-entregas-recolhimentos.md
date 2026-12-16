# Entregas e recolhimentos

A rota `/painel/entregador` reúne os cards Em rota, Entregues e Estornados e a aba Recolhimentos. Links de `/painel/entregas` redirecionam com estado, pedido, facção e página válidos. A confirmação usa a RPC existente `confirm_shipment_delivery` e preserva os romaneios e complementos da Expedição.

Recolhimentos apresenta modelos e facções com remessas realmente distribuídas e saldo positivo no pedido da facção. A seleção do pedido e da remessa usa o mesmo critério. Lançamentos antigos sem vínculo de remessa não são repartidos entre remessas. Estornos reabrem o saldo e remessas retiradas do planejamento saem da seleção.

A migration `20261216160218_driver_open_collections.sql` cria views com `security_invoker` para listar pendências e valida novamente o saldo na RPC de recolhimento, sob o lock da empresa. Uma nova tentativa para uma remessa encerrada é rejeitada. O replay idempotente continua disponível, e um recolhimento iniciado com saldo positivo pode registrar excedente com aviso. A migration precisa ser aplicada antes de publicar a interface.

A regressão automatizada cobre a rota consolidada e o escopo dos cards em `node tests/production-flow-http.mjs`. A suíte SQL `supabase/tests/production_deadlines.sql` cobre saldo, destino, perfis, estorno e replay em uma transação com rollback.

Em 16/12/2026, a migration foi aplicada no BagSync de produção. A consulta de verificação confirmou a versão, o checksum do SQL e a leitura das views somente pelos perfis autenticados, sob RLS.
