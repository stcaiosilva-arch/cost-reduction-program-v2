# Annual Part Volume Calculator

Ferramenta disponível em `/part-volume`, no menu Financeiro. No modo mock, pesquise `28270 07BE0` ou `2827007BE0`, BP 2026: **13.214 peças/ano**. Os dados demo incluem BC4b e SU2b.

## Arquitetura

`PartVolumePage → usePartVolume → DataService → DataRepository → MockDataRepository / SupabaseDataRepository → Dexie / PostgreSQL`.

O contrato `DataRepository` estende `PartVolumeRepository`. As implementações herdam classes auxiliares de persistência para manter o código organizado, usando a fábrica de provider existente. A UI não acessa Dexie nem Supabase. `AppSnapshot`, `DataProvider`, ideias e MCE não carregam a PPL; dados da peça selecionada e o BP do ano são consultados sob demanda. O universo de configurações da versão PPL é recuperado para verificar cobertura de granularidade. Resultados são calculados por funções puras e não são armazenados.

### Arquivos criados

- `src/types/part-volume.ts`: peças, configurações, aplicações, BP, mappings, importações, preview, catálogo e resultado auditável.
- `src/lib/part-volume/`: `normalizer`, `matcher`, `grouping`, `confidence`, `calculations`, `validation`, `workbook` e testes.
- `src/features/part-volume/`: página, hook, resultado, importação, regras, estilos, entrada do módulo e testes de UI.
- `src/repositories/part-volume.local.ts` e `part-volume.supabase.ts`: persistência equivalente e consultas específicas.
- `src/mocks/part-volume.ts`: fontes demo versionadas.
- `public/examples/part-volume-ppl.csv` e `part-volume-bp.csv`: arquivos de referência; os meses BP são demonstrativos, com o total colocado em janeiro.
- `supabase/migrations/20261009120539_part_volume_calculator.sql`: schema, constraints, índices, RPCs e RLS.
- `supabase/tests/part_volume.test.ts`, `src/repositories/part-volume.local.test.ts`, `e2e/part-volume.spec.ts`: persistência, segurança e fluxos de navegador.

### Arquivos existentes ampliados

`src/repositories/contracts.ts`, `mock.repository.ts`, `supabase.repository.ts`, `src/services/data.service.ts`, `src/lib/database/localDb.ts`, `src/lib/import/workbook.ts`, `src/lib/permissions/index.ts`, `src/app/router/AppRouter.tsx`, `src/app/layouts/AppShell.tsx` e `README.md`. A suíte Vitest limita a concorrência a quatro workers para reduzir contenção de jsdom/ExcelJS/PGlite. A primeira rota lazy do teste de ideias aguarda até cinco segundos pela transformação/carregamento dos módulos. O seletor EPI Date do E2E existente foi limitado ao diálogo para não atingir os botões de filtro da tabela MCE.

### Operações

Repository: `getPartVolumeCatalog`, `searchPartVolumeParts`, `getPartVolumeData`, `previewPartVolumeImport`, `importPartVolume`, `savePartVolumeMapping`.

DataService adiciona autorização por operação, leitura compartilhada de arquivos, preview com hash SHA-256 do arquivo + opções/planilha e `calculatePartAnnualVolume`. `usePartVolume` gerencia busca, sugestões, loading, erros e descarte de respostas obsoletas.

## Motor de cálculo

1. Normaliza texto para comparação, preservando PN e atributos originais.
2. Aplica apenas aliases cadastrados. Não presume correspondência de BT/EC/ET com Body/Engine/Transmission, nem de 6AT/7DCT/CVT com AUTOMATIC.
3. Consulta candidatos usando índices Map/Set por dimensão.
4. Agrupa aplicações na granularidade **original do BP**; mappings de classe não colapsam linhas distintas 6AT/CVT.
5. Usa uma linha BP uma única vez, independentemente do número de aplicações/trims.
6. Quantidades conflitantes ou detalhes duplicados produzem AMBIGUOUS. Dimensões desconhecidas e cobertura parcial produzem UNRESOLVED.
7. Multiplica volume BP × quantidade por veículo, e um share documentado quando aplicável.

`ANY` é universal explícito. `UNKNOWN` e `EMPTY` são ausentes, nunca wildcards resolvidos. `NOT_APPLICABLE` é um valor concreto. Se o BP especifica uma dimensão e a PPL a desconhece, o cálculo não é exato.

Os nomes amigáveis dos cabeçalhos PPL são restrições de trim quando não existe metadado Trim. Para cabeçalhos meramente descritivos, forneça uma linha Trim=ANY somente com evidência de aplicação universal.

EXACT: compatível sem premissa. AGGREGATED: aplicações agrupadas sem duplicação e com cobertura suficiente. ESTIMATED: share documentado. UNRESOLVED: granularidade/dados insuficientes. NO_MATCH: aplicações sem linha BP. AMBIGUOUS: inconsistência de quantidade/detalhes.

Cobertura integral de trims exige todas as configurações compatíveis com a linha BP e a declaração explícita de universo PPL completo na importação. Shares tratam uma única dimensão/subconjunto; múltiplas parcelas ou fatores independentes permanecem não resolvidos. Não são somados shares sobrepostos nem presumida independência.

Somente DETAIL participa da demanda. SUBTOTAL/TOTAL/GRAND_TOTAL servem para conferência. Quando os 12 meses estão presentes, o anual é a soma mensal; diferenças em relação ao TOTAL são warnings, incluindo arredondamento. Quando só existe TOTAL, o anual é calculável e os meses permanecem ausentes. Zero é válido. Se houver qualquer aplicação não resolvida, o total anual completo permanece nulo e um subtotal resolvido é identificado separadamente.

## Importação

O leitor XLSX/CSV existente foi ampliado com `readImportMatrices`, preservando linhas físicas, células mescladas e resultados de fórmulas. O importador anterior continua usando `readImportFile`, baseado no mesmo leitor.

PPL: escolha planilha, linha P/NO, início dos metadados, primeira coluna das configurações, mapeamento de colunas e, quando necessário, linhas que representam cada dimensão. Valores padrão não substituem valores presentes. Quantidades positivas são preservadas; vazios, `-` e zero não geram aplicação. Quantidades inválidas e aplicações conflitantes bloqueiam a confirmação.

BP: escolha ano, cabeçalho e mapeamento de dimensões. Detecta meses em português/inglês, números agrupados, linhas detalhadas e totais. Preenche grupos explícitos sem herdar motor/transmissão entre modelos diferentes. Linhas subtotal interrompem heranças. Valida somas mensais e totais versus detalhes quando há escopo reconhecível.

O preview mostra erros, warnings, inclusões/atualizações de chaves e amostras. Warnings exigem revisão. Cada importação publica uma **versão completa**, não um patch incremental: ausências na nova versão deixam de participar dos cálculos. Fontes anteriores permanecem armazenadas e identificadas no histórico; consultas usam a PPL mais recente e o BP mais recente de cada ano. Reimportar os mesmos bytes/opções é idempotente. PN com chaves de pesquisa colidentes não são unidos; o usuário deve selecionar o original.

Limites: 15 MB por arquivo e 2 milhões de células por planilha. Formatos não reconhecidos precisam de mapeamento explícito. Layouts reais devem ser homologados pelo responsável; não existem equivalências corporativas inventadas no seed.

## Persistência e segurança

Dexie v6 adiciona tabelas normalizadas de volume sem modificar as stores antigas. O Supabase usa seis tabelas: `part_volume_parts`, `part_volume_vehicle_configs`, `part_volume_applications`, `business_plan_entries`, `part_volume_mapping_rules`, `part_volume_imports`.

PKs/FKs mantêm aplicações dentro da mesma versão. Payloads tipados ficam em JSONB, com campos gerados/indexados para pesquisa de PN e dimensões BP, checks de volumes e índice único para DETAIL canônico por versão. Importações são transacionais. RPCs são SECURITY INVOKER e não contornam RLS. O backend atribui o autor autenticado e recalcula contagens.

Permissões: `partVolume.view`, `partVolume.manageData`, `partVolume.importPpl`, `partVolume.importBusinessPlan`, `partVolume.manageRules`. ADMIN e PRODUCTION_CONTROL gerenciam; VIEWER consulta; Squad roles não acessam. Perfis inativos e anon não acessam. Menu, rota, serviço e RLS refletem essas regras. Referência consultada: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).

Para o provider Supabase, aplique a nova migration depois das anteriores no projeto de destino e publique o frontend correspondente. A migration foi preparada para testes locais com PostgreSQL/PGlite; sua existência no repositório não significa aplicação remota. `setup.sql` é o bootstrap histórico e não substitui a execução das migrations posteriores.

## Validação e próximos passos

```sh
npm run typecheck
npm run lint
npm run test
npm run build
npm run test:e2e
```

Os testes incluem os cenários obrigatórios de qty 1/2/6, referência 13.214/26.428/35.900, mensal/anual, ANY, zero, granularidade, classes de transmissão, duplicidade, quantidades conflitantes, shares, importação, persistência, RLS e consulta/importação Playwright.

Próximos passos operacionais: aplicar a migration no destino, homologar PPL/BP reais e cadastrar mappings aprovados. Integrações com Ideas/MCE, distribuição por múltiplos shares e snapshots históricos de cálculos são evoluções futuras e não fazem parte deste MVP.

## Resultado das verificações

Suíte completa: **174 testes em 30 arquivos**, incluindo oito testes PostgreSQL/RLS. Playwright: **cinco fluxos aprovados**, abrangendo MCE, busca, importação e viewport mobile. Typecheck, ESLint e build de produção executados com sucesso. O build mantém avisos de tamanho dos bundles principais/ExcelJS. A migration foi executada em PostgreSQL local via PGlite; não foi aplicada no projeto Supabase remoto nesta tarefa.
