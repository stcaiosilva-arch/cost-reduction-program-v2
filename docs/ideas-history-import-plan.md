# Plano de importação do histórico e evolução anual dos squads

Estado em 17/11/2026: limpeza operacional e carga provisória concluídas no banco LAN. A conciliação de identidades, origens, valores de MBIs repetidos e composições continua pendente. Complementa o [plano de 2026](./app-update-2026-plan.md), ampliando a análise para todo o acervo.

## Execução autorizada e implementada

Após autorização do responsável, foi implementado o fluxo LAN em **Importar dados → Histórico de ideias**: preparação da aba específica, sugestões de pessoas sem vinculação silenciosa, homologação de aliases e sucessores, conciliação por grupo MBI, importação aditiva por grupo, composições anuais preservadas, simulação e confirmação de rateio. Em 16/11, o responsável autorizou substituir as ideias fictícias por todas as linhas da planilha, mesmo com pendências. A carga foi feita em modo provisório: nenhum vínculo pessoal, ano de origem, data de aprovação ou saving conflitante foi inventado.

O preparo offline foi executado com a fonte atual: 1.042 linhas não vazias (1.041 com título), 941 grupos de conciliação e 71 nomes distintos. Há 573 grupos com ao menos um alerta e 33 nomes sem candidato único pela comparação de nomes. Essas contagens não significam ideias únicas homologadas. O arquivo de revisão contém instruções, pessoas/candidatos, grupos/pendências e linhas originais. Execuções futuras geram uma nova pasta de revisão para não sobrescrever anotações anteriores.

Comando de preparação (Node 24, a partir da raiz do aplicativo):

```powershell
node scripts/prepare-historical-import.mjs "caminho completo da planilha.xlsx"
```

O script de preparação somente lê a fonte e o banco operacional e escreve os artefatos de revisão. O envio da planilha no app grava a preparação compartilhada. A ação **Importar grupos com pendências** carrega um registro por grupo MBI e conserva as linhas e PNs; a homologação detalhada fica para depois. A importação individual homologada continua disponível.

LI6 foi incluído no contrato e na normalização local, mantendo rejeição. Datas desconhecidas permanecem sem data; a origem não é inferida de Year. Savings desconhecidos conservam `null` na proveniência e indicador de desconhecido no catálogo, sem fabricação de valor. O formato numérico legado continua usando zero técnico para compatibilidade; listagem, detalhe e PDF de ideias identificam a estimativa desconhecida. PNs de todas as linhas ficam preservados.

O servidor guarda a fonte original, gera backup da base antes da primeira importação da fonte e antes de aprovações anuais, e usa a fila/transação já existente. Revisões impedem homologações concorrentes obsoletas; reenvio do grupo já importado retorna a ideia existente. Reset de testes, exclusão de ideia histórica, edição direta de origem/rateio e importação genérica que apagaria a preparação ficam protegidos.

Os contadores e o saving do acervo por squad passam a ser recalculados a partir das ideias após a entrada de dados históricos. Uma aprovação repartida contribui apenas com a parcela do beneficiário, sem repetir seu total em cada squad. O quadro anual continua sendo a referência separada para o crédito da regra de transição e a meta de cada exercício.

Novas ideias criadas no app passam a registrar o exercício e squad de origem no servidor. Ideias ongoing com origem comprovada em 2026 usam a regra de transição em 2027. O rateio é congelado junto com LI4, data efetiva e histórico, em uma transação. Beneficiários recebem leitura da ideia, mantendo a edição restrita ao squad operacional. O quadro de crédito anual aparece no dashboard, squads e relatórios; PDFs executivos incluem a mesma apuração. Ele identifica os créditos da nova regra separadamente dos indicadores legados e do realizado/MCE.

Limites explícitos desta entrega: a regra disponível é somente 2026–2027, para LI2/LI3; LI1 aguarda definição. Composições homologadas e rateios não podem ser sobrescritos. Estorno, reabertura, troca da fonte por outra versão e atualização de grupo já importado exigem um fluxo de revisão posterior; atualmente bloqueiam em vez de alterar o histórico. Pessoas históricas podem integrar a composição sem login. Sucessores devem estar ativos e vinculados à pessoa original por identificador ou nome histórico exato. A regra para realizado, previsão e pontuação continua pendente. A integração financeira das demais fontes não foi implementada nesta etapa.

Próximas decisões após a carga: validar aliases e homônimos, indicar sucessores (inclusive João Correia), homologar composição/data de referência de 2026, comprovar origem e aprovação e conciliar os grupos repetidos. Cadastrar a composição de 2027 quando disponível. Essas decisões não foram inferidas da planilha.

## Diagnóstico conferido

Fonte da carga operacional: `data/corporate-sources/ideas/PC Dept Cost Saving - Ideas list.xlsx`, aba `COST SAVING IDEAS (ALL)`. SHA-256: `6709e4d5c97fffd4bc1f003e44d545a2f38f02714a240a060f878ae29465b519`. O hash `aa0ef55afa3bbee2e58199b9d77de5831dd1b5f5021f34e5230a5a420773c15f` identifica a revisão anterior, mantida como evidência.

| Year da fonte | Linhas com título | Sem squad utilizável | Sem responsável utilizável | Sem saving anual numérico |
| --- | ---: | ---: | ---: | ---: |
| 2022 | 2 | 1 | 1 | 0 |
| 2023 | 301 | 255 | 156 | 0 |
| 2024 | 222 | 168 | 8 | 0 |
| 2025 | 243 | 1 | 0 | 28 |
| 2026 | 261 | 11 | 0 | 8 |
| Ausente | 12 | 11 | 5 | 1 |
| Total | 1.041 | 447 | 170 | 37 |

Ausência inclui vazio, hífen, N/A e TBD. Zero numérico não é ausência. Há ainda uma linha não vazia sem título, a revisar antes de excluir da preparação.

Há 13 linhas sem MBI utilizável, 7 com MBI fora do padrão e 56 grupos de identificadores repetidos, incluindo o marcador inválido W/O. Esses grupos não representam automaticamente duplicatas descartáveis. Year=2026 contém 205 MBIs distintos para 261 linhas: LI2=36, LI3=60, LI4=16, LI5=72 e LI6=77.

O hash da preparação anterior difere do arquivo carregado. As contagens acima são do levantamento anterior e devem ser conferidas com a fonte operacional de hash `6709e4d5c97fffd4bc1f003e44d545a2f38f02714a240a060f878ae29465b519` antes de decisões individuais. Mesmas contagens não comprovam conteúdo idêntico.

Year é o ano da última atualização de status, conforme decisão já registrada. Não identifica criação, aprovação ou composição do squad. Ano do MBI deve ser identificado como ano de registro MBI; não comprova data de geração. Não usar EPI ou importação como data de aprovação.

O arquivo operacional é `src/mocks/local-db.json`, definido em `src/server/localDb.ts`. As 36 ideias fictícias foram removidas em 16/11. A limpeza removeu ideias, registros vinculados e demais blocos operacionais; preservou todos os perfis, `auth` (credenciais, sessões e onboarding), auditoria de usuários e os IDs e vínculos provisórios de squad dos perfis necessários para login. A composição fictícia em `snapshot.squads[].members` foi esvaziada, assim como `participants`. A execução comparou revisão e hash, criou backup restaurável e gravou pelo mecanismo transacional do servidor. O seed só é aplicado quando o arquivo não existe; a reinicialização não repopulou os dados fictícios.

Na tela **Importar dados → Histórico de ideias → Limpeza do banco**, a prévia e a ação administrativa continuam disponíveis para uma operação futura, que deve ser avaliada com cuidado porque a base agora contém ideias reais. O backup anterior à limpeza é `src/mocks/local-db.json.before-operational-cleanup-2026-11-16T20-37-30-207Z.bak`. O backup da base já carregada, anterior à correção do tipo das ideias, é `src/mocks/local-db.json.before-pending-type-correction-c2debe41-d9cc-489e-ad5f-16d8d993469b.bak`. Os backups contêm o JSON completo e exigem proteção equivalente à base. A planilha de revisão anterior em `data/corporate-sources/ideas/reconciliation/.../revisao-importacao.xlsx` continua como evidência.

A carga operacional inseriu **941 ideias cobrindo exatamente 1.042 linhas**, com IDs únicos e um registro por MBI canônico repetido. Todas têm pendências explícitas; 46 contas estavam presentes após a reinicialização e foram preservadas durante a correção de tipos. Nenhum crédito anual foi criado. Ideias sem squad utilizável foram associadas ao cadastro técnico `Squad pendente`, sem atribuir origem. O tipo foi conferido com a fonte: 408 `Parts`, 471 `Package` e 62 `Process`; tipo ausente ou conflitante permanece marcado como pendência. A revisão anterior do arquivo tinha o mesmo número de linhas e grupos, mas hash diferente; a evidência operacional é a fonte de hash atual.

A fila de pessoas agrupa grafias normalizadas e mostra linhas, MBIs, squads, anos, candidatos e decisão. Nomes completos únicos podem ser confirmados em lote; parciais únicos ficam sugeridos para confirmação individual; homônimos podem ser resolvidos por linhas. A identidade persistida usa ID de perfil, mantendo o nome original e permitindo ausência de conta e sucessor pendente. Em MBIs com várias linhas, a homologação exige classificar o saving como total repetido, soma de contribuições por PN ou total comprovado por outra evidência. Conflitos permanecem na fila até decisão explícita. O preview distingue importados, grupos com pendências e grupos sem alertas aguardando homologação. Reenvio da mesma fonte e do mesmo grupo é idempotente; o crédito anual é congelado no evento de aprovação.

## Regras recebidas e recomendações

Confirmado pelo responsável:

- Preservar a autoria de quem saiu do programa e permitir indicar um responsável sucessor.
- Ao aprovar uma ideia de exercício anterior, distribuir igualmente entre os squads distintos de destino das pessoas correspondentes no exercício da aprovação.
- A quantidade de pessoas em cada destino não muda sua fração. Três squads recebem 1/3 cada.
- Registrar LI4, data de aprovação e identificação de ideia originada em squad anterior e repartida.
- Na transição 2026–2027, considerar todos os participantes do squad de origem, e não apenas o responsável ou os participantes individuais da ideia. A composição exata e sua data de referência precisam ser homologadas.
- O sucessor designado também representa a pessoa substituída no rateio. Geralmente será alguém do próprio squad; isso não é uma restrição absoluta nem autoriza escolha automática.
- O programa reinicia a apuração de meta e resultado a cada exercício. O rateio de transição se aplica às ideias ongoing que forem aprovadas no novo exercício. Ideias já aprovadas não recebem novo crédito de aprovação apenas pela virada do ano.
- Para 2027–2028, considerar futuramente uma regra baseada nas pessoas vinculadas à ideia. Essa evolução não está definida nem deve ser ativada antecipadamente; guardar a versão da regra aplicada em cada transição.

Recomendação para homologar:

- Preservar squad e responsável originais como evidência histórica, inclusive quando não correspondem aos atuais. O squad informado na planilha fica inicialmente como **squad informado na fonte**; só classificá-lo como squad de geração após validação.
- Manter ideias anteriores a 2026 consultáveis. Ideias abertas entram em uma fila de regularização; aprovadas, implementadas e rejeitadas mantêm seu histórico, sem atribuição retroativa automática aos squads atuais.
- Congelar o rateio no evento de aprovação. Mudança posterior de equipe não recalcula aprovações anteriores. Correção administrativa exige motivo e nova versão auditável.
- Separar gestão operacional, autoria e crédito financeiro. A sucessão designada inclui representação no rateio, preservando autoria original e registrando escopo, vigência e responsável pela decisão. Não inferir sucessão a partir de uma simples edição do nome do responsável.

## Apuração anual e transição 2026–2027

O novo exercício começa com resultado de aprovação zerado e meta própria. O valor da meta precisa ser configurado para o exercício; a virada não apaga metas, resultados ou evidências dos anos anteriores e não exige que a meta financeira seja literalmente R$ 0.

Ideias ongoing permanecem no catálogo, com identidade, origem e histórico preservados. Ao serem aprovadas em 2027, geram crédito de aprovação de 2027, distribuído igualmente entre os squads distintos de destino da composição de origem homologada, considerando as substituições designadas. A simples passagem para 2027 não transforma previsão em resultado aprovado.

Como classificação inicial proposta, LI1–LI3 representam candidatas ongoing; LI4 e LI5 já aprovadas e LI6 rejeitadas não entram automaticamente no rateio de transição. Homologar o tratamento de LI1 antes da implementação. A condição ongoing depende do estado na virada, não apenas da coluna Year; uma ideia antiga sem mudança de status em 2026 ainda pode estar aberta.

Exemplo: ideia ongoing de 2026 aprovada por R$ 90.000 em 2027, com três squads de destino, gera R$ 30.000 de crédito aprovado para cada squad em 2027. Uma ideia já aprovada em 2026 não gera novo crédito em 2027 pela troca de composição. Eventual produção de saving realizado no ano seguinte pertence à apuração financeira/MCE, cuja regra permanece separada e não deve ser apagada nem presumida por essa decisão.

Para ideias abertas originadas até 2025, preservar a origem e homologar a composição ou cadeia de sucessão aplicável antes de incluí-las nessa transição; não usar automaticamente a composição de 2026 como prova da composição antiga.

## Modelo mínimo a evoluir no armazenamento local

Manter LAN_SHARED_JSON, fila de escrita e persistência atômica existentes. Planejar migração compatível e versionada; não trocar infraestrutura.

| Informação | Finalidade |
| --- | --- |
| Pessoa estável, nome original e aliases homologados | Identidade independente de ter conta ativa; vínculo opcional ao perfil cadastrado |
| Exercício e versão de composição do squad | Diferenciar Squad 06/2026 de Squad 06/2027, sem reaproveitar identidade histórica |
| Vínculo pessoa–squad com início e fim de vigência | Consultar pertencimento na data efetiva, inclusive mudança no meio do ano |
| Origem da ideia e composição histórica homologada | Guardar squad de origem e conjunto de pessoas usado para calcular destinos |
| Responsável atual e histórico de transferências | Operação cotidiana sem apagar nome original, com autor, motivo e data |
| Representação por sucessor | Pessoa substituída, sucessor, escopo, vigência e decisão; considerar o sucessor no rateio sem duplicar a pessoa substituída |
| Meta e crédito por exercício | Novo ciclo independente, sem reaproveitar crédito de aprovação de exercícios anteriores |
| Eventos de status | Evoluir o histórico existente, com data efetiva, precisão, origem e data técnica separadas |
| Aprovação e parcelas por squad | Evento, versão da regra, composição consultada, destinos únicos, frações e valores congelados |
| Origem da importação e detalhes da ideia | Hash, aba, linhas, campos originais e decisões de conciliação; vários PNs sem duplicar o total |
| Pendências de qualidade | Bloquear só a operação afetada, com motivo e resolução auditável |

Não exigir conta de acesso para cadastrar uma pessoa histórica. Não criar login para ex-participante. Nomes e rótulos podem mudar sem mudar os identificadores.

## Algoritmo proposto para a aprovação

1. Confirmar data efetiva de aprovação, permissão do aprovador, valor, elegibilidade ongoing na transição e exercício do crédito. Para 2026–2027, usar todos os participantes da composição homologada do squad de origem.
2. Para cada pessoa dessa composição, consultar seu vínculo vigente no exercício/data da aprovação. Ausência, saída do programa ou múltiplos vínculos conflitantes geram pendência, sem escolher destino arbitrário.
3. Aplicar as substituições designadas: o sucessor representa a pessoa original também no rateio. Registrar qual vínculo foi substituído, sem contar original e substituto como dois direitos. Rejeitar ciclos ou conflitos de sucessão; destinos iguais continuam sendo um único squad.
4. Obter os squads de destino distintos e definir fração exata `1 / quantidade de squads`. Guardar a fração; arredondar moeda com distribuição determinística dos centavos residuais.
5. Na mesma transação, gravar evento LI4, data efetiva, versão do rateio e parcelas. Impedir aprovação parcialmente persistida e repetição do mesmo evento por reenvio.
6. Exibir, por exemplo: “Origem: Squad 06/2026 · aprovada em 2027 · repartida entre Squads 02, 05 e 08/2027”. Uma única ideia permanece no catálogo.

Exemplo consistente: seis integrantes de origem passam a três squads, com distribuição de pessoas 4+1+1. Saving aprovado de R$ 90.000 gera R$ 30.000 por squad. Se todos forem para um único squad, ele recebe 100%. Nenhum destino válido exige resolução manual.

Proposta: uma ideia conta uma vez no total do programa; indicadores por squad distinguem participação de quantidade equivalente (1/3 por squad no exemplo). A soma financeira das parcelas deve ser igual ao total, sem multiplicar saving. O crédito de aprovação pertence ao exercício da aprovação e não é renovado nos seguintes. A regra de realizado/forecast e de pontuação continua pendente; não presumir que aprovação é realização financeira.

Reprovação, retorno de LI4 para LI3, reaprovação e alteração de saving precisam de política explícita: proposta é preservar eventos e estornar/substituir parcelas por versões, sem apagar histórico nem aplicar dois rateios ativos ao mesmo crédito.

## Identificação das pessoas e caso João Correia

Priorizar matrícula/HMC comprovada; depois aliases previamente homologados. Nome completo normalizado pode gerar correspondência candidata única, mas nomes abreviados e similaridade servem para sugestão. Validar identidade antes de gravar vínculo. Guardar o mapa homologado para vinculações automáticas futuras. Não considerar igualdade de squad prova de identidade.

Responsáveis com barra podem representar mais de uma pessoa; preservar texto e validar participantes individualmente. Não transformar toda a expressão em um único usuário.

João Correia não foi encontrado nos perfis atuais. Isso confirma ausência no cadastro consultado; a informação de saída do programa vem do responsável pelo programa. São nove linhas, todas com Squad 08 na fonte:

| Linha | MBI | Status |
| --- | --- | --- |
| 718 | MBI-4-2026-0065 | LI4 |
| 875 | MBI-2-2026-0017 | LI6 |
| 876 | MBI-2-2026-0109 | LI6 |
| 931 | MBI-4-2026-0069 | LI2 |
| 932 | MBI-4-2026-0070 | LI6 |
| 970 | MBI-5-2026-0068 | LI2 |
| 997 | MBI-6-2026-0208 | LI3 |
| 998 | MBI-6-2026-0209 | LI3 |
| 999 | MBI-6-2026-0210 | LI3 |

O MBI da linha 718 também aparece na linha 930; conciliar detalhes antes de tratar como uma ou duas ideias. Indicar sucessor ativo do Squad 08 após validar qual composição está referenciada. Não escolher automaticamente o scrum master. Pode haver sucessor único ou decisões por ideia. Rejeitadas permanecem rejeitadas; transferência de gestão de uma aprovada não altera seu crédito anterior.

## Etapas e entregas de aceite

1. **Preparação somente de leitura:** congelar cópia da fonte e hash; renovar diagnóstico; inventariar dados existentes e gerar filas completas de ausência, aliases, MBIs repetidos, conflitos e linhas sem título. Preservar os originais.
2. **Limpeza homologada:** produzir base candidata separada, mapa de pessoas, sucessores, squads e decisões por grupo MBI. Não inventar datas, valores, PNs ou autoria. Resolver quais savings são totais repetidos e quais são parcelas legítimas.
3. **Histórico organizacional:** homologar composição de 2026 e fontes disponíveis para anos anteriores; cadastrar estrutura de 2027 com vigência. Não reconstruir todos os integrantes de um squad apenas pelos responsáveis que aparecem na planilha.
4. **Evolução do app:** adaptar contratos, LI6, valores desconhecidos, datas incompletas, importador, eventos e vínculos. Há um squad operacional por ideia, owner/creator textuais e autorização por squad. Os registros provisórios conservam a proveniência para a homologação posterior.
5. **Simulação:** importar em cópia isolada; comparar inclusões, atualizações, conflitos, linhas, ideias e somas. Usar a mesma regra em listagem, dashboards, squads, MCE, relatórios e exportação. Beneficiários visualizam a ideia compartilhada, mas não ganham implicitamente permissão de editar tudo ou aprovar.
6. **Carga controlada:** backup consistente com revisão do banco, preview final e proteção contra mudanças concorrentes. Aplicar pela camada de serviços, sem sobrescrever o arquivo em uso. Reimportação idêntica não duplica. Rollback não pode apagar edições feitas depois da carga.
7. **Virada anual:** preparar nova composição, validar ausências e sucessores, configurar meta do novo exercício, preservar o fechamento anterior e identificar ongoing elegíveis. Ativar pela vigência e simular aprovações pendentes com a regra 2026–2027. Trocar o calendário sozinho não deve inventar squads, repetir crédito aprovado ou recalcular créditos já fechados. Deixar a regra 2027–2028 para definição futura.

Critérios definidos no planejamento: rateio igual entre destinos únicos; histórico imutável após mudança de equipe; resolução de participantes desligados; mudança no meio do ano; datas retroativas; reaprovação e estorno; arredondamento; concorrência/reenvio; importação idempotente; LI6 preservado; lacunas sem zeros/datas fictícias; permissões de ideias compartilhadas; contagens e somas conciliadas. O fluxo entregue tem testes de conciliação, parser, persistência, backups, idempotência, autorização, concorrência, sucessores, rateio, apuração anual, datas ausentes, PDF e interface. Revisões de composição, estornos, novas versões da fonte e reabertura permanecem bloqueados até definição do respectivo fluxo, conforme limites da execução acima.

## Decisões pendentes de negócio

1. Homologar a lista completa e a data de referência da composição de origem para a transição 2026–2027, já definido que inclui todos os integrantes. Como tratar alterações dentro de 2026 e ideias de origem anterior?
2. Definir sucessores concretos, inclusive João Correia, já confirmado que representam a pessoa também no rateio. Como resolver ausência de sucessor e squads extintos?
3. Confirmar preservação histórica das ideias até 2025 e regularização das abertas antes de novas aprovações, sem redistribuição retroativa automática.
4. Definir realizado, previsão, pontuação e contagem de ideias, separadamente do crédito de aprovação anual já definido. Confirmar estágios elegíveis como ongoing, especialmente LI1. A regra futura 2027–2028 por participantes da ideia será discutida posteriormente.
5. A data efetiva de aprovação determina a composição inclusive no meio do ano? Como homologar mudanças retroativas e exercícios encerrados?
6. O que acontece em retorno de estágio, cancelamento, reaprovação e revisão do valor? Recomendação: eventos auditáveis com uma versão ativa por crédito e preservação de fechamentos financeiros.

Próxima etapa: homologar a fila de pessoas e os conflitos por MBI já carregados, preservando as linhas e os registros provisórios até haver evidência suficiente para corrigi-los.
