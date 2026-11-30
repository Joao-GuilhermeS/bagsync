# Preparação para dados reais — 23/11/2026

## Destino e escopo

Responsável solicitou zerar os dados de teste para iniciar uso com dados reais. Projeto exclusivo BagSync `ppgeveafuhgoymtvvrya`, empresa LIRA SERVICES `abd23955-cf67-4354-8d67-ae0b7dbec40f`. Nenhum acesso ao outro projeto.

Preservar empresa, contas Auth, vínculos/permissões, auditoria administrativa, unidades predefinidas, esquema, RLS e migrations. Remover cadastros operacionais e seus lançamentos apenas nessa empresa. Não corrigir ou ampliar acessos durante a limpeza.

## Backup e diagnóstico

Conector atual pertence a outra conta; diagnóstico feito na sessão existente do Edge, com URL conferida. Exportação de 26 tabelas públicas da empresa em CSV contendo JSON integral por tabela, salva em `tmp/pdfs/backups/20261123/lira-services-before-reset.csv`. Pasta ignorada pelo Git. Nenhuma senha ou credencial Auth exportada; contas não serão removidas.

SHA256: `3A43780C2906FE6897FCA4A6E793ED6E2C056FB72B3AD08DFF9BE6F9149CC5D9`.

Todos os 26 conjuntos JSON foram lidos e conferidos contra a contagem exportada. Registro técnico de dependências exportado pelo SQL Editor: 76 restrições/triggers; não há trigger de exclusão nas tabelas públicas. O backup cobre os dados que serão removidos; não é dump completo de infraestrutura/Auth.

Contagens principais: 9 facções, 8 materiais, 4 modelos, 18 itens de checklist, 8 pedidos, 18 remessas, 48 operações, 104 movimentos, 19 preenchimentos, 12 observações. Existem quatro contas Auth e três vínculos à empresa. A nova conta permanece sem mudança de autorização.

## Roteiro e validação

`supabase/demo/20261123_reset_lira_services.sql`: transação com guarda de identidade principal/empresa, contagens esperadas compatíveis com backup, locks, exclusão filtrada por empresa na ordem de dependências, comparação dos cadastros protegidos e verificação de zero registros operacionais. Sem TRUNCATE, CASCADE, desativação de RLS ou alteração de migrations.

Simulação executada no SQL Editor do projeto e finalizada em ROLLBACK. Nenhuma alteração permanente. Consulta posterior confirmou 8 pedidos, 18 remessas, 104 movimentos, quatro contas e três vínculos preservados.

Execução permanente autorizada explicitamente pelo responsável com “pode apagar” e concluída em 23/11/2026 no SQL Editor do projeto confirmado. Foi executado o mesmo roteiro validado, substituindo apenas o ROLLBACK final por COMMIT. A cópia efetivamente aplicada está em `tmp/pdfs/backups/20261123/reset-aplicado.sql`; o roteiro versionado continua em modo de simulação por segurança.

Consulta independente após COMMIT confirmou **zero registros nas 19 tabelas operacionais**, quatro contas Auth, três vínculos, 17 unidades, empresa LIRA SERVICES e zero tabelas públicas sem RLS. A comparação transacional confirmou preservação de empresa, principal, vínculos, configurações de acesso, limites e unidades. O novo usuário sem vínculo não foi autorizado nem removido.

Não houve commit/push, alteração do aplicativo, build ou lint neste trabalho. `git diff --check` aprovado. A limpeza vale tanto para o aplicativo publicado quanto para o local quando conectados a este Supabase. Atualizar a página para descartar a visualização anterior.

Os dados operacionais do aplicativo local são consultados no Supabase; exports e fixtures locais históricos não devem ser confundidos com registros ativos. Nenhuma pasta local ou apresentação foi apagada.
