# Idea Lab visual playground

O seletor `Estilo visual` troca somente a apresentação. Dados, filtros, cálculos, autorização e navegação continuam compartilhados pela `IdeasLabPage`.

## Componentes incorporados

| Componente | Origem verificável | Arquivo local | Dependências | Renderização e adaptações |
| --- | --- | --- | --- | --- |
| `BentoGrid` e `BentoGridItem` | [Aceternity UI registry](https://ui.aceternity.com/registry/bento-grid.json) | `experimental/aceternity/BentoGrid.tsx` | React | Estrutura assimétrica do Innovation Lab; classes e helper `cn` adaptados ao escopo local. |
| `SpotlightCard` | [React Bits, commit d01aa914](https://github.com/DavidHDev/react-bits/tree/d01aa914dcbe76da8b2923ebf872b5c8b1066e4c/src/ts-default/Components/SpotlightCard) | `experimental/react-bits/SpotlightCard.tsx` | React | Métricas, mapa e ranking; API reduzida ao ponteiro, iluminação e movimento reduzido. |
| `NumberTicker` | [Magic UI, commit 1ab71dd](https://github.com/magicuidesign/magicui/blob/1ab71ddd0e5f314c16e978c702aa95de86f93fc4/apps/www/registry/magicui/number-ticker.tsx) | `experimental/magic-ui/NumberTicker.tsx` | `motion` | Contagens nas duas experiências; recebeu locale `pt-BR` e respeita `prefers-reduced-motion`. |
| `DataGrid` | [MUI X Data Grid](https://mui.com/x/react-data-grid/) | `experimental/mui/ModernAnalyticsGrid.tsx` | `@mui/x-data-grid`, `@mui/material`, Emotion | Registro de oportunidades do Modern Analytics; tema local, linhas ligadas aos detalhes existentes. |

## Dependências adicionadas

- `@mui/x-data-grid`
- `@mui/material`
- `@emotion/react`
- `@emotion/styled`

Aceternity UI, React Bits e Magic UI distribuem estes componentes como código-fonte. Os arquivos foram obtidos dos repositórios/registry oficiais, adaptados dentro desta feature e documentados em `THIRD_PARTY_NOTICES.md`.

## Diagnóstico TLS

O npm oficial está acessível com `strict-ssl=true`. O endpoint do registry shadcn/Aceternity falhou atrás da inspeção corporativa Zscaler (`self-signed certificate in certificate chain`; Schannel `CRYPT_E_NO_REVOCATION_CHECK`). Nenhuma validação TLS foi desativada e nenhuma configuração global foi alterada. A alternativa segura foi obter os fontes públicos oficiais sobre conexões TLS válidas e fixar os commits acima.

## Persistência

A escolha fica em `localStorage`, chave `idea-lab:visual-style:v1`. Valores inválidos retornam a `enterprise-forest`.
