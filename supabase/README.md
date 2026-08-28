# Supabase — configuração inicial

1. Crie um projeto no Supabase.
2. Execute, na ordem, os arquivos em `migrations/` pelo SQL Editor ou com `supabase db push`.
3. Execute `seed.sql` para carregar departamentos, oito Squads e sua composição atual.
4. Copie `.env.example` para `.env.local`, preencha URL e anon key e altere `VITE_DATA_PROVIDER=supabase`.

As tabelas sensíveis usam Row Level Security. Usuários autenticados podem consultar o programa; alterações financeiras e administrativas exigem `ADMIN` ou `PRODUCTION_CONTROL`. Líderes e membros podem atuar apenas nos Squads e registros autorizados. As tabelas de ideias, savings, ações e notificações entram na publicação Realtime.

Antes do go-live, valide as políticas com usuários reais de cada perfil e configure o bucket privado de anexos. Nunca use a service role key no navegador.
