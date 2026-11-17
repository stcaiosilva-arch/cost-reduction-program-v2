import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import ExcelJS from 'exceljs'
import { readHistoricalWorkbook } from '../src/lib/import/historicalWorkbook.ts'
import { reconcileHistoricalSource } from '../src/lib/import/historical.ts'

const file=process.argv[2]
if(!file)throw new Error('Uso: node scripts/prepare-historical-import.mjs "caminho.xlsx"')
const bytes=await fs.readFile(file),hash=createHash('sha256').update(bytes).digest('hex')
const db=JSON.parse(await fs.readFile('src/mocks/local-db.json','utf8'))
const source=await readHistoricalWorkbook(bytes,path.basename(file),hash)
const preview=reconcileHistoricalSource(source,db.snapshot)
const folder=path.resolve('data/corporate-sources/ideas/reconciliation',hash)
await fs.mkdir(folder,{recursive:true})
// These are preparation artifacts only. Never write to the operational database.
await fs.writeFile(path.join(folder,'source.xlsx'),bytes,{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e})
const reviewFolder=path.join(folder,'review-'+new Date().toISOString().replace(/[:.]/g,'-'))
await fs.mkdir(reviewFolder,{recursive:true})
await fs.writeFile(path.join(reviewFolder,'source.json'),JSON.stringify(source,null,2))
await fs.writeFile(path.join(reviewFolder,'reconciliation.json'),JSON.stringify({generatedAt:new Date().toISOString(),databaseRevision:db.revision,preview},null,2))
const workbook=new ExcelJS.Workbook()
const sheet=(name,columns,rows)=>{const s=workbook.addWorksheet(name);s.columns=columns.map(([header,key,width=24])=>({header,key,width}));s.addRows(rows);s.views=[{state:'frozen',ySplit:1}];s.autoFilter={from:{row:1,column:1},to:{row:Math.max(1,s.rowCount),column:columns.length}};s.getRow(1).font={bold:true};return s}
sheet('Instruções',[['Item','item',28],['Descrição','description',110]],[
  {item:'Fonte',description:source.fileName},{item:'SHA-256',description:hash},
  {item:'Estado',description:'Preparação. Nenhum registro do banco foi alterado. As sugestões de nomes exigem homologação.'},
  {item:'Year',description:'Ano da última mudança de status. Não comprova ano de origem ou data de aprovação.'},
  {item:'MBI repetido',description:'Revisar o conjunto de linhas, PNs e valores. Não somar savings automaticamente.'},
  {item:'Pessoas',description:'Confirmar vínculo ou indicar sucessor. Sucessor também representa no rateio; preservar nome original.'},
  {item:'Composição',description:'Homologar todos os integrantes do squad de origem em 2026 e os destinos de 2027 antes da aprovação anual.'},
  {item:'Revisão',description:'Use esta pasta como evidência. As decisões operacionais são registradas na área Histórico e virada anual do app.'},
])
sheet('Pessoas',[['Nome na fonte','originalName',32],['Linhas','rows',10],['Candidatos (sugestão)','candidates',75],['Perfil confirmado','confirmed',35],['Substituição?','successor',18],['Justificativa','reason',65]],preview.names.map(n=>({...n,candidates:n.candidates.map(c=>`${c.name} [${c.id}] ${c.exact?'nome exato':'abreviado'}`).join(' | '),confirmed:'',successor:'',reason:''})))
sheet('Conciliação de ideias',[['Grupo','key',26],['Linhas','rows',25],['Título','title',65],['Responsáveis','responsibleNames',40],['Squads na fonte','sourceSquads',26],['Year da fonte','years',22],['Status','statuses',18],['Valores anuais distintos','savings',28],['Pendências','issues',100],['Decisão','decision',55]],preview.groups.map(g=>({...g,rows:g.rows.join(', '),responsibleNames:g.responsibleNames.join(' | '),sourceSquads:g.sourceSquads.join(' | '),years:g.years.map(y=>y??'ausente').join(' | '),statuses:g.statuses.join(' | '),savings:g.savings.map(v=>v??'desconhecido').join(' | '),issues:g.issues.join(' | '),decision:''})))
sheet('Linhas originais',[['Linha Excel','row',12],...Array.from({length:28},(_,i)=>[`Coluna ${i+1}`,`c${i}`,24])],source.rows.map(r=>({row:r.row,...Object.fromEntries(r.cells.map((v,i)=>[`c${i}`,v]))})))
await workbook.xlsx.writeFile(path.join(reviewFolder,'revisao-importacao.xlsx'))
console.log(JSON.stringify({folder:reviewFolder,sourceHash:hash,sourceRows:source.rows.length,titleRows:source.rows.filter(r=>r.cells[8]&&String(r.cells[8]).trim()!=='-').length,groups:preview.groups.length,names:preview.names.length,groupsWithIssues:preview.groups.filter(g=>g.issues.length).length,ambiguousNames:preview.names.filter(n=>n.candidates.length!==1).length,databaseUnchanged:true},null,2))
