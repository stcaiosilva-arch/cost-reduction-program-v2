import type { ImportDomain, ImportIssue, ImportRecord, ImportSheet, ImportSheetMapping, ProgramImportPayload } from '../../types/domain'
import { isCanonicalMbiId } from '../mbi'
import { IDEA_STATUSES, INITIAL_IDEA_STATUS } from '../ideaStatus'

export interface ImportFieldDefinition {
  key: string
  label: string
  required?: boolean
  kind?: 'text' | 'number' | 'boolean' | 'date' | 'time' | 'list'
  values?: string[]
  aliases?: string[]
}

export const importDomainLabels: Record<ImportDomain, string> = {
  departments: 'Departamentos', squads: 'Squads', members: 'Membros', ideas: 'Ideias', forecasts: 'Forecast',
  actuals: 'Actual', mbi: 'MBI', meetings: 'Reuniões', attendees: 'Participantes', actions: 'Ações',
}

export const importDomains = Object.keys(importDomainLabels) as ImportDomain[]

const common = {
  active: { key: 'active', label: 'Ativo', kind: 'boolean', aliases: ['ativo', 'status_ativo'] } satisfies ImportFieldDefinition,
}

export const importFields: Record<ImportDomain, ImportFieldDefinition[]> = {
  departments: [
    { key: 'code', label: 'Código', required: true, aliases: ['codigo', 'department_code', 'cod_departamento'] },
    { key: 'name', label: 'Nome', required: true, aliases: ['nome', 'departamento', 'department'] }, common.active,
  ],
  squads: [
    { key: 'code', label: 'Código', required: true, aliases: ['codigo', 'squad_code', 'cod_squad'] },
    { key: 'name', label: 'Nome', required: true, aliases: ['nome', 'squad'] },
    { key: 'annual_target', label: 'Meta anual', kind: 'number', aliases: ['meta_anual', 'target'] }, common.active,
  ],
  members: [
    { key: 'external_key', label: 'ID externo', required: true, aliases: ['id_externo', 'member_id', 'matricula'] },
    { key: 'squad_code', label: 'Código do Squad', required: true, aliases: ['squad', 'cod_squad'] },
    { key: 'member_name', label: 'Nome', required: true, aliases: ['nome', 'membro'] },
    { key: 'department_code', label: 'Código do Departamento', aliases: ['departamento', 'cod_departamento'] },
    { key: 'member_role', label: 'Papel', aliases: ['papel', 'funcao'] },
    { key: 'joined_at', label: 'Entrada', kind: 'date', aliases: ['data_entrada', 'inicio'] }, common.active,
  ],
  ideas: [
    { key: 'mbi_id', label: 'MBI ID', required: true, aliases: ['mbi', 'id_mbi'] },
    { key: 'title', label: 'Título', required: true, aliases: ['titulo', 'ideia'] },
    { key: 'description', label: 'Descrição', aliases: ['descricao'] },
    { key: 'category', label: 'Categoria', required: true, aliases: ['categoria'] },
    { key: 'idea_type', label: 'Tipo', required: true, kind: 'list', values: ['Package', 'Parts', 'Process'], aliases: ['tipo'] },
    { key: 'status', label: 'Status', kind: 'list', values: [...IDEA_STATUSES] },
    { key: 'squad_code', label: 'Código do Squad', required: true, aliases: ['squad', 'cod_squad'] },
    { key: 'department_code', label: 'Código do Departamento', aliases: ['departamento', 'cod_departamento'] },
    { key: 'owner_name', label: 'Responsável', required: true, aliases: ['responsavel', 'owner'] },
    { key: 'expected_saving', label: 'Saving esperado', kind: 'number', aliases: ['saving_esperado', 'expected'] },
    { key: 'approved_saving', label: 'Saving aprovado', kind: 'number', aliases: ['saving_aprovado', 'approved'] },
    { key: 'forecast_saving', label: 'Saving forecast', kind: 'number', aliases: ['forecast'] },
    { key: 'actual_saving', label: 'Saving actual', kind: 'number', aliases: ['actual', 'real'] },
    { key: 'created_at', label: 'Criação', kind: 'date', aliases: ['data_criacao'] },
    { key: 'submitted_at', label: 'Submissão', kind: 'date', aliases: ['data_submissao'] },
    { key: 'planned_implementation', label: 'Implementação planejada', kind: 'date', aliases: ['implementacao_planejada'] },
    { key: 'actual_implementation', label: 'Implementação real', kind: 'date', aliases: ['implementacao_real'] },
    { key: 'validation_method', label: 'Validação', aliases: ['validacao'] },
    { key: 'priority', label: 'Prioridade', kind: 'list', values: ['Baixa', 'Média', 'Alta', 'Crítica'], aliases: ['prioridade'] },
    { key: 'risk', label: 'Risco', kind: 'list', values: ['Baixo', 'Médio', 'Alto'], aliases: ['risco'] },
    { key: 'tags', label: 'Tags', aliases: ['etiquetas'] },
  ],
  forecasts: [
    { key: 'idea_mbi_id', label: 'MBI da Ideia', required: true, aliases: ['mbi', 'mbi_ideia'] },
    { key: 'reference_month', label: 'Mês', required: true, kind: 'date', aliases: ['mes', 'competencia'] },
    { key: 'planned_volume', label: 'Volume planejado', kind: 'number', aliases: ['volume_planejado'] },
    { key: 'saving_per_unit', label: 'Saving unitário', kind: 'number', aliases: ['saving_unitario'] },
    { key: 'forecast_value', label: 'Forecast', kind: 'number', aliases: ['valor_forecast'] },
    { key: 'carry_over_value', label: 'Carry over', kind: 'number', aliases: ['carry_over'] },
    { key: 'source', label: 'Fonte', aliases: ['origem'] },
  ],
  actuals: [
    { key: 'idea_mbi_id', label: 'MBI da Ideia', required: true, aliases: ['mbi', 'mbi_ideia'] },
    { key: 'reference_month', label: 'Mês', required: true, kind: 'date', aliases: ['mes', 'competencia'] },
    { key: 'actual_volume', label: 'Volume real', kind: 'number', aliases: ['volume_real'] },
    { key: 'saving_per_unit', label: 'Saving unitário', kind: 'number', aliases: ['saving_unitario'] },
    { key: 'actual_value', label: 'Actual', kind: 'number', aliases: ['valor_actual', 'real'] },
    { key: 'source', label: 'Fonte', aliases: ['origem'] },
  ],
  mbi: [
    { key: 'idea_mbi_id', label: 'MBI da Ideia', required: true, aliases: ['mbi', 'mbi_ideia'] },
    { key: 'status', label: 'Status', kind: 'list', values: ['Not Started', 'Pending', 'In Progress', 'Registered', 'Validated', 'Issue'] },
    { key: 'owner_name', label: 'Responsável', required: true, aliases: ['responsavel', 'owner'] },
    { key: 'planned_date', label: 'Data planejada', kind: 'date', aliases: ['data_planejada'] },
    { key: 'registered_at', label: 'Registro', kind: 'date', aliases: ['data_registro'] },
    { key: 'pending_reason', label: 'Pendência', aliases: ['pendencia', 'motivo_pendencia'] },
    { key: 'note', label: 'Nota', aliases: ['observacao'] },
    { key: 'sla_days', label: 'SLA dias', kind: 'number', aliases: ['sla'] },
  ],
  meetings: [
    { key: 'external_key', label: 'ID externo', required: true, aliases: ['id_externo', 'meeting_id'] },
    { key: 'title', label: 'Título', required: true, aliases: ['titulo', 'reuniao'] },
    { key: 'squad_code', label: 'Código do Squad', required: true, aliases: ['squad', 'cod_squad'] },
    { key: 'meeting_type', label: 'Tipo', required: true, kind: 'list', values: ['Brainstorm', 'Out of Doors', 'Follow Up', 'General'], aliases: ['tipo'] },
    { key: 'meeting_date', label: 'Data', required: true, kind: 'date', aliases: ['data'] },
    { key: 'start_time', label: 'Hora', required: true, kind: 'time', aliases: ['hora'] },
    { key: 'agenda', label: 'Agenda', aliases: ['pauta'] },
    { key: 'notes', label: 'Notas', aliases: ['notas'] },
    { key: 'minutes', label: 'Ata', aliases: ['minuta'] },
    { key: 'status', label: 'Status', kind: 'list', values: ['Agendada', 'Concluída', 'Cancelada'] },
  ],
  attendees: [
    { key: 'meeting_key', label: 'ID da Reunião', required: true, aliases: ['reuniao', 'meeting_id'] },
    { key: 'attendee_name', label: 'Participante', required: true, aliases: ['participante', 'nome'] },
    { key: 'attended', label: 'Compareceu', kind: 'boolean', aliases: ['compareceu', 'presente'] },
  ],
  actions: [
    { key: 'external_key', label: 'ID externo', required: true, aliases: ['id_externo', 'action_id'] },
    { key: 'description', label: 'Descrição', required: true, aliases: ['descricao', 'acao'] },
    { key: 'origin', label: 'Origem', kind: 'list', values: ['Reunião', 'Ideia', 'Programa', 'MBI', 'MCE'], aliases: ['origem'] },
    { key: 'meeting_key', label: 'ID da Reunião', aliases: ['reuniao', 'meeting_id'] },
    { key: 'idea_mbi_id', label: 'MBI da Ideia', aliases: ['mbi', 'mbi_ideia'] },
    { key: 'squad_code', label: 'Código do Squad', required: true, aliases: ['squad', 'cod_squad'] },
    { key: 'owner_name', label: 'Responsável', required: true, aliases: ['responsavel', 'owner'] },
    { key: 'priority', label: 'Prioridade', kind: 'list', values: ['Baixa', 'Média', 'Alta', 'Crítica'], aliases: ['prioridade'] },
    { key: 'status', label: 'Status', kind: 'list', values: ['Open', 'In Progress', 'Blocked', 'Completed', 'Cancelled'] },
    { key: 'due_date', label: 'Prazo', required: true, kind: 'date', aliases: ['prazo', 'data_limite'] },
    { key: 'completed_at', label: 'Conclusão', kind: 'date', aliases: ['conclusao'] },
  ],
}

const emptyPayload = (): ProgramImportPayload => Object.fromEntries(importDomains.map((domain) => [domain, []])) as unknown as ProgramImportPayload
const comparable = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
export const cellText = (value: unknown): string => {
  if (value == null) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'object' && value && 'text' in value) return String((value as { text: unknown }).text)
  if (typeof value === 'object' && value && 'result' in value) return cellText((value as { result: unknown }).result)
  return String(value).trim()
}

function parseCsv(text: string, preserveBlank = false): string[][] {
  const delimiter = (text.split(/\r?\n/, 1)[0].match(/;/g)?.length ?? 0) > (text.split(/\r?\n/, 1)[0].match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []; let row: string[] = []; let value = ''; let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (char === '"' && quoted && text[index + 1] === '"') { value += '"'; index += 1 }
    else if (char === '"') quoted = !quoted
    else if (char === delimiter && !quoted) { row.push(value.trim()); value = '' }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      row.push(value.trim()); if (preserveBlank || row.some(Boolean)) rows.push(row); row = []; value = ''
    } else value += char
  }
  row.push(value.trim()); if (row.some(Boolean)) rows.push(row)
  if (quoted) throw new Error('CSV inválido: campo entre aspas não foi fechado.')
  return rows
}

export interface ImportMatrix { name: string; rows: unknown[][] }
// Shared file reader: raw rows retain multi-row headers and physical line numbers.
export async function readImportMatrices(file: File): Promise<ImportMatrix[]> {
  if (file.size > 15 * 1024 * 1024) throw new Error('O arquivo excede o limite de 15 MB.')
  const lowerName = file.name.toLowerCase()
  if (lowerName.endsWith('.csv')) {
    const matrix = parseCsv(await file.text(), true)
    if (!matrix.length) throw new Error('CSV vazio.')
    return [{ name: file.name.replace(/\.csv$/i, ''), rows: matrix }]
  }
  if (!lowerName.endsWith('.xlsx')) throw new Error('Formato não suportado. Selecione um arquivo .xlsx ou .csv.')
  const buffer = await file.arrayBuffer()
  const signature = new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 4))
  if (signature.length < 4 || signature[0] !== 0x50 || signature[1] !== 0x4b) {
    throw new Error('O arquivo não é um XLSX válido. Abra-o no Excel e use “Salvar como” no formato Pasta de Trabalho do Excel (.xlsx), ou exporte-o como CSV.')
  }
  const ExcelJS = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  try {
    await workbook.xlsx.load(buffer)
  } catch {
    throw new Error('Não foi possível abrir a planilha. O arquivo pode estar corrompido, protegido por senha ou não ser um XLSX verdadeiro. Salve uma nova cópia como .xlsx ou CSV e tente novamente.')
  }
  return workbook.worksheets.map(worksheet => {
    if (worksheet.rowCount * worksheet.columnCount > 2_000_000) throw new Error('Planilha excede 2 milhões de células. Remova linhas/colunas vazias formatadas ou divida o arquivo.')
    return { name: worksheet.name, rows: Array.from({length:worksheet.rowCount}, (_,r) => Array.from({length:worksheet.columnCount}, (_,c) => worksheet.getRow(r+1).getCell(c+1).value)) }
  })
}

export async function readImportFile(file: File): Promise<ImportSheet[]> {
  return (await readImportMatrices(file)).flatMap(sheet => {
    const headers = (sheet.rows[0] ?? []).map(cellText)
    if (!headers.some(Boolean)) return []
    const rows = sheet.rows.slice(1).map(values => Object.fromEntries(headers.map((h,i) => [h,values[i] ?? ''])))
      .filter(row => Object.values(row).some(value => cellText(value)))
    return [{name:sheet.name,headers,rows}]
  })
}

export function suggestDomain(sheetName: string): ImportDomain | '' {
  const target = comparable(sheetName)
  return importDomains.find((domain) => [domain, importDomainLabels[domain], ...(domain === 'forecasts' ? ['forecast'] : []), ...(domain === 'actuals' ? ['actual', 'real'] : [])].some((name) => comparable(name) === target)) ?? ''
}

export function autoMapColumns(headers: string[], domain: ImportDomain): Record<string, string> {
  const result: Record<string, string> = {}
  for (const field of importFields[domain]) {
    const names = [field.key, field.label, ...(field.aliases ?? [])].map(comparable)
    const found = headers.find((header) => names.includes(comparable(header)))
    if (found) result[field.key] = found
  }
  return result
}

function normalizeDate(value: string): string | null {
  if (!value) return null
  if (/^\d{4}-\d{2}(-\d{2})?$/.test(value)) return value.length === 7 ? `${value}-01` : value
  const match = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
  if (match) return `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`
  return null
}

function normalizeValue(raw: unknown, field: ImportFieldDefinition): string | number | boolean | null {
  const value = cellText(raw)
  if (!value) return null
  if (field.kind === 'number') {
    const clean = value.replace(/R\$|\s/g, '').replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.')
    const parsed = Number(clean); return Number.isFinite(parsed) ? parsed : null
  }
  if (field.kind === 'boolean') return ['1', 'true', 'sim', 'yes', 'ativo', 'x'].includes(comparable(value))
  if (field.kind === 'date') return normalizeDate(value)
  if (field.kind === 'time') return /^\d{1,2}:\d{2}/.test(value) ? value.slice(0, 5).padStart(5, '0') : null
  return value
}

export function normalizeImport(sheets: ImportSheet[], mappings: ImportSheetMapping[]): { payload: ProgramImportPayload; issues: ImportIssue[] } {
  const payload = emptyPayload(); const issues: ImportIssue[] = []
  for (const mapping of mappings) {
    if (!mapping.domain) continue
    const sheet = sheets.find((item) => item.name === mapping.sheetName)
    if (!sheet) continue
    const seen = new Set<string>()
    const keyFields: Partial<Record<ImportDomain, string[]>> = { departments: ['code'], squads: ['code'], members: ['external_key'], ideas: ['mbi_id'], forecasts: ['idea_mbi_id', 'reference_month'], actuals: ['idea_mbi_id', 'reference_month'], mbi: ['idea_mbi_id'], meetings: ['external_key'], attendees: ['meeting_key', 'attendee_name'], actions: ['external_key'] }
    sheet.rows.forEach((rawRow, index) => {
      const row: ImportRecord = {}
      for (const field of importFields[mapping.domain as ImportDomain]) {
        const source = mapping.columns[field.key]
        const raw = source ? rawRow[source] : undefined
        const normalized = normalizeValue(raw, field)
        if (field.required && (normalized === null || normalized === '')) issues.push({ severity: 'error', domain: mapping.domain as ImportDomain, row: index + 2, field: field.key, message: `${field.label} é obrigatório.` })
        else if (raw != null && cellText(raw) && normalized === null) issues.push({ severity: 'error', domain: mapping.domain as ImportDomain, row: index + 2, field: field.key, message: `${field.label} possui formato inválido.` })
        else if (field.values && normalized && !field.values.includes(String(normalized))) issues.push({ severity: 'error', domain: mapping.domain as ImportDomain, row: index + 2, field: field.key, message: `${field.label} deve ser: ${field.values.join(', ')}.` })
        else if (['mbi_id', 'idea_mbi_id'].includes(field.key) && normalized && !isCanonicalMbiId(String(normalized))) issues.push({ severity: 'error', domain: mapping.domain as ImportDomain, row: index + 2, field: field.key, message: `${field.label} deve seguir o formato MBI-mês-ano-0000.` })
        if (normalized !== null) row[field.key] = field.key === 'tags' ? String(normalized).split(/[;,]/).map((tag) => tag.trim()).filter(Boolean).join(',') : normalized
      }
      const duplicateKey = (keyFields[mapping.domain as ImportDomain] ?? []).map((key) => row[key]).join('|').toLowerCase()
      if (duplicateKey && seen.has(duplicateKey)) issues.push({ severity: 'error', domain: mapping.domain as ImportDomain, row: index + 2, message: 'Chave duplicada dentro do arquivo.' })
      seen.add(duplicateKey)
      payload[mapping.domain as ImportDomain].push(row)
    })
  }
  const totalRows = Object.values(payload).reduce((sum, rows) => sum + rows.length, 0)
  if (!totalRows) issues.push({ severity: 'error', domain: 'ideas', row: 0, message: 'Nenhuma aba foi mapeada para importação.' })
  if (totalRows > 5000) issues.push({ severity: 'error', domain: 'ideas', row: 0, message: 'A importação aceita no máximo 5.000 linhas.' })
  return { payload, issues }
}

export async function createImportTemplate(): Promise<Blob> {
  const ExcelJS = await import('exceljs')
  const workbook = new ExcelJS.Workbook(); workbook.creator = 'Cost Reduction Program'; workbook.created = new Date()
  const examples: Partial<Record<ImportDomain, ImportRecord>> = {
    departments: { code: 'PC', name: 'Production Control', active: true },
    squads: { code: 'S01', name: 'SQUAD 01', annual_target: 1500000, active: true },
    members: { external_key: 'MAT-001', squad_code: 'S01', member_name: 'Nome do membro', department_code: 'PC', member_role: 'Membro', joined_at: '2026-01-01', active: true },
    ideas: { mbi_id: 'MBI-1-2026-0001', title: 'Exemplo de ideia', category: 'Processo', idea_type: 'Process', status: INITIAL_IDEA_STATUS, squad_code: 'S01', department_code: 'PC', owner_name: 'Responsável', expected_saving: 10000, priority: 'Média', risk: 'Médio' },
    forecasts: { idea_mbi_id: 'MBI-1-2026-0001', reference_month: '2026-01-01', forecast_value: 1000, source: 'MCE' },
    actuals: { idea_mbi_id: 'MBI-1-2026-0001', reference_month: '2026-01-01', actual_value: 900, source: 'MCE' },
    mbi: { idea_mbi_id: 'MBI-1-2026-0001', status: 'Not Started', owner_name: 'Responsável', planned_date: '2026-02-01', sla_days: 7 },
    meetings: { external_key: 'REU-001', title: 'Follow Up', squad_code: 'S01', meeting_type: 'Follow Up', meeting_date: '2026-01-10', start_time: '09:00', status: 'Agendada' },
    attendees: { meeting_key: 'REU-001', attendee_name: 'Nome do participante', attended: true },
    actions: { external_key: 'ACAO-001', description: 'Ação de exemplo', origin: 'Reunião', meeting_key: 'REU-001', squad_code: 'S01', owner_name: 'Responsável', priority: 'Média', status: 'Open', due_date: '2026-01-31' },
  }
  for (const domain of importDomains) {
    const worksheet = workbook.addWorksheet(importDomainLabels[domain].slice(0, 31))
    worksheet.columns = importFields[domain].map((field) => ({ header: field.key, key: field.key, width: Math.max(16, field.key.length + 3) }))
    worksheet.addRow(examples[domain] ?? {})
    worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }; worksheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF002C5F' } }; worksheet.views = [{ state: 'frozen', ySplit: 1 }]
  }
  const buffer = await workbook.xlsx.writeBuffer()
  return new Blob([buffer as ArrayBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

export async function sha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
