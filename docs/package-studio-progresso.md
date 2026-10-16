# Package Studio — estado e implementação restante

## Atualização de 15/10/2026 — participantes e edição de Squads

Implementada a relação local fornecida pelo usuário: 40 participantes, 35 HMCs preenchidos e cinco pendentes. A lista mantém áreas, nomes e os sete Scrum Masters explicitamente informados, sem inferir outro Scrum Master para o Squad 03.

- Na identificação do Package Studio, digitar nome ou HMC mostra sugestões desde o primeiro caractere. A busca ignora acentos/caixa e aceita pequenas diferenças de grafia, sem escolher automaticamente nomes aproximados.
- Um HMC exato e único preenche a identificação automaticamente. A seleção por nome preenche nome completo, área, HMC disponível e Squad.
- Felipe Vizentin Maia também é encontrado por “Felipe Maia Vizentin”. Arthur Locatelli, Henrique Zandoná Berto, Aline da Silva Oliveira Sturion, Thais Rosana Lopes e Giovanna Ribeiro Rizzato podem continuar com HMC pendente.
- O Excel recebe o HMC textual ou uma célula vazia; nenhuma matrícula fictícia é criada. O snapshot do participante acompanha o rascunho e a revisão.
- Na aba **Squads**, a seção **Participantes e vínculos** permite pesquisar, filtrar por Squad e alterar o vínculo de cada pessoa. Escolher o novo Squad e clicar em **Salvar** persiste a mudança neste navegador, com registro local da alteração.
- A composição dos cartões/detalhes dos Squads e novas consultas do wizard usam a mesma relação atualizada. Metas, savings, ideias existentes e snapshots antigos não são transferidos junto com a pessoa.
- Na criação de uma ideia, são usados área e Squad do participante escolhido, em vez de dados de fallback da sessão. Novas propostas têm chave própria para evitar colisão com uma submissão anterior.
- O preenchimento manual continua disponível para pessoas fora da lista, com nome, área e Squad obrigatórios e HMC opcional.

Persistência: Dexie versão 8 acrescenta `studioParticipants` e `participantMembershipChanges`. As tabelas anteriores são preservadas. Não há dependência de Supabase ou de vínculo entre HMC e login para esse fluxo local.

Verificações desta atualização:

- Typecheck e lint passaram, sem erros ou avisos no lint.
- Os 20 testes focados de diretório, componente, repositório e exportador passaram.
- Suíte completa: **194 testes em 34 arquivos aprovados**. Uma tentativa inicial sob carga simultânea excedeu o timeout do teste antigo de geração de modelo XLSX; a execução isolada e a nova execução completa passaram, sem alterar o timeout desse teste.
- Playwright: **quatro fluxos aprovados** — wizard completo com fotos/retomada/download, edição de Squad refletida na busca, participante sem HMC com retomada e layout de 360 px sem overflow.
- Build de produção passou, com os avisos de tamanho dos bundles principais/ExcelJS. O worker de exportação é gerado como asset separado.
- A abertura e execução de macros no Excel desktop continuam pendentes. Nenhuma integração remota foi executada.

Arquivos de referência: `src/lib/package/participants.ts`, `src/features/package-studio/ParticipantLookup.tsx`, `src/repositories/participants.local.ts` e `src/features/squads/SquadMembersEditor.tsx`.

### Próximos passos remanescentes

- Concluir os checks gerais e homologar o XLSM no Excel desktop.
- Verificar o cache offline do worker/template no build PWA.
- Manter Supabase, permissões, autenticação, importação oficial HMC e modernização das outras importações para entregas posteriores.

---

## Histórico da interrupção de 14/10/2026

Atualizado em 14/10/2026. Trabalho encerrado antecipadamente a pedido do usuário, com prioridade exclusiva no funcionamento local. Este registro substitui a expectativa de conclusão integral do plano original nesta entrega.

## Implementado no código

- Rota `/package-studio`, entrada no menu e acesso pelas ideias Package.
- Wizard de página em seis etapas, com React Hook Form, validação Zod, Motion e componentes Radix para ajuda, revisão e confirmação.
- Identificação manual, cenários atual/proposto, fotos, premissas, comparação e revisão.
- Motor de capacidade geométrica e saving com contêineres anuais fracionários; campos vazios não são custos zero.
- Rascunhos locais com campos e fotos Blob no Dexie, segregação por identificador da sessão e expiração de 30 dias.
- Template original do OneDrive copiado para `public/templates/package-v1.xlsm`, com verificação SHA-256 e manifesto.
- Gerador OOXML em Web Worker, preservação de VBA/fórmulas compartilhadas e substituição das duas fotos; geração e arquivos armazenados localmente.
- Serviços/repositório locais, revisões imutáveis, reaproveitamento idempotente da exportação e histórico de download.
- Ações separadas para criar ideia local em LI1 e aplicar saving esperado; valores Approved/Forecast/Actual não são atualizados por essas ações.
- Testes unitários e Playwright adicionados. A presença dos testes não significa que passaram.

## Validação e limites desta interrupção

- Original conferido: SHA-256 `e43dfe219bbe786eb57062c3b9cba760c9cec05af68dba97f5f0925c7b9a9d2c`.
- O XLSM do ZIP possui VBA diferente; o gerador usa o original do OneDrive.
- Primeiro typecheck encontrou dependências peer ausentes (`@testing-library/dom`); elas foram adicionadas, assim como `react-is`, necessário pelo Recharts.
- A primeira tentativa de testes falhou durante setup por falta de `@testing-library/dom`, antes de executar os casos. A dependência foi instalada posteriormente.
- Checagens finais e homologação completa do fluxo precisam ser concluídas; consultar o último relatório no chat para resultados posteriores a este registro.
- Não houve aplicação de migration, publicação ou integração de Package com Supabase.
- Nenhuma macro foi executada. Abertura sem reparo, impressão e os cinco botões ainda exigem Excel desktop.
- Verificação direta do motor e exportador executada com sucesso: 3.600 → 4.800 peças/contêiner, saving R$ 3.997,055555… e XLSM de 267.352 bytes com VBA idêntico ao original. Isso não substitui a suíte completa nem o teste de abertura no Excel.
- O typecheck final apontou tipos Node no novo teste e propriedade excedente na fixture; as correções foram aplicadas, mas precisam de reexecução. O lint apontou variáveis não utilizadas, corrigidas, e avisos de effects que permanecem para revisão.
- A tentativa de inspeção automatizada da tela não concluiu: `ERR_CONNECTION_REFUSED` na porta 4173. Reiniciar o Vite e repetir os testes de navegador antes de afirmar que o fluxo de tela está homologado.

Para retomar localmente: executar `npm run dev` na raiz e abrir `/package-studio` na URL informada pelo Vite. O shell existente utiliza a sessão demo do app; não foram adicionadas regras novas de autenticação.

## Próxima sessão: fechar a entrega local

1. Executar `npm run typecheck` e `npm run lint`; corrigir erros restantes e avisos de dependências de effects, especialmente retomada e salvamento do formulário.
2. Executar `npm run test -- src/lib/package/package.test.ts` e `npx playwright test e2e/package-studio.spec.ts`.
3. Validar cadastro manual → exemplo → fotos → custos confirmados → comparação → revisão → download, incluindo recarga na etapa de custos e recuperação das fotos.
4. Conferir invalidação das confirmações quando dimensões, custos, fotos ou identificação mudarem. Impedir download de resultado anterior para dados editados.
5. Reforçar limpeza após conclusão/descarte, evitar gravação atrasada após “Nova proposta” e verificar troca de conta durante operações assíncronas.
6. Validar criação idempotente de ideias locais em mais de um rascunho, vínculos a ideias existentes e atualização explícita do Expected Saving com histórico de auditoria. Não atribuir HMC oficial ao preenchimento manual.
7. Testar cópia do atual, custos zero, saving zero/negativo, imagens inválidas, falha de quota, template ausente/corrompido e retry do worker.
8. Conferir layout em 360 px, teclado, foco, movimento reduzido e screenshots desktop/mobile; corrigir qualquer overflow.
9. Executar suíte completa, build de produção e regressão MCE. Somente declarar conclusão após os resultados.
10. Garantir cache offline do worker/template no build PWA e testar navegação offline. A disponibilidade do cache ainda não foi homologada.

## Homologação do XLSM

- Comparar partes descompactadas com a allowlist; o VBA original deve manter o hash `445f7493ec53879ceb50ae7b659e3d92be802f103788c19e10d98a3bcbf724a4`.
- Verificar os modelos BR2/SU2B/BC4 nas duas células e marcador; BC4B → BC4 está aprovado como mapping versionado.
- Conferir fórmulas compartilhadas F27:F30, inland personalizado, resultados e fotos sem recorte herdado.
- Fixture: 3.600 → 4.800 peças/contêiner e R$ 3.997,06/ano nas premissas demonstrativas.
- Abrir no Excel desktop e testar individualmente exportar PPT, restaurar fórmulas, limpar, instruções e alternar modelo. Registrar o efeito de restaurar fórmulas sobre inland personalizado.

## Entregas posteriores, explicitamente adiadas

- Supabase, autenticação, autorização/roles, RLS, Storage privado e geração remota.
- Base oficial de HMC e vínculos com login.
- Modernização do wizard genérico de ideias.
- Evolução de importações: staging, diferenças entre versões, publicação transacional, concorrência e pacote PPL/BP real.
- Essas entregas mantêm as decisões do plano aprovado; não podem bloquear o uso manual local do Studio.

## Arquivos principais

- `src/features/package-studio/PackageStudioPage.tsx` e `package-studio.css`.
- `src/components/ui/WizardShell.tsx` e `wizard-shell.css`.
- `src/lib/package/`: cálculo, schema, imagens, rascunhos, manifesto, exportador e worker.
- `src/repositories/studio.local.ts`, `src/services/studio.service.ts`, `src/types/studio.ts`.
- `src/lib/package/package.test.ts` e `e2e/package-studio.spec.ts`.

O repositório já possuía muitas alterações de outras funcionalidades antes desta implementação. Preservar essas alterações; não restaurar arquivos em bloco.
