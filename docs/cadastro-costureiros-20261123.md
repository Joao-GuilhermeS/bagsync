# Cadastro de costureiros — 23/11/2026

Por solicitação expressa do responsável, foram cadastrados os dez nomes extraídos da lista física: Gean, Louro, Ademir, Luan, Adson, Saynara, Reinaldo, Iago, Alessandra e Meire. Grafias usadas conforme a lista apresentada e o pedido subsequente de cadastro. Ademir foi cadastrado uma única vez. Nome riscado excluído.

Destino exclusivo: empresa LIRA SERVICES, projeto BagSync ppgeveafuhgoymtvvrya. Antes do cadastro, consulta confirmou zero facções. Inserções em transação, contexto authenticated do responsável e RLS; sem criar contas de login, presumir contatos, lançar distribuição, remessas ou movimentos de estoque.

Roteiro de cadastro real em supabase/demo/20261123_cadastro_costureiros.sql. Embora na pasta histórica demo, não são registros de demonstração. O roteiro preserva cadastros equivalentes, rejeita ambiguidades e termina em ROLLBACK por padrão. Simulação remota aprovada; mesmo roteiro aplicado com COMMIT.

Consulta independente após a gravação confirmou dez registros, dez nomes distintos, lista completa e zero registros com documento, telefone ou rua preenchidos. Nenhuma nova migration necessária. Sem mudança de aplicativo, build/lint ou commit/push. Não se repetiram testes da aplicação para esta inserção cadastral.
