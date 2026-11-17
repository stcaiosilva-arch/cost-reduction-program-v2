# RBAC e gerenciamento de usuários

## Estado da implementação

O piloto LAN usa três roles técnicas: `ADMIN`, `SQUAD_MEMBER` e `MANAGER`.
A função no programa é um campo separado: Key Person, Scrum Master, Squad Member ou Gerência.

| Perfil | Consulta | Alterações |
| --- | --- | --- |
| ADMIN | Todo o programa | Usuários, Squads, ideias, reuniões, ações e validação financeira |
| SQUAD_MEMBER | Somente o próprio Squad | Ideias, reuniões e ações do próprio Squad; sem aprovação financeira |
| MANAGER | Todos os Squads e indicadores | Sem alterações operacionais, financeiras ou administrativas; exportação de relatórios permitida |

A área **Administração do Programa → Gerenciamento de Usuários** permite cadastrar e editar nome, usuário único, e-mail opcional, departamento, role, função, Squad e status. O histórico registra o administrador, o horário e os valores anteriores e posteriores. A validação impede remover o próprio acesso administrativo e desativar/rebaixar o último ADMIN ativo.

A API LAN filtra dados de participantes antes de devolver as respostas. Também valida gravações e vínculos entre ideias, reuniões e ações. O seletor de testes oferece os três perfis e limpa o estado de dados da sessão ao trocar de perfil. O MCE filtra registros pelo Squad e permite escrita somente ao ADMIN.

## Causas identificadas e correções

- **Lint:** imports sem uso após extrair a tela antiga de usuários; na interrupção, `scopeMce` e `data` ainda não eram usados. O filtro de MCE foi concluído e os imports antigos removidos.
- **Testes de interface:** o seletor de “Usuário” também encontrava a região “Usuários do programa”; faltava limpar o DOM entre testes. O teste agora seleciona o textbox e executa cleanup após cada caso.
- **Teste da API:** uma validação síncrona de Zod era testada como rejeição assíncrona. A asserção foi corrigida sem afrouxar a validação.
- **Windows:** foi observado `EPERM` na renomeação atômica de um banco temporário de teste. A persistência passou a repetir somente erros transitórios de bloqueio, com limite; não apaga o destino para substituí-lo.
- **Navegação lazy:** o comando padrão revelou que a espera de 1 segundo pela segunda rota era insuficiente. As três transições agora usam a mesma espera já existente de 30 segundos por carregamento, preservando o limite total de 60 segundos e todas as asserções.
- **Execução paralela:** a primeira suíte apresentou timeouts de planilhas e de inicialização de workers. A execução com um worker passou sem aumentar os limites permanentes dos testes nem alterar os cálculos. O resultado do comando padrão é registrado na validação final.
- **Permissões do Package Studio:** as escritas locais exigem um perfil autorizado e verificam o Squad. O teste de escrita usa ADMIN, acompanhado de um teste explícito de negação para MANAGER.

## Preservação dos dados

Não foi executado reset no banco existente e nenhuma migration foi aplicada remotamente. Os testes de persistência usam diretórios temporários; os testes PostgreSQL usam PGlite em memória.

SHA-256 do banco LAN observado no início desta verificação:
`0A38E061CB09FD05D18DFA71CFD5A0A99FDD22DDB99C040BF6122116124B1D45`.

A conversão dos perfis antigos preserva os registros: SQUAD_LEADER passa a SQUAD_MEMBER; PRODUCTION_CONTROL e VIEWER passam a MANAGER. ADMIN permanece ADMIN. Não há promoção automática de operadores antigos para administrador.

## Arquivos centrais

| Parte | Arquivos |
| --- | --- |
| Modelo e perfis de teste | [auth.ts](../src/types/auth.ts), [domain.ts](../src/types/domain.ts), [authMocks.ts](../src/mocks/authMocks.ts), [data.ts](../src/mocks/data.ts) |
| Permissões e isolamento | [permissions/index.ts](../src/lib/permissions/index.ts), [scope.ts](../src/lib/permissions/scope.ts), [userManagement.ts](../src/lib/permissions/userManagement.ts), [authorization.ts](../src/lib/package/authorization.ts) |
| Sessão, menu e navegação | [AuthContext.tsx](../src/contexts/AuthContext.tsx), [DevRoleSwitcher.tsx](../src/components/dev/DevRoleSwitcher.tsx), [AppProviders.tsx](../src/app/providers/AppProviders.tsx), [DataProvider.tsx](../src/app/providers/DataProvider.tsx), [AppShell.tsx](../src/app/layouts/AppShell.tsx), [AppRouter.tsx](../src/app/router/AppRouter.tsx) |
| Gerenciamento de usuários | [UsersManagement.tsx](../src/features/admin/UsersManagement.tsx), [AdminPages.tsx](../src/features/admin/AdminPages.tsx), [users.service.ts](../src/services/users.service.ts) |
| Persistência | [server/localDb.ts](../src/server/localDb.ts), [database/localDb.ts](../src/lib/database/localDb.ts), [mock.repository.ts](../src/repositories/mock.repository.ts) |
| Fluxos operacionais | [useMce.ts](../src/features/mce/useMce.ts), [mce.repository.ts](../src/repositories/mce.repository.ts), [studio.local.ts](../src/repositories/studio.local.ts), [DashboardPage.tsx](../src/features/dashboard/DashboardPage.tsx), [IdeaFormPage.tsx](../src/features/ideas/IdeaFormPage.tsx) |
| Supabase | [Enum MANAGER](../supabase/migrations/202611130001_rbac_roles.sql), [políticas RBAC](../supabase/migrations/202611130002_program_rbac.sql) |
| Testes novos e ampliados | [Usuários](../src/features/admin/UsersManagement.test.tsx), [API LAN](../src/server/localDb.test.ts), [RLS PostgreSQL](../supabase/tests/program_rbac.test.ts), [Package Studio](../src/repositories/studio.local.test.ts) |

Os testes e2e e os fixtures existentes que utilizavam os nomes antigos das roles também foram adequados. O inventário abaixo inclui todo o worktree, inclusive alterações pré-existentes preservadas; não atribui todas elas a esta implementação.

## Pendências reais

- Login individual por usuário/senha, geração de senha temporária e troca obrigatória no primeiro acesso. O sandbox continua usando autenticação simulada; editar/inativar um cadastro não substitui uma sessão autenticada de produção.
- Backend administrativo para criação e edição de contas no Supabase. Os botões de escrita estão desabilitados nesse provider; não há service role no frontend.
- Aplicar as duas novas migrations no projeto Supabase de destino, em ordem e em transações separadas, antes de publicar o frontend com as novas roles. Os testes locais não fazem essa implantação.
- Transferência de Key Person com reautenticação e confirmação, além da proteção básica do último administrador já implementada.
- Homologação e2e no navegador com banco isolado. Não foi executado o teste LAN que grava ideias no host existente.

## Inventário do worktree

- M: [.env.example](../.env.example)
- M: [.gitignore](../.gitignore)
- M: [playwright.config.ts](../playwright.config.ts)
- M: [src/app/layouts/AppShell.tsx](../src/app/layouts/AppShell.tsx)
- M: [src/app/providers/AppProviders.tsx](../src/app/providers/AppProviders.tsx)
- M: [src/app/providers/AuthProvider.tsx](../src/app/providers/AuthProvider.tsx)
- M: [src/app/providers/DataProvider.tsx](../src/app/providers/DataProvider.tsx)
- M: [src/app/router/AppRouter.idea.test.tsx](../src/app/router/AppRouter.idea.test.tsx)
- M: [src/app/router/AppRouter.tsx](../src/app/router/AppRouter.tsx)
- M: [src/features/actions/ActionsPage.tsx](../src/features/actions/ActionsPage.tsx)
- M: [src/features/admin/AdminPages.tsx](../src/features/admin/AdminPages.tsx)
- M: [src/features/dashboard/DashboardPage.tsx](../src/features/dashboard/DashboardPage.tsx)
- M: [src/features/ideas/IdeaDetailPage.test.tsx](../src/features/ideas/IdeaDetailPage.test.tsx)
- M: [src/features/ideas/IdeaDetailPage.tsx](../src/features/ideas/IdeaDetailPage.tsx)
- M: [src/features/ideas/IdeaFormPage.tsx](../src/features/ideas/IdeaFormPage.tsx)
- M: [src/features/ideas/IdeasPages.tsx](../src/features/ideas/IdeasPages.tsx)
- M: [src/features/mce/useMce.ts](../src/features/mce/useMce.ts)
- M: [src/features/meetings/MeetingPages.tsx](../src/features/meetings/MeetingPages.tsx)
- M: [src/features/part-volume/PartVolumePage.test.tsx](../src/features/part-volume/PartVolumePage.test.tsx)
- M: [src/features/squads/SquadMembersEditor.tsx](../src/features/squads/SquadMembersEditor.tsx)
- M: [src/features/squads/SquadPages.tsx](../src/features/squads/SquadPages.tsx)
- M: [src/lib/database/localDb.ts](../src/lib/database/localDb.ts)
- M: [src/lib/import/workbook.ts](../src/lib/import/workbook.ts)
- M: [src/lib/package/authorization.ts](../src/lib/package/authorization.ts)
- M: [src/lib/permissions/index.ts](../src/lib/permissions/index.ts)
- M: [src/lib/supabase/client.ts](../src/lib/supabase/client.ts)
- M: [src/lib/utils/uuid.ts](../src/lib/utils/uuid.ts)
- M: [src/main.tsx](../src/main.tsx)
- M: [src/mocks/data.ts](../src/mocks/data.ts)
- M: [src/repositories/index.ts](../src/repositories/index.ts)
- M: [src/repositories/mce.repository.test.ts](../src/repositories/mce.repository.test.ts)
- M: [src/repositories/mce.repository.ts](../src/repositories/mce.repository.ts)
- M: [src/repositories/mock.repository.ts](../src/repositories/mock.repository.ts)
- M: [src/repositories/part-volume.local.test.ts](../src/repositories/part-volume.local.test.ts)
- M: [src/repositories/studio.local.test.ts](../src/repositories/studio.local.test.ts)
- M: [src/repositories/studio.local.ts](../src/repositories/studio.local.ts)
- M: [src/services/data.service.ts](../src/services/data.service.ts)
- M: [src/services/studio.service.ts](../src/services/studio.service.ts)
- M: [src/types/domain.ts](../src/types/domain.ts)
- M: [vite.config.ts](../vite.config.ts)
- ??: [docs/rbac-user-management.md](../docs/rbac-user-management.md)
- ??: [e2e/lan-pilot.spec.ts](../e2e/lan-pilot.spec.ts)
- ??: [playwright.lan.config.ts](../playwright.lan.config.ts)
- ??: [src/components/auth/](../src/components/auth/)
- ??: [src/components/dev/](../src/components/dev/)
- ??: [src/contexts/](../src/contexts/)
- ??: [src/features/admin/UsersManagement.test.tsx](../src/features/admin/UsersManagement.test.tsx)
- ??: [src/features/admin/UsersManagement.tsx](../src/features/admin/UsersManagement.tsx)
- ??: [src/lib/dataMode.ts](../src/lib/dataMode.ts)
- ??: [src/lib/package/participantSquads.ts](../src/lib/package/participantSquads.ts)
- ??: [src/lib/permissions/scope.ts](../src/lib/permissions/scope.ts)
- ??: [src/lib/permissions/userManagement.ts](../src/lib/permissions/userManagement.ts)
- ??: [src/mocks/authMocks.ts](../src/mocks/authMocks.ts)
- ??: [src/mocks/seedData.json](../src/mocks/seedData.json)
- ??: [src/repositories/lan.repository.ts](../src/repositories/lan.repository.ts)
- ??: [src/repositories/studio.lan.ts](../src/repositories/studio.lan.ts)
- ??: [src/server/](../src/server/)
- ??: [src/services/dataService.ts](../src/services/dataService.ts)
- ??: [src/services/lanTransport.ts](../src/services/lanTransport.ts)
- ??: [src/services/users.service.ts](../src/services/users.service.ts)
- ??: [src/types/auth.ts](../src/types/auth.ts)
- ??: [supabase/migrations/202611130001_rbac_roles.sql](../supabase/migrations/202611130001_rbac_roles.sql)
- ??: [supabase/migrations/202611130002_program_rbac.sql](../supabase/migrations/202611130002_program_rbac.sql)
- ??: [supabase/tests/program_rbac.test.ts](../supabase/tests/program_rbac.test.ts)

## Validação final

- `npm test`: **264 testes aprovados em 45 arquivos**, com a concorrência padrão do projeto. Execução final: 60,78 segundos.
- `npm test -- --maxWorkers=1` na pasta do aplicativo: **263 testes aprovados em 45 arquivos** na execução intermediária, anterior ao teste adicional do Package Studio.
- `npm run lint`: aprovado após concluir o filtro de MCE.
- `npm run typecheck`: aprovado.
- `npm run build`: aprovado, incluindo geração do service worker PWA. Permanece o aviso de chunks acima de 900 kB; não bloqueou a compilação.
- O hash final de `src/mocks/local-db.json` permaneceu idêntico ao registrado acima. Não houve reset do banco em uso.
- Os testes RLS executaram todas as migrations em PostgreSQL local via PGlite. Nenhum banco Supabase remoto foi alterado.
- O e2e LAN não foi executado contra o banco em uso.

## Primeiro acesso gerencial — 16/11/2026

- Link: `/onboardinggerencial`. Mantém o visual do onboarding dos membros e apresenta propósito, metas/savings, evolução do portfólio, pendências e colaboração entre áreas.
- Fluxo: HMC → confirmação da pessoa/área → senha e confirmação → dashboard. Gerentes não selecionam squad e HMCs sem perfil MANAGER não podem criar conta por esse link.
- Endpoints LAN: `/auth/onboarding/manager/lookup` e `/auth/onboarding/manager/complete`. O backend exige perfil ativo previamente cadastrado, identidade correspondente, confirmação e senha válida. Credenciais já existentes não podem ser substituídas pelo primeiro acesso.
- Pré-cadastros autorizados: 37100117 Douglas Demaret Black Neto (Logística); 37100130 Carlos Alberto Cavigioli (Materiais); 37100109 Jennifer Mariano; 37103703 Marcio Pinheiro da Costa. As áreas completas dos dois últimos aguardam confirmação porque a imagem fornecida está cortada.
- O cadastro de Douglas foi atualizado no mesmo identificador. O vínculo operacional de participante foi desativado, sem apagar ideias ou histórico. Nenhuma senha foi pré-definida.
- O registro inicial é versionado e idempotente, com backup antes de alterar o banco e auditoria por usuário. Depois da aplicação, reiniciar o servidor não sobrescreve alterações administrativas posteriores.
- `managementArea` guarda a área gerenciada separadamente do departamento editável do perfil. As visualizações específicas por área serão desenvolvidas posteriormente; o acesso continua com as permissões existentes de MANAGER, sem poderes administrativos.
