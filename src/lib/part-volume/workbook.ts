import { cellText, type ImportMatrix } from '../import/workbook'
import { extraDimensions, volumeDimensions, type VolumeAttributes, type VolumeDimension, type PartVolumeImportPayload, type PartVolumeImportJob, type BusinessPlanEntry } from '../../types/part-volume'
import { normalizePartNumber, normalizeValue } from './normalizer'
import { validatePayload } from './validation'

export const monthLabels=['JAN','FEV','MAR','ABR','MAI','JUN','JUL','AGO','SET','OUT','NOV','DEZ']
const monthAliases=[['JAN','JANUARY'],['FEV','FEB','FEBRUARY'],['MAR','MARCH'],['ABR','APR','APRIL'],['MAI','MAY'],['JUN','JUNE'],['JUL','JULY'],['AGO','AUG','AUGUST'],['SET','SEP','SEPT','SEPTEMBER'],['OUT','OCT','OCTOBER'],['NOV','NOVEMBER'],['DEZ','DEC','DECEMBER']]
const headerKey=(v:unknown)=>normalizeValue(cellText(v)).replace(/[^A-Z0-9]/g,'')
const aliases: Record<VolumeDimension,string[]> = {
  model:['MODEL','MODELO'],market:['MARKET','MERCADO'],body:['BODY','CARROCERIA'],engine:['ENGINE','MOTOR'],transmission:['TRANSMISSION','TRANSMISSAO'],
  trim:['TRIM','CONFIGURATION','CONFIGURACAO'],specGroup:['SPECGROUP'],nation:['NATION'],bt:['BT'],ec:['EC'],et:['ET'],ft:['FT'],ta:['TA'],ocn:['OCN'],version:['VER','VERSION'],grade:['GRADE'],extColor:['EXTCOLOR'],intColor:['INTCOLOR'],
}
export interface VolumeImportOptions {
  kind:'ppl'|'bp'; year:number; headerRow:number; metadataStartRow:number; configurationStartColumn:number
  defaults: Record<typeof volumeDimensions[number],string>; coverageComplete:boolean
  // A user-confirmed column mapping can override recognized names.
  columns?: Partial<Record<VolumeDimension | 'partNumber' | 'partName' | 'supplier' | 'eoNumber' | 'total',number>>
  metadataRows?: Partial<Record<VolumeDimension,number>>
}
export const defaultImportOptions = ():VolumeImportOptions=>({kind:'ppl',year:2026,headerRow:1,metadataStartRow:1,configurationStartColumn:3,
  defaults:{model:'UNKNOWN',market:'UNKNOWN',body:'UNKNOWN',engine:'UNKNOWN',transmission:'UNKNOWN'},coverageComplete:false})
export function parseVolumeNumber(value:unknown):number|null {
  const text=cellText(value).trim()
  if (!text || text==='-') return null
  if (typeof value==='number') return value
  const compact=text.replace(/\s/g,'')
  // Grouped integer separators are accepted; other comma forms are decimal.
  const normalized=/^[+-]?\d{1,3}(?:[,.]\d{3})+$/.test(compact) ? compact.replace(/[,.]/g,'') : compact.includes(',') ? compact.replace(/\./g,'').replace(',','.') : compact
  return Number(normalized)
}
export function parseVolumeSheet(sheet:ImportMatrix, options:VolumeImportOptions, job:PartVolumeImportJob) {
  const payload:PartVolumeImportPayload={job,parts:[],configurations:[],applications:[],businessPlan:[]}
  const errors:string[]=[], warnings:string[]=[]
  const header=(sheet.rows[options.headerRow-1]??[]).map(headerKey)
  if (!Number.isInteger(options.headerRow) || options.headerRow<1 || options.headerRow>sheet.rows.length) errors.push('Linha de cabeçalho inválida.')
  const locate=(field:keyof NonNullable<VolumeImportOptions['columns']>, names:string[])=>options.columns?.[field]!==undefined ? options.columns[field]!-1 : header.findIndex(h=>names.includes(h))
  const attributeColumns=Object.fromEntries([...volumeDimensions,...extraDimensions].map(d=>[d,locate(d,aliases[d])])) as Record<VolumeDimension,number>
  if(options.kind==='ppl') {
    const pn=locate('partNumber',['PNO','PN','PARTNUMBER']), name=locate('partName',['PNAME','PARTNAME','DESCRIPTION']), supplier=locate('supplier',['SUPPLIER1','SUPPLIER']), eo=locate('eoNumber',['EONO','EO','EONUMBER'])
    if(pn<0) errors.push('Coluna P/NO não encontrada; indique o mapeamento.')
    if(options.configurationStartColumn<=pn+1 || options.configurationStartColumn<1) errors.push('A matriz de configurações deve começar após o P/NO.')
    if(options.metadataStartRow<1 || options.metadataStartRow>options.headerRow) errors.push('Início dos metadados inválido.')
    const width=sheet.rows.reduce((max,row)=>Math.max(max,row.length),header.length)
    const metadata=new Map<VolumeDimension,unknown[]>()
    for(const row of sheet.rows.slice(options.metadataStartRow-1,options.headerRow)) {
      const labels=row.slice(0,options.configurationStartColumn-1).map(headerKey)
      for(const d of [...volumeDimensions,...extraDimensions]) if(labels.some(l=>aliases[d].includes(l))) metadata.set(d,row)
    }
    for(const d of [...volumeDimensions,...extraDimensions]) {
      const rowNumber=options.metadataRows?.[d]
      if(rowNumber!==undefined) {
        if(rowNumber<options.metadataStartRow||rowNumber>options.headerRow||!Number.isInteger(rowNumber))errors.push(`Linha de metadado inválida para ${d}.`)
        else metadata.set(d,sheet.rows[rowNumber-1])
      }
    }
    for(let c=options.configurationStartColumn-1;c<width;c++) {
      const attributes=Object.fromEntries([...volumeDimensions,...extraDimensions].map(d=>[d,cellText(metadata.get(d)?.[c]) || (volumeDimensions.includes(d as typeof volumeDimensions[number]) ? options.defaults[d as typeof volumeDimensions[number]] : 'EMPTY')])) as VolumeAttributes
      const label=cellText(sheet.rows[options.headerRow-1]?.[c])||attributes.trim||`Config ${c+1}`
      // Friendly configuration names are restrictions, not merely decoration.
      // Declare a Trim=ANY metadata row when headers are only descriptive labels.
      if(!metadata.has('trim') && cellText(sheet.rows[options.headerRow-1]?.[c]))attributes.trim=cellText(sheet.rows[options.headerRow-1]?.[c])
      payload.configurations.push({...attributes,id:`config-${c+1}`,label,sourceImportId:job.id})
    }
    const seenParts=new Map<string,PartVolumeImportPayload['parts'][number]>()
    for(let r=options.headerRow;r<sheet.rows.length;r++) {
      const row=sheet.rows[r], partNumber=cellText(row[pn]); if(!partNumber)continue
      const id=partNumber // preserve original; search collisions never merge distinct parts
      const part={id,partNumber,searchKey:normalizePartNumber(partNumber),partName:cellText(row[name]),supplier:cellText(row[supplier]),eoNumber:cellText(row[eo]),
        group:cellText(row[header.indexOf('GR')]),source:cellText(row[header.indexOf('SRC')]),upgVc:cellText(row[header.indexOf('UPGVC')]),code:cellText(row[header.indexOf('CODE')]),sourceImportId:job.id}
      if(seenParts.has(id)) warnings.push(`PN repetido na linha ${r+1}: ${partNumber}; aplicações conflitantes serão rejeitadas.`)
      else {seenParts.set(id,part);payload.parts.push(part)}
      for(const config of payload.configurations) {
        const c=Number(config.id.replace('config-',''))-1, quantity=parseVolumeNumber(row[c])
        if(quantity===null || quantity===0)continue
        if(!Number.isFinite(quantity)||quantity<0) {errors.push(`Linha ${r+1}, coluna ${c+1}: quantidade inválida.`);continue}
        payload.applications.push({id:JSON.stringify([id,config.id]),partId:id,vehicleConfigurationId:config.id,quantityPerVehicle:quantity,sourceImportId:job.id})
      }
    }
    if(!payload.parts.length)errors.push('Nenhuma peça encontrada.')
  } else {
    const totalColumn=locate('total',['TOTAL','ANNUALVOLUME','VOLUMEANUAL']), monthColumns=monthAliases.map(names=>header.findIndex(h=>names.includes(h)))
    const previous:Partial<Record<VolumeDimension,string>>={}
    for(let r=options.headerRow;r<sheet.rows.length;r++) {
      const row=sheet.rows[r]; if(!row.some(v=>cellText(v)))continue
      const text=row.map(cellText).join(' ').toUpperCase()
      const rowKind:BusinessPlanEntry['rowKind']=/GRAND[ _-]*TOTAL|TOTAL[ _-]*GERAL/.test(text)?'GRAND_TOTAL':/SUB[ _-]*TOTAL/.test(text)?'SUBTOTAL':/\bTOTAL\b/.test(text)?'TOTAL':'DETAIL'
      const monthlyVolumes=monthColumns.map(c=>c<0?null:parseVolumeNumber(row[c])), annualVolume=totalColumn<0?null:parseVolumeNumber(row[totalColumn])
      if(annualVolume===null && monthlyVolumes.every(v=>v===null))continue
      const attributes=Object.fromEntries([...volumeDimensions,...extraDimensions].map((d,index)=> {
        const value=cellText(row[attributeColumns[d]])
        if(rowKind==='DETAIL' && volumeDimensions.includes(d as typeof volumeDimensions[number]) && value && previous[d] && normalizeValue(previous[d])!==normalizeValue(value)) {
          for(const child of [...volumeDimensions,...extraDimensions].slice(index+1))delete previous[child]
        }
        if(value && !/TOTAL/i.test(value) && rowKind==='DETAIL') previous[d]=value
        const totalScope=value.replace(/GRAND[ _-]*TOTAL|TOTAL[ _-]*GERAL|SUB[ _-]*TOTAL|TOTAL/gi,'').trim()
        return [d,value && !/TOTAL/i.test(value) ? value : rowKind==='DETAIL' ? previous[d] || (volumeDimensions.includes(d as typeof volumeDimensions[number])?options.defaults[d as typeof volumeDimensions[number]]:'EMPTY') : totalScope || 'ANY']
      })) as VolumeAttributes
      payload.businessPlan.push({...attributes,id:`bp-${r+1}`,year:options.year,rowKind,monthlyVolumes,annualVolume,sourceImportId:job.id,createdAt:job.importedAt,updatedAt:job.importedAt})
      if(rowKind!=='DETAIL') { for(const d of [...volumeDimensions,...extraDimensions])delete previous[d] }
    }
    if(!payload.businessPlan.some(e=>e.rowKind==='DETAIL'))errors.push('Nenhuma linha DETAIL encontrada no BP.')
  }
  const validated=validatePayload(payload)
  payload.job={...job,rowCount:options.kind==='ppl'?payload.parts.length:payload.businessPlan.length,configurationCount:payload.configurations.length,applicationCount:payload.applications.length,warnings:[...warnings,...validated.warnings]}
  return {payload,errors:[...errors,...validated.errors],warnings:payload.job.warnings}
}
