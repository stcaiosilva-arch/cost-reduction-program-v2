import type { HistoricalSource } from '../../types/ideaHistory'

/** Shared by the offline preparation command and the LAN staging endpoint. */
export async function readHistoricalWorkbook(bytes: Uint8Array,fileName: string,hash: string): Promise<HistoricalSource> {
  const {default:ExcelJS}=await import('exceljs')
  const workbook=new ExcelJS.Workbook()
  await workbook.xlsx.load(bytes as never)
  const sheet=workbook.getWorksheet('COST SAVING IDEAS (ALL)')
  if(!sheet)throw new Error('Aba COST SAVING IDEAS (ALL) não encontrada.')
  const expected: Record<number,string>={5:'MBI ID',7:'Squad',8:'Responsible',9:'Idea Title',14:'LI Status',17:'Year',22:'R$ per Year'}
  for(const [column,title] of Object.entries(expected))if(sheet.getRow(1).getCell(Number(column)).text.trim()!==title)throw new Error(`Layout diferente: coluna ${column} deveria ser ${title}.`)
  const value=(cell: import('exceljs').Cell): string|number|boolean|null=>{
    const raw=cell.value
    if(raw===null||raw===undefined)return null
    if(typeof raw==='number'||typeof raw==='boolean'||typeof raw==='string')return raw
    if(raw instanceof Date)return Number.isFinite(raw.getTime())?raw.toISOString():null
    if('formula'in raw||'sharedFormula'in raw){const result=cell.result;return typeof result==='string'||typeof result==='number'||typeof result==='boolean'?result:null}
    if('richText'in raw)return raw.richText.map(t=>t.text).join('')
    if('text'in raw)return raw.text
    if('error'in raw)return raw.error
    return null
  }
  const rows: HistoricalSource['rows']=[]
  sheet.eachRow((row,index)=>{if(index===1)return;const cells=Array.from({length:28},(_,i)=>value(row.getCell(i+1)));if(cells.some(v=>v!==null&&v!==''))rows.push({row:index,cells})})
  return {fileName,hash,sheet:'COST SAVING IDEAS (ALL)',rows}
}
