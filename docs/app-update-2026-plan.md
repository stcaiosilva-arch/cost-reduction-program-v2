# Plano de atualização do aplicativo — base de 2026

## Objetivo e estado atual

Planejar a substituição dos dados demonstrativos por dados corporativos, começando pela seleção das ideias de 2026. A preparação local está pronta; o banco operacional e o comportamento do app ainda não foram alterados nesta etapa.

Fonte: aba COST SAVING IDEAS (ALL), com 1.041 linhas com título preparadas e rastreadas. Ver [mapeamento das fontes](./corporate-sources-mapping.md).

## Decisão sobre o significado de 2026

Critério confirmado pelo responsável: **Year é o ano em que ocorreu a última atualização de status da ideia**. O recorte adotado é coluna Q, Year = 2026, incluindo MBIs registrados em anos anteriores. A comparação abaixo serve apenas para distinguir os conceitos:

| Critério | Linhas de origem | MBIs distintos |
| --- | ---: | ---: |
| Coluna Q, Year = 2026 | 261 | 205 |
| Ano contido no MBI = 2026 | 186 | 167 |

As 186 linhas com MBI 2026 estão dentro do recorte Year 2026. As outras 75 linhas têm MBIs anteriores e última atualização de status em 2026. Elas pertencem ao escopo confirmado; essa diferença de anos não é inconsistência cadastral. Não inferir o ano pela data da importação, por EPI ou por createdAt.

O arquivo local `data/corporate-sources/ideas/ideas.2026.json` contém o recorte pelo critério confirmado. Mantém todos os status e as linhas repetidas; a seleção não implica homologação dos demais campos ou importação operacional. O relatório `quality.2026.json` identifica registros de anos anteriores, repetições e pendências.

## Resultado do primeiro filtro: Year = 2026

| Status original | Linhas |
| --- | ---: |
| LI2 | 36 |
| LI3 | 60 |
| LI4 | 16 |
| LI5 | 72 |
| LI6 | 77 |
| Total | 261 |

Categorias: PACKAGE = 125; PARTS = 119; PROCESS = 17. Todas as 261 linhas possuem MBI em formato canônico. Existem 26 grupos de MBIs repetidos, 8 registros sem PN, 83 com múltiplos PNs explícitos e 8 sem annual saving numérico. Onze registros não possuem squad utilizável (10 com hífen e 1 em branco).

As 261 linhas não são 261 ideias únicas, e os 205 MBIs distintos ainda precisam ser conciliados. Não somar annual saving por linha antes de distinguir valores totais repetidos de contribuições individuais.

## Etapa 1 — Homologar a base selecionada

1. Aplicar o critério confirmado Year = 2026 (última atualização de status), guardando critério, hash e linhas de origem. Manter os 75 registros com MBI de anos anteriores.
2. Revisar MBIs repetidos, títulos, status, annual saving, categorias e PNs. Consolidar uma ideia com vínculos aos seus detalhes quando comprovado; preservar conflitos para revisão. Não aplicar regra cega de primeira/última linha.
3. Mapear squads e responsáveis para os cadastros existentes. Manter casos desconhecidos visíveis como pendentes, sem atribuir um squad arbitrário.
4. Preservar annual saving desconhecido como desconhecido. Zero informado continua zero.
5. Gerar preview de inclusões, atualizações, conflitos e exclusões do recorte, com acesso às linhas originais.

Saída: base selecionada e conciliada para importação, com contagens de linhas e de ideias separadas. A proteção das outras seis planilhas não impede essa etapa.

## Etapa 2 — Adaptar os contratos e a importação

Mudanças propostas, ainda não implementadas:

- Guardar lastStatusUpdateYear (Year da fonte) e ano de registro MBI separadamente. Filtrar esta base por lastStatusUpdateYear = 2026. Manter createdAt para uma data de criação conhecida, sem inventar 01/jan ou usar a data da importação como criação da ideia.
- Manter origem da importação, hash, aba e linha nos detalhes importados. Usar identidade interna estável da ideia e vínculos de detalhe; MBI repetido não pode sobrescrever outra linha silenciosamente.
- Representar LI6/Rejeitada explicitamente, preservar motivo e histórico. O normalizador atual suporta LI1–LI5 e converte valores desconhecidos para LI1; o legado LI6 Rejected também vira LI1. Corrigir contratos, normalização, filtros, banco e validações antes de importar LI6. Os códigos LI2–LI5 da planilha também precisam de mapeamento explícito para os rótulos do app.
- Criar vínculos ideia–PN, preservando PN original e chave normalizada de pesquisa. O contrato Idea atual não possui uma lista própria de PNs afetados.
- Estender o fluxo de importação com preview e chaves de detalhe: o importador local atual mescla ideias por MBI, o que pode descartar desdobramentos da fonte.
- Tornar reimportações do mesmo arquivo/critério idempotentes. Alterações devem gerar histórico de origem e apontar conflitos com edições manuais.

Priorizar o backend LAN usado no piloto e manter os contratos dos demais providers compatíveis. Verificar o modo efetivamente ativo antes de executar qualquer importação.

## Etapa 3 — Aplicar o recorte de forma consistente

Usar a mesma seleção de ideias na listagem, contadores dos estágios, cards, dashboard, squads, relatórios e exportações. O filtro atual da listagem contém texto/status/tipo/squad, sem ano; filtrar apenas as linhas visíveis deixaria contadores e indicadores inconsistentes.

LI6 permanece consultável no histórico do recorte e em contagens de rejeição. Não entra como ideia ativa, aprovada ou implementada, nem como saving realizado. Planejamento financeiro e KPIs devem deixar claro quais estágios participam de cada total.

Separar ano de registro MBI, ano da última atualização de status e mês/ano financeiro. Neste primeiro lançamento, selecionar o catálogo pela última atualização de status em 2026. Esse recorte não significa todas as ideias que geraram saving em 2026: uma ideia sem mudança de status nesse ano ainda pode produzir efeitos financeiros. Em futuras atualizações, derivar o ano da última mudança de status de sua data; uma edição de descrição ou PN não deve mudar esse ano.

## Evolução futura — datas de cada status

Guardar um evento por mudança de status, vinculado à ideia, com status anterior, novo status, data efetiva da mudança, autor quando conhecido, origem e observação. Separar data efetiva do evento da data técnica em que foi registrado/importado. Preservar todas as transições, inclusive retorno a um estágio e nova entrada no mesmo status; não limitar o histórico a uma única coluna de data por estágio.

O modelo atual já tem StatusHistory com status, date, author e note. A implementação deve evoluir esse histórico e sua persistência compartilhada, evitando criar dois históricos concorrentes. O estado atual deve ser coerente com o último evento efetivo, com ordenação determinística para eventos com a mesma data.

Na migração, Year = 2026 comprova apenas o ano da última atualização; não comprova dia, mês ou datas dos estágios anteriores. Preservar precisão anual e a origem desse dado, sem fabricar timestamps ou transições. Month, se preenchido, só deve refinar essa precisão após confirmar seu significado. O histórico detalhado começa com datas comprovadas ou com as mudanças registradas pelo app. Consultas futuras podem distinguir "última atualização em 2026" de "teve alguma transição em 2026"; são filtros diferentes.

Saída: navegação e indicadores consistentes com a base homologada, sem excluir o acervo de outros anos.

## Etapa 4 — Integrar produção e saving

Após obter versões legíveis de MCE atualizado, SAP, BP e das três PPLs:

1. Conciliar as ideias selecionadas com o MCE por identificação e vigência. LI5 da lista geral é uma indicação, não conciliação financeira concluída.
2. Ativar PPLs por projeto simultaneamente; corrigir a consulta atual que seleciona apenas a última PPL global.
3. Resolver PN → aplicações/configurações → OCNs, com GH/BR2, JB/SU2b e 1P/BC4b, excluindo XCV conforme regra recebida.
4. Estimar volume BP por aplicação usando participações conjuntas observadas no SAP, com período e confiança registrados.
5. Calcular plano mensal = annual saving/12 e realizado = saving unitário × volume mensal aplicável, com quantidade por veículo e vigência.
6. Consolidar múltiplos PNs com annual saving por PN ou rateio justificado, sem repetir o total da ideia para cada PN.

Essa integração depende dos layouts e das unidades das fontes protegidas. PROCESS sem PN terá método de apuração próprio.

## Critérios de aceite e publicação

- Seleção reproduzível conforme o critério de ano confirmado, sem usar datas técnicas como substitutas.
- Contagens reconciliadas da fonte ao preview e do preview ao banco; linhas detalhadas e ideias consolidadas identificadas separadamente.
- Rejeitadas continuam rejeitadas; LI2–LI5 conservam seus estágios; valores ausentes não se tornam zero.
- PNs e detalhes repetidos sobrevivem à importação sem sobrescrita silenciosa e sem somar saving duas vezes.
- Reimportação idêntica não duplica dados; permissões de consulta/importação permanecem vigentes.
- Listagem, cards, dashboard e relatórios produzem os mesmos resultados para o mesmo escopo e permissões.
- Snapshot de recuperação antes da importação operacional; validar em base de teste antes de aplicar ao piloto compartilhado. Não executar reset genérico, pois cadastros e dados manuais podem existir.
- Testes direcionados de seleção, normalização de status, conciliação, idempotência e indicadores; typecheck e build na implementação. Teste de cálculo de saving após integrar fontes reais.

## Reprodução do recorte confirmado

```powershell
node scripts/filter-ideas-year.mjs 2026
```

O script cria apenas arquivos de preparação na pasta local ignorada pelo Git. O critério de ano está confirmado; conciliação dos registros e integração permanecem planejadas. Nenhuma importação operacional foi executada.
