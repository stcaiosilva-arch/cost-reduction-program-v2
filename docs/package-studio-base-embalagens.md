# Package Studio — base de embalagens

O diretório inicial vem de `data/packaging-dimensions.csv`: 1.737 registros e 1.721 PNs, medidas em milímetros. O XLSX corporativo original permanece protegido e não é usado pelo navegador. A pasta `data` está ignorada pelo Git; a base estruturada autorizada é incorporada ao app em `src/lib/package/packaging-directory.json`.

Para substituir a base em uma entrega futura, exportar a mesma aba como CSV UTF-8, com os mesmos cabeçalhos, e executar `python scripts/import-packaging.py`. O script valida as colunas/números, preserva variantes e gera uma versão derivada do SHA-256 do arquivo. Esta entrega não inclui tela de atualização mensal. A busca funciona localmente, sem Supabase.

PNs repetidos são ordenados por APPLY DATA decrescente, depois LAST RECEIVED e linha original; datas vazias ficam por último. A seleção mostra a variante sugerida e permite trocar. BH/EG permanecem como referência, sem inferência de modelo. Medidas inválidas de middle box exigem confirmação explícita; quantidades diretamente no case preservam o produto peças/box × boxes/case.

As premissas novas ficam centralizadas em `premises.ts`: contêiner 12.000 × 2.300 × 2.550 mm, câmbio 5,81, inland USD 802,33 e ocean KR 5.400 / MX 1.500 / CH 5.700 / IN 6.000. O motor e o XLSM mantêm seu contrato de inland em BRL, convertido uma única vez. O exemplo de 3.600 → 4.800 peças/contêiner e demanda 1.600 resulta em R$ 4.003,95/ano.

Rascunhos retomados usam as premissas atuais e exigem nova revisão. Revisões concluídas preservam dados, custos e snapshot da referência selecionada. Registro pelo wizard salva ideia, revisão e Expected Saving em transação local, sem gerar Excel; saving negativo é preservado na revisão e não aplicado como economia esperada. O detalhe da ideia permite baixar o XLSM posteriormente e acessar acompanhamento. Os dados continuam restritos à persistência neste navegador.

O exportador preserva estilos, fotos, fórmulas e VBA conforme a allowlist existente. A abertura e execução das macros no Excel desktop continuam dependendo de homologação nesse aplicativo.

Validação em 15/10/2026: 230 testes em 38 arquivos aprovados (`npx vitest run --maxWorkers=2`); seis fluxos Playwright aprovados, incluindo seleção de embalagem real, variante alternativa, middle box incompleta, registro sem exportar, download posterior, retomada de fotos e layout de 360 px. Typecheck, lint sem avisos e build de produção aprovados. O build mantém os avisos de tamanho dos bundles principais/ExcelJS. As dependências do worker são pré-processadas pelo Vite para impedir recarga da página no primeiro download em desenvolvimento. Duas opções `exact` incompatíveis com Testing Library foram removidas de um teste existente do dashboard para liberar a compilação geral.
