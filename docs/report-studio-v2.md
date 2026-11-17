# Report Studio V2 — auditoria e plano

## Fontes e consumidores

- O módulo existente é `src/features/reports/reportModel.ts`, consumido por `ReportsPage.tsx`, `excelReport.ts` e `src/lib/pdf/reportGenerator.ts`.
- `AppSnapshot` contém ideias, squads, uma série `monthlySavings` do exercício ativo e, opcionalmente, dados MCE e créditos anuais. `Idea` contém valores globais por ideia, origem histórica, aprovação anual e histórico de status. `ReportFilterRequest` contém os filtros de relatórios. Não existe série mensal consolidada de todos os exercícios no snapshot.
- O backend limita o snapshot para membros do squad em `src/lib/permissions/scope.ts`. O Report Studio usa apenas esse snapshot já limitado. Perfis ADMIN e MANAGER recebem visão gerencial; membros recebem dados do próprio squad.
- A interface já usa componentes internos, Recharts e gráficos CSS. PDF usa jsPDF; Excel usa ExcelJS. O PNG usa `html-to-image`.

## Problemas encontrados

1. O filtro de período admitia ideias sem data.
2. Rankings substituíam forecast zero por expected.
3. A seleção do próprio responsável alternava entre ID e nome, podendo atribuir homônimos.
4. A série mensal do exercício ativo podia aparecer como se fosse de outro exercício.
5. Valores por ideia e valores mensais eram apresentados sem explicitar a base temporal.
6. A página não oferecia experiência visual independente para exportação PNG.

## Plano implementado

1. Centralizar métricas e a definição de unidades no modelo puro, com data de referência explícita, IDs estáveis e squad de origem.
2. Separar totais por ideia dos totais mensais, e disponibilizar série mensal apenas para o exercício presente no snapshot.
3. Oferecer Executive, Analytical e Visual Report sob a rota existente, preservando PDF, Excel e histórico.
4. Exportar o canvas visual em quatro formatos, aguardando fontes e pintura antes da captura.

## Limite dos dados

O snapshot não contém séries mensais consolidadas para exercícios anteriores. Nesses exercícios, o Report Studio mostra ideias históricas por data de criação, aprovação, implementação ou origem, e informa que a série mensal não está disponível. Valores globais registrados na ideia não são tratados como lançamentos mensais, e rateios da aprovação anual não são somados de novo ao valor original.
