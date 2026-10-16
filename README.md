# Cost Reduction Program V2

O **Annual Part Volume Calculator** está disponível em `/part-volume`. Consulte [arquitetura, importações, regras e ativação do backend](docs/part-volume.md). No modo demo, `28270 07BE0`, BP 2026, retorna **13.214 peças/ano**.

Aplicação corporativa para gestão do programa de redução de custos da Hyundai Motor Brasil — Production Control. A V2 substitui a lógica de protótipo por uma fundação executável, navegável e preparada para Supabase, GitHub e Vercel.

## O que está incluído

- Login com Supabase Auth e entrada automática em modo demo quando as credenciais não existem.
- Dashboard executivo com meta anual consolidada dos Squads, Forecast, Actual YTD, gap, status de ideias, ranking e ações críticas.
- Banco mestre com 36 ideias mockadas, filtros, paginação, cadastro, edição, detalhe e histórico.
- Oito Squads, composição realista, métricas, ranking, portfólio, reuniões e ações.
- Acompanhamento de MBI, regras Package/SAP Containers e Parts/EO Approval.
- MCE com Planned, Real, variação e regra conhecida da janela de 13 meses.
- Saving Expected, Forecast e Actual consolidados por mês e Squad.
- Reuniões, atas, participantes e central de ações atualizável.
- Quatro relatórios PDF funcionais (Executive Summary, Ideias, Saving/MCE e Ações), com filtros, histórico auditável e arquivo imutável.
- Navegação lateral Hyundai retrátil, responsiva e persistida no navegador.
- Notificações, usuários, permissões centralizadas e configurações.
- Cache/fallback IndexedDB com Dexie, PWA instalável e infraestrutura Realtime.
- Schema PostgreSQL, seed, índices, constraints, triggers e políticas RLS.

## Stack

React 19, TypeScript, Vite, React Router, Tailwind CSS 4, Lucide React, Motion, React Hot Toast, Recharts, Supabase, Dexie, dnd-kit, vite-plugin-pwa, jsPDF e jspdf-autotable.

Recharts foi escolhido para os gráficos por oferecer componentes React declarativos, composição flexível, boa responsividade e suporte maduro a linhas, barras, áreas e pizza.

## Início rápido

Requisito recomendado: Node.js 20 ou superior.

```bash
npm install
npm run dev
```

O servidor de desenvolvimento aceita conexões da rede local. Use o endereço
`Network` exibido pelo Vite (por exemplo, `http://192.168.1.100:5173`) em um
dispositivo conectado à mesma rede. Mantenha o terminal aberto enquanto usa o app.
Se o Windows solicitar acesso à rede, permita o Node.js na rede utilizada.

Abra o endereço exibido pelo Vite e selecione **Entrar como Production Control Admin**. O modo demo não exige senha nem Supabase.

## Scripts

```bash
npm run dev        # desenvolvimento
npm run typecheck  # validação TypeScript
npm run lint       # ESLint
npm run test       # testes Vitest e Testing Library
npm run build      # build de produção
npm run preview    # pré-visualização do build
```

## Variáveis de ambiente

Copie `.env.example` para `.env.local`:

```env
VITE_DATA_PROVIDER=mock
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_GEMINI_API_KEY=
```

| Variável | Uso |
| --- | --- |
| `VITE_DATA_PROVIDER` | `mock` para demonstração; `supabase` para backend real. |
| `VITE_SUPABASE_URL` | URL pública do projeto Supabase. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Chave publicável do frontend, protegida pelas políticas RLS. A antiga `VITE_SUPABASE_ANON_KEY` continua aceita durante a migração. |
| `VITE_GEMINI_API_KEY` | Reservada para desenvolvimento futuro. Em produção, use Edge Function/servidor. |

Se `supabase` for solicitado sem URL ou publishable key, a fábrica de repositories volta com segurança para `mock` e a interface permanece funcional.

### Deploy na Vercel

Em **Project > Settings > Environment Variables**, cadastre as três variáveis abaixo em `Production` e, se desejar testar antes, também em `Preview`:

```env
VITE_DATA_PROVIDER=supabase
VITE_SUPABASE_URL=https://SEU_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

A URL e a publishable key ficam no botão **Connect** do projeto Supabase. Depois de salvar as variáveis, faça um novo deploy: o Vite incorpora variáveis `VITE_*` durante o build, então alterar a configuração sem reconstruir a aplicação não atualiza o frontend. Nunca configure uma secret key ou service role key com prefixo `VITE_`.

## Arquitetura

O fluxo de dados evita acoplamento entre React e Supabase:

```text
Page / Component
      ↓
Hook / Context
      ↓
Service
      ↓
Repository contract
      ↓
MockRepository ou SupabaseRepository
      ↓
Dexie / Supabase / PostgreSQL
```

- `src/features`: páginas e fluxos por domínio.
- `src/components`: design system, gráficos, formulários, tabelas e feedback.
- `src/app/providers`: sessão e estado do aplicativo.
- `src/services`: regras de aplicação e fachadas por domínio.
- `src/repositories`: contratos e implementações de persistência.
- `src/lib`: Supabase, Dexie, permissões, Realtime, PDF, IA futura e utilitários.
- `src/mocks`: conjunto realista e matematicamente coerente para demonstração.
- `supabase`: migrations, RLS, seed e instruções de ativação.

## Modo demo e persistência local

O `MockDataRepository` carrega os dados iniciais e mantém alterações de ideias no IndexedDB (`CostReductionDB`). O cache cobre ideias, Squads, usuários, dashboard, reuniões e ações, servindo como leitura rápida e fallback — sem tentar resolver sincronização offline complexa nesta versão.

Para restaurar os mocks originais, limpe os dados do site no navegador ou apague o banco `CostReductionDB` nas DevTools.

## Supabase

1. Crie um projeto Supabase.
2. Instale a CLI opcionalmente e conecte o repositório, ou use o SQL Editor.
3. Execute as migrations em `supabase/migrations` na ordem numérica.
4. Execute `supabase/seed.sql`.
5. Crie usuários em Authentication e ajuste `profiles.role` conforme a governança.
6. Configure `.env.local` e altere `VITE_DATA_PROVIDER=supabase`.

### Ativação do importador e reset de testes

Depois de aplicar as migrations, publique a Edge Function usada para limpar banco e Storage:

```bash
supabase functions deploy reset-test-data
```

Crie o primeiro usuário em **Authentication > Users**. O trigger cria seu perfil como `VIEWER`; promova apenas o administrador responsável, substituindo o e-mail abaixo:

```sql
update public.profiles
set role = 'ADMIN'
where email = 'seu.email@empresa.com';
```

O papel `ADMIN` pode importar planilhas e executar **Configurações > Dados e provider > Limpar dados de teste**. `PRODUCTION_CONTROL` pode importar, mas não limpar. O reset remove ideias, savings, MBI, reuniões, ações, notificações, relatórios e histórico de importações, preservando Auth, perfis, departamentos, Squads e membros.

Antes do go-live, desative definitivamente o reset no backend:

```sql
update public.app_settings
set value = '{"stage":"production","allow_test_reset":false}'::jsonb,
    updated_at = now()
where key = 'environment';
```

O wizard fica disponível na página **Importar dados** do menu principal. Ele aceita XLSX e CSV, gera um modelo oficial, permite mapear planilhas externas, mostra uma amostra das linhas lidas e informa quantas serão incluídas ou atualizadas antes da confirmação.

O schema inclui `profiles`, `departments`, `squads`, histórico de membros, ideias, status, comentários, anexos, forecasts, actuals, MBI, reuniões, participantes, ações, notificações, relatórios gerados e auditoria. Os PDFs são armazenados no bucket privado `generated-reports`. As políticas RLS são a barreira real de segurança; as permissões React existem apenas para experiência de usuário.

### Realtime

As migrations adicionam à publicação Realtime: `ideas`, `saving_forecasts`, `saving_actuals`, `meeting_actions` e `notifications`. Os hooks ficam em `src/lib/realtime/hooks.ts` e devem ser montados apenas nas telas que precisam de atualização ao vivo.

## Operação mensal do MCE

- Cadastre a configuração da ideia com Annual Saving MCE, EPI Date e o método de cálculo: por volume BP ou por valores mensais diretos.
- No método por volume, importe ou informe os 12 volumes do BP; o sistema calcula o saving por veículo e o Planned de cada competência.
- No início de cada mês, registre o volume ou saving realizado do mês anterior. Zero realizado é diferente de informação pendente.
- Revise Planned × Actual, justifique ajustes e exceções, e feche a competência. Competências fechadas só podem ser reabertas com motivo, preservando a revisão e a auditoria.
- Exporte a matriz anual com PLAN, RESULT e CARRY OVER para conferência ou compartilhamento.
- Os 12 valores BP são reutilizados por mês calendário no trecho da janela que cai no ano seguinte; essa premissa aparece na revisão do assistente. Carry over já faz parte do PLAN da respectiva competência: não some duas vezes.
- Registros legados permanecem disponíveis para consulta. Para fechar uma competência com PLAN legado, configure explicitamente as ideias correspondentes; nenhum volume BP é estimado no backfill.
- Os cálculos usam BRL, taxa por carro com seis casas decimais e snapshots monetários com duas casas. Volumes novos são inteiros não negativos; valores monetários negativos são preservados.
- Rascunhos incompletos são guardados neste navegador e por usuário; “Salvar rascunho no sistema” persiste as entradas válidas. Apenas `ADMIN` e `PRODUCTION_CONTROL` podem alterar e fechar.

### Verificação do módulo MCE

- `npm run typecheck` e `npm run lint`: contratos e análise estática.
- `npm test`: cálculos, wizards, importação, persistência local e migration PostgreSQL em PGlite (sem alterar o banco remoto).
- `npx playwright install chromium --only-shell` e `npm run test:e2e`: fluxo desktop e mobile em navegador isolado, com provider mock. O teste inicia um servidor em `127.0.0.1:4173` ou reutiliza o servidor local nessa porta; use somente um servidor com provider mock para esses testes.

## Regras de domínio registradas

- A meta anual consolidada corresponde à soma das metas vigentes dos Squads.
- Tipos: Package, Parts e Process.
- Funil de ideias: Brainstorm (LI1), Registrada (LI2), Com Saving Estimado (LI3), Aprovadas (LI4) e Implementadas (LI5).
- Package: validação relacionada a SAP Containers.
- Parts: validação relacionada a EO Approvals.
- MCE: janela de 13 meses; EPI Date até o dia 10 começa no mês atual, e após o dia 10 começa no mês seguinte.
- Automação futura deve ocorrer somente depois de entender, mapear, padronizar e simplificar o processo.

## PWA

O service worker usa atualização automática e o manifest inclui os ícones oficiais do Cost Reduction Program em PNG, com versões de 192 e 512 pixels, favicon e ícone para dispositivos Apple. Valide os critérios de instalação no domínio HTTPS antes da publicação.

## Deploy GitHub → Vercel

1. Crie um repositório e envie o conteúdo deste diretório.
2. Importe o repositório na Vercel.
3. Framework preset: **Vite**.
4. Build command: `npm run build`.
5. Output directory: `dist`.
6. Cadastre as variáveis de ambiente.

`vercel.json` redireciona as rotas da SPA para `index.html`, permitindo abrir URLs como `/ideas/:id` diretamente.

## Preparação para produção

Antes do go-live, valide o mapeamento snake_case ↔ domínio no `SupabaseDataRepository`, complete o bucket privado de anexos, testes automatizados, políticas RLS com usuários de cada perfil, trilha de auditoria por trigger, regras oficiais de Carry Over e as integrações governadas com MBI, MCE e SAP.

A migration do módulo MCE já está incluída no repositório, mas não foi executada remotamente por esta implementação. Antes de habilitar o provider Supabase para o fluxo, aplique as migrations no projeto de destino, valide as políticas RLS com cada perfil e só então publique o frontend correspondente.

## Segurança

Nunca inclua `.env`, service role key ou credenciais reais no Git. A anon key pode estar no frontend somente quando RLS estiver habilitado e testado. Integrações com IA devem passar por uma Edge Function ou serviço seguro para não expor chaves no navegador.
