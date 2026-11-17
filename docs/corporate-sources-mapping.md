# Fontes corporativas e cálculo de saving por PN

Levantamento de 13/11/2026. Este documento registra as fontes recebidas e as regras de negócio explicadas pelo responsável. A etapa atual salva e prepara dados para integração; não publica registros nos bancos do aplicativo.

## Acervo local

Os sete originais estão copiados em `data/corporate-sources/`, pasta já excluída do Git. O manifesto local contém caminho original, cópia, tamanho, SHA-256, status de leitura, abas, células mescladas e amostras com coordenadas. Cada aba legível possui um JSONL com linhas físicas, coordenadas, valores e fórmulas/resultados disponíveis. Os originais permanecem preservados nas cópias.

| Fonte | Função informada | Resultado da leitura |
| --- | --- | --- |
| MCE_Outubro_2026ATUALIZADO | Ideias implementadas, LI5; referência para conciliação financeira | Copiado; contêiner Office criptografado, layout pendente |
| PC Dept Cost Saving - Ideas list | Histórico geral das ideias, aba COST SAVING IDEAS (ALL) | Copiado; 12 abas mapeadas |
| SAP COM OCN | Produção realizada e dimensões para filtrar veículos/OCNs por mês | Copiado; contêiner Office criptografado, layout pendente |
| BP 2026 1 | Volume planejado por modelo/motorização e demais dimensões disponíveis | Copiado; contêiner Office criptografado, layout pendente |
| PPL SU2b FL, 27MY 115ps + SUAPE | Aplicação dos PNs em configurações SU2b | Copiado; contêiner Office criptografado, layout pendente |
| PPL BR2, 27MY fevereiro 2026 v4 | Aplicação dos PNs em configurações BR2 | Copiado; contêiner Office criptografado, layout pendente |
| PPL BC4b, 5DR & CUV V7 | Aplicação dos PNs em configurações BC4b | Copiado; contêiner Office criptografado, layout pendente |

Os seis arquivos possuem assinatura OLE e stream EncryptedPackage; não são XLSX ZIP legíveis pelo ExcelJS. Não foi encontrada sessão do Excel conectada. A causa específica da proteção não foi determinada. Para mapear suas células, são necessárias exportações legíveis pelo processo autorizado da empresa. O papel dessas fontes está definido pelo relato; seus nomes de abas, colunas, filtros e totais ainda não foram confirmados.

O print Full Spec Code também foi preservado no acervo como referência, com transcrição estruturada. As correções 1P/BC4b e exclusão XCV vêm da instrução do responsável, e não do print antigo.

## Lista de ideias: mapeamento confirmado

Aba `COST SAVING IDEAS (ALL)`, cabeçalho na linha 1. Foram preparados **1.041 registros com título**, preservando a linha de origem. Os JSONLs mantêm também as linhas sem título, sem descartá-las do acervo.

| Colunas | Conteúdo | Destino lógico |
| --- | --- | --- |
| A–D | Dept., Type, TDC Type, No | Departamento, classificações e número original |
| E | MBI ID | Identificação externa; requer validação e conciliação |
| F–H | KD System, Squad, Responsible | Indicador KD, squad e responsável |
| I–J | Idea Title, Description | Título e descrição |
| K | Part Number | Lista de PNs afetados; preservar texto original |
| L–O | Model, Category, LI Status, PC Status | Modelo informado, categoria, estágio LI e status original |
| P–S | Idea EPI Date, Year, Month, EPI Date | Datas/ano/mês originais; não presumir equivalência entre as duas datas EPI |
| T–U | EO ID, ECR ID | Referências de engenharia |
| V | R$ per Year | Annual saving em BRL |
| W | R$ per Month | Referência de conferência; plano mensal recalculado como V/12 |
| X–Y | $ per Year, $ per Month | Valores em moeda alternativa, preservados sem conversão automática |
| Z–AB | Remarks, Rejection Comment, Categorização | Observações e motivos de rejeição |

Distribuição por ano: 2022 = 2; 2023 = 301; 2024 = 222; 2025 = 243; 2026 = 261; ausente = 12. Logo, não limitar o histórico a 2024 em diante.

Semântica de Year confirmada posteriormente pelo responsável: **ano da última atualização de status**, independente do ano de registro do MBI. O recorte inicial do aplicativo usa Year = 2026, incluindo MBIs antigos com última atualização em 2026. Preservar essa informação com precisão anual; não inventar datas exatas ou histórico de transições. Ver [plano da base de 2026](./app-update-2026-plan.md).

Categorias: PARTS = 448; PACKAGE = 516; PROCESS = 77. Status LI5 aparece em 197 **linhas**, não necessariamente 197 ideias distintas. A lista apresenta 56 grupos de valores MBI repetidos, incluindo o marcador W/O; 13 linhas sem MBI; 232 sem PN; 231 com múltiplos PNs delimitados explicitamente; 37 sem annual saving numérico. Há 734 células de fórmula com resultado nulo/ausente na aba principal. Nulos não viram zero e fórmulas não são recalculadas pelo extrator.

A preparação separa PNs apenas por quebra de linha, `|`, `;` ou vírgula, preservando espaços e hífens internos. Formatos fora do padrão usual são sinalizados para revisão. Ela não presume que todos os tokens sejam PNs válidos. MBIs repetidos permanecem separados: podem representar detalhamentos por PN, modelo ou valores diferentes; não somar nem deduplicar sem conciliação.

## Abas auxiliares disponíveis na mesma lista

As 12 abas foram exportadas integralmente. As demais são: `2026 PC COST INNOVATION KPI`, `Gráfico Dinamico`, `2026 PC COST INNOVATION KPI (2)`, `Area`, `TDC account`, `MCE (LI5) pending`, `MCE Key person`, `MCE (LI5)`, `Planilha2`, `MCE PROD`, `MCE (LI5) (2)`.

Em `MCE (LI5)`, a linha 1 traz: C = MBI, G = Category, H = PN, I = Idea, J = LI Status, K = Idea date, L = EPI/Start date, M = R$/Year, N = R$/Month, O = Annual Volume, P/Q = R$/Car por semestre, S = Model, T/U = Plan/Result, X:AI = plano jan–dez, AK:AV = saving jan–dez. A coluna R possui conteúdo adicional em algumas linhas apesar do cabeçalho genérico. Há registros LI4 nessa aba: o nome da aba não é prova de implementação.

Em `MCE (LI5) (2)`, as posições mudam: plano Y:AJ, realizado AM:AX. Em `MCE (LI5) pending`, o cabeçalho é composto nas linhas 3–4 e os intervalos também mudam. Portanto, não reutilizar índices fixos entre essas abas.

Em `MCE PROD`, a linha 1 traz A = MBI, B = PN, C:N = produção jan–dez, O = total. Há fórmulas com `#REF!`; esta aba serve como evidência histórica e conciliação, não como substituição automática da produção SAP.

## Modelo de dados para integração

Manter fontes e importações versionadas. Cada registro precisa referenciar hash, aba e linha original. Separar: ideia; vínculos ideia–PN; configuração de veículo; aplicação PN–configuração com quantidade; BP detalhado; produção SAP; estimativa de participação por OCN; memória de cálculo por ideia/mês.

A mesma peça pode estar nas três PPLs. As chaves de configuração precisam incluir fonte/projeto e versão para evitar colisão. Antes da integração, revisar a seleção atual de versão PPL do módulo: selecionar uma versão global pode ocultar os demais projetos. Uma atualização SU2b não pode desativar BR2 e BC4b.

## Full Spec Code e filtro de produção

Decompor o exemplo `GHS6K2GFF` em projeto GH, carroceria S6, motor K2, tipo G, combustível F, transmissão F. Manter código completo e componentes originais. O OCN constitui outra dimensão; não pode ser inferido exclusivamente desse model index.

Regras recebidas: GH → BR2; JB → SU2b; **1P → BC4b**. Excluir XCV dos cálculos correntes. O print mostra CV → Creta; tratar também esse legado como fora do escopo corrente, preservando seus registros históricos. Não aplicar filtro por substring sobre a Full Spec inteira: comparar o campo projeto após decomposição. Demais códigos não reconhecidos exigem revisão.

O print distingue S4 sedan, S6 hatch e W5 wagon; motores K2/K5/D2/D5/D6/2G/2J; tipo 6 DOHC MPI e G TGDI; combustível 1 gasolina e F flex; transmissão 5/7 manuais, F 6AT, V CVT, U DCT. **Flex não significa produção separada de carros a etanol ou gasolina**. BC4b CUV e códigos adicionais dependem das PPLs reais; não atribuir um código sem evidência.

Usar conjuntamente projeto, carroceria, motor, tipo, combustível, transmissão, mercado e OCN quando relevantes. Os códigos curtos de campos distintos não são intercambiáveis. Usar a quantidade efetiva de peças por veículo; uma quantidade 2 deve multiplicar tanto o volume anual quanto o mensal.

## Cálculo de volumes

1. Consultar o PN nas PPLs ativas de cada projeto e obter a união das configurações/OCNs aplicáveis.
2. Cruzar com os detalhes do BP na granularidade efetivamente disponível. Subtotais e totais são apenas conferência.
3. Se o BP não contém OCN, calcular no SAP a participação **conjunta** das configurações aplicáveis dentro do mesmo grupo BP (projeto, carroceria, motorização, transmissão, mercado e demais dimensões disponíveis): `share = produção elegível / produção total do grupo`.
4. Aplicar `volume planejado PN = volume BP do grupo × share × quantidade por veículo`, somando os grupos pertinentes uma única vez. Para cobertura integral comprovada, share = 1. Sem denominador ou compatibilidade de escopo, resultado pendente, sem inventar participação.
5. Para o realizado, filtrar a produção SAP pelas configurações aplicáveis e somar por mês; multiplicar por quantidade por veículo. O mesmo veículo não deve ser contado duas vezes para o mesmo PN quando vários critérios PPL o alcançam. Se o SAP for agregado, deduplicar aplicações e identificar linhas de produção pela chave real da extração, sem presumir disponibilidade de VIN.

O período SAP usado para estimar shares precisa estar registrado e ser representativo. Preferir o último período fechado disponível e fixá-lo na memória do cálculo para evitar reescrever estimativas históricas. Essa escolha operacional ainda requer definição com o responsável. Shares obtidos do SAP são **estimativas**, não BP oficial por OCN. Não multiplicar marginais independentes de motor, câmbio e OCN; isso inventaria uma distribuição conjunta.

## Cálculo financeiro

Para um PN: `planejado mensal = annual saving / 12`; `saving unitário = annual saving / volume anual planejado do PN`; `realizado mensal = saving unitário × volume real mensal do PN`. Zero de produção confirmado gera zero; ausência de dado permanece ausente. Volume anual zero/ausente impede a divisão.

Para vários PNs, executar os vínculos e volumes para cada PN e somar as contribuições financeiras **depois de definir a base de saving**:

- Se há annual saving individual por PN, calcular cada contribuição com seu próprio valor e somar.
- Se existe apenas annual saving total da ideia, é necessário um rateio documentado, ou evidência de benefício unitário igual para todos os PNs. Sob essa hipótese explícita, `valor unitário comum = saving total / soma dos volumes anuais dos PNs`, e realizado = soma de cada volume mensal × valor comum. O annual saving total não pode ser repetido para cada PN.
- PNs antigos/novos substitutos não devem ser somados como peças simultâneas sem validar vigência e aplicação.

Manter o plano-base uniforme por 12 como solicitado. EPI, alterações de valor unitário por semestre e eventual proporcionalidade no mês de implantação precisam aparecer como ajustes separados e justificados; não alterar silenciosamente essa regra. O realizado de uma ideia implementada usa somente períodos de vigência; o tratamento de datas dentro do mês ainda precisa ser definido. Ideias PROCESS sem PN dependem de método próprio, sem forçar vínculo de produção.

## Relação com o aplicativo atual

O módulo de volume existente está descrito em [part-volume.md](./part-volume.md). Ele já estima volume PPL × BP, valida granularidade e preserva incertezas. Ainda não oferece o fluxo completo descrito aqui: importação SAP, share conjunto derivado de SAP, preservação simultânea das PPLs por projeto, vínculo financeiro ideia–múltiplos PNs e realizado mensal automático precisam de integração posterior com os layouts legíveis. As fontes não foram carregadas como dados oficiais do piloto.

## Reprodução do levantamento

Na raiz do aplicativo, com as dependências instaladas:

```powershell
node scripts/map-corporate-sources.mjs
node scripts/prepare-ideas-source.mjs
```

O primeiro script salva as cópias e gera `data/corporate-sources/manifest.json` e JSONLs. O segundo prepara `ideas/ideas.normalized.json` e `ideas/quality.json`. São arquivos locais de preparação; não importações aprovadas no app.

Para usar exportações autorizadas em outros caminhos, fornecer ao primeiro comando um arquivo JSON com IDs (`mce`, `ideas`, `sap`, `bp`, `ppl-su2b`, `ppl-br2`, `ppl-bc4b`) e caminhos absolutos. Exemplo: `node scripts/map-corporate-sources.mjs data/authorized-paths.json`. Não versionar esse arquivo local. Reler os dados preparados após atualizar o manifesto.

Pendências concretas: leitura das seis fontes protegidas; confirmação de colunas/chaves/unidades e janela SAP; conciliação de MBIs repetidos; definição de saving por PN/rateio; confirmação de vigências e códigos atuais das três PPLs; homologação antes de alimentar o app.
