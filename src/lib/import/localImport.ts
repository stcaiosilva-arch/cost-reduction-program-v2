import { monthNames } from '../utils/formatters'
import { APPROVED_IDEA_STATUS, IMPLEMENTED_IDEA_STATUS, normalizeIdeaStatus } from '../ideaStatus'
import type {
  AppSnapshot, Idea, ImportDomain, ImportIssue, ImportPreview, ImportRecord, Meeting,
  MonthlySaving, ProgramAction, ProgramImportPayload, Squad,
} from '../../types/domain'

const domains: ImportDomain[] = ['departments','squads','members','ideas','forecasts','actuals','mbi','meetings','attendees','actions']

export const emptyImportPayload = (): ProgramImportPayload => Object.fromEntries(domains.map((domain) => [domain, []])) as unknown as ProgramImportPayload

const text = (row: ImportRecord, key: string, fallback = '') => String(row[key] ?? fallback)
const number = (row: ImportRecord, key: string) => Number(row[key] ?? 0)
const boolean = (row: ImportRecord, key: string, fallback = true) => row[key] == null ? fallback : Boolean(row[key])
const keyPart = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')

const keys: Record<ImportDomain, (row: ImportRecord) => string> = {
  departments: (row) => text(row, 'code').toLowerCase(),
  squads: (row) => text(row, 'code').toLowerCase(),
  members: (row) => text(row, 'external_key').toLowerCase(),
  ideas: (row) => text(row, 'mbi_id').toLowerCase(),
  forecasts: (row) => `${text(row, 'idea_mbi_id').toLowerCase()}|${text(row, 'reference_month').slice(0, 7)}`,
  actuals: (row) => `${text(row, 'idea_mbi_id').toLowerCase()}|${text(row, 'reference_month').slice(0, 7)}`,
  mbi: (row) => text(row, 'idea_mbi_id').toLowerCase(),
  meetings: (row) => text(row, 'external_key').toLowerCase(),
  attendees: (row) => `${text(row, 'meeting_key').toLowerCase()}|${text(row, 'attendee_name').toLowerCase()}`,
  actions: (row) => text(row, 'external_key').toLowerCase(),
}

export function mergeImportPayload(current: ProgramImportPayload | undefined, incoming: ProgramImportPayload) {
  const merged = emptyImportPayload()
  for (const domain of domains) {
    const rows = new Map<string, ImportRecord>()
    for (const row of current?.[domain] ?? []) rows.set(keys[domain](row), row)
    for (const row of incoming[domain]) rows.set(keys[domain](row), row)
    merged[domain] = [...rows.values()]
  }
  return merged
}

function currentKeys(snapshot: AppSnapshot): Partial<Record<ImportDomain, Set<string>>> {
  return {
    squads: new Set(snapshot.squads.map((row) => row.id.toLowerCase())),
    ideas: new Set(snapshot.ideas.flatMap((row) => [row.id.toLowerCase(), row.mbiId?.toLowerCase() ?? '']).filter(Boolean)),
    mbi: new Set(snapshot.mbi.map((row) => snapshot.ideas.find((idea) => idea.id === row.ideaId)?.mbiId?.toLowerCase() ?? '').filter(Boolean)),
    meetings: new Set(snapshot.meetings.map((row) => row.id.toLowerCase())),
    actions: new Set(snapshot.actions.map((row) => row.id.toLowerCase())),
  }
}

export function validateLocalReferences(snapshot: AppSnapshot, payload: ProgramImportPayload): ImportIssue[] {
  const issues: ImportIssue[] = []
  const importedSquads = new Set(payload.squads.map((row) => text(row, 'code').toLowerCase()))
  const knownSquads = new Set([...importedSquads, ...snapshot.squads.flatMap((row) => [row.id.toLowerCase(), row.name.toLowerCase()])])
  const importedIdeas = new Set(payload.ideas.map((row) => text(row, 'mbi_id').toLowerCase()))
  const knownIdeas = new Set([...importedIdeas, ...snapshot.ideas.map((row) => row.mbiId?.toLowerCase() ?? '').filter(Boolean)])
  const importedMeetings = new Set(payload.meetings.map((row) => text(row, 'external_key').toLowerCase()))
  const knownMeetings = new Set([...importedMeetings, ...snapshot.meetings.map((row) => row.id.toLowerCase())])
  const check = (domain: ImportDomain, field: string, known: Set<string>, label: string) => {
    payload[domain].forEach((row, index) => {
      const value = text(row, field).toLowerCase()
      if (value && !known.has(value)) issues.push({ severity:'error', domain, row:index + 2, field, message:`${label} "${text(row, field)}" não existe na importação nem na base local.` })
    })
  }
  for (const domain of ['members','ideas','meetings','actions'] as ImportDomain[]) check(domain, 'squad_code', knownSquads, 'Squad')
  for (const domain of ['forecasts','actuals','mbi'] as ImportDomain[]) check(domain, 'idea_mbi_id', knownIdeas, 'Ideia/MBI')
  check('attendees', 'meeting_key', knownMeetings, 'Reunião')
  payload.actions.forEach((row, index) => {
    const meeting = text(row, 'meeting_key').toLowerCase(), idea = text(row, 'idea_mbi_id').toLowerCase()
    if (meeting && !knownMeetings.has(meeting)) issues.push({ severity:'error', domain:'actions', row:index + 2, field:'meeting_key', message:`Reunião "${text(row, 'meeting_key')}" não existe na importação nem na base local.` })
    if (idea && !knownIdeas.has(idea)) issues.push({ severity:'error', domain:'actions', row:index + 2, field:'idea_mbi_id', message:`Ideia/MBI "${text(row, 'idea_mbi_id')}" não existe na importação nem na base local.` })
  })
  return issues
}

export function previewLocalImport(snapshot: AppSnapshot, stored: ProgramImportPayload | undefined, payload: ProgramImportPayload): ImportPreview {
  const prior = mergeImportPayload(undefined, stored ?? emptyImportPayload())
  const snapshotKeys = currentKeys(snapshot)
  const inserts = {} as Record<ImportDomain, number>, updates = {} as Record<ImportDomain, number>
  for (const domain of domains) {
    const existing = new Set(prior[domain].map(keys[domain]))
    for (const value of snapshotKeys[domain] ?? []) existing.add(value)
    updates[domain] = payload[domain].filter((row) => existing.has(keys[domain](row))).length
    inserts[domain] = payload[domain].length - updates[domain]
  }
  return { totalRows:Object.values(payload).reduce((sum, rows) => sum + rows.length, 0), inserts, updates, issues:validateLocalReferences(snapshot, payload) }
}

function buildMonthlySavings(payload: ProgramImportPayload, annualTarget: number): MonthlySaving[] {
  let cumulativeTarget = 0, cumulativeForecast = 0, cumulativeActual = 0
  return monthNames.map((month, index) => {
    const monthKey = `${new Date().getFullYear()}-${String(index + 1).padStart(2, '0')}`
    const forecast = payload.forecasts.filter((row) => text(row, 'reference_month').startsWith(monthKey)).reduce((sum, row) => sum + number(row, 'forecast_value') + number(row, 'carry_over_value'), 0)
    const actual = payload.actuals.filter((row) => text(row, 'reference_month').startsWith(monthKey)).reduce((sum, row) => sum + number(row, 'actual_value'), 0)
    const target = annualTarget / 12
    cumulativeTarget += target; cumulativeForecast += forecast; cumulativeActual += actual
    return { month, monthNumber:index + 1, target, expected:forecast, forecast, actual, cumulativeTarget, cumulativeForecast, cumulativeActual }
  })
}

export function buildSnapshotFromImport(current: AppSnapshot, payload: ProgramImportPayload): AppSnapshot {
  const departments = new Map(payload.departments.map((row) => [text(row, 'code').toLowerCase(), text(row, 'name')]))
  const currentSquadByName = new Map(current.squads.map((row) => [row.name.toLowerCase(), row]))
  const squads: Squad[] = payload.squads.map((row) => {
    const code = text(row, 'code'), existing = currentSquadByName.get(text(row, 'name').toLowerCase())
    const members = payload.members.filter((member) => text(member, 'squad_code').toLowerCase() === code.toLowerCase()).map((member) => ({
      id:`local-member-${keyPart(text(member, 'external_key'))}`, name:text(member, 'member_name'), department:departments.get(text(member, 'department_code').toLowerCase()) ?? text(member, 'department_code'),
      role:text(member, 'member_role', 'Membro'), active:boolean(member, 'active'), joinedAt:text(member, 'joined_at', new Date().toISOString().slice(0, 10)),
    }))
    return { id:existing?.id ?? `local-squad-${keyPart(code)}`, name:text(row, 'name'), leader:members[0]?.name ?? '', members, departments:[...new Set(members.map((member) => member.department).filter(Boolean))], target:number(row, 'annual_target'), saving:0, ideasCount:0, approvedCount:0, implementedCount:0, meetingsCount:0, openActions:0, performance:0 }
  })
  const squadByCode = new Map(payload.squads.map((row, index) => [text(row, 'code').toLowerCase(), squads[index]]))
  const currentIdeaByMbi = new Map(current.ideas.map((row) => [row.mbiId?.toLowerCase(), row]))
  const ideas: Idea[] = payload.ideas.map((row) => {
    const mbiId=text(row, 'mbi_id'), existing=currentIdeaByMbi.get(mbiId.toLowerCase()), squad=squadByCode.get(text(row, 'squad_code').toLowerCase())
    const forecastRows=payload.forecasts.filter((item)=>text(item,'idea_mbi_id').toLowerCase()===mbiId.toLowerCase())
    const actualRows=payload.actuals.filter((item)=>text(item,'idea_mbi_id').toLowerCase()===mbiId.toLowerCase())
    return { id:existing?.id ?? `local-idea-${keyPart(mbiId)}`, mbiId, title:text(row,'title'), description:text(row,'description'), category:text(row,'category'), type:text(row,'idea_type') as Idea['type'], status:normalizeIdeaStatus(text(row,'status')), squadId:squad?.id ?? '', department:departments.get(text(row,'department_code').toLowerCase()) ?? text(row,'department_code'), owner:text(row,'owner_name'), creator:'Importação local', expectedSaving:number(row,'expected_saving'), approvedSaving:number(row,'approved_saving'), forecastSaving:forecastRows.length?forecastRows.reduce((sum,item)=>sum+number(item,'forecast_value')+number(item,'carry_over_value'),0):number(row,'forecast_saving'), actualSaving:actualRows.length?actualRows.reduce((sum,item)=>sum+number(item,'actual_value'),0):number(row,'actual_saving'), createdAt:text(row,'created_at',new Date().toISOString().slice(0,10)), submittedAt:text(row,'submitted_at')||undefined, plannedImplementation:text(row,'planned_implementation'), actualImplementation:text(row,'actual_implementation')||undefined, validation:text(row,'validation_method'), priority:text(row,'priority','Média') as Idea['priority'], risk:text(row,'risk','Médio') as Idea['risk'], tags:text(row,'tags').split(',').filter(Boolean), comments:existing?.comments??0, attachments:existing?.attachments??0, history:existing?.history??[] }
  })
  const ideaByMbi = new Map(ideas.map((row) => [row.mbiId?.toLowerCase(), row]))
  const attendees = new Map<string,string[]>()
  for (const row of payload.attendees) { const key=text(row,'meeting_key').toLowerCase(), list=attendees.get(key)??[]; list.push(text(row,'attendee_name')); attendees.set(key,list) }
  const meetings: Meeting[] = payload.meetings.map((row) => ({ id:`local-meeting-${keyPart(text(row,'external_key'))}`, title:text(row,'title'), squadId:squadByCode.get(text(row,'squad_code').toLowerCase())?.id??'', type:text(row,'meeting_type') as Meeting['type'], date:text(row,'meeting_date'), time:text(row,'start_time'), participants:attendees.get(text(row,'external_key').toLowerCase())??[], agenda:text(row,'agenda').split(/[;\n]/).filter(Boolean), notes:text(row,'notes'), minutes:text(row,'minutes'), status:text(row,'status','Agendada') as Meeting['status'] }))
  const meetingByKey = new Map(payload.meetings.map((row,index)=>[text(row,'external_key').toLowerCase(),meetings[index]]))
  const actions: ProgramAction[] = payload.actions.map((row)=>({ id:`local-action-${keyPart(text(row,'external_key'))}`, description:text(row,'description'), origin:text(row,'origin','Programa') as ProgramAction['origin'], meetingId:meetingByKey.get(text(row,'meeting_key').toLowerCase())?.id, ideaId:ideaByMbi.get(text(row,'idea_mbi_id').toLowerCase())?.id, squadId:squadByCode.get(text(row,'squad_code').toLowerCase())?.id??'', owner:text(row,'owner_name'), priority:text(row,'priority','Média') as ProgramAction['priority'], status:text(row,'status','Open') as ProgramAction['status'], dueDate:text(row,'due_date'), completedAt:text(row,'completed_at')||undefined }))
  const mbi = payload.mbi.map((row)=>({ id:`local-mbi-${keyPart(text(row,'idea_mbi_id'))}`, ideaId:ideaByMbi.get(text(row,'idea_mbi_id').toLowerCase())?.id??'', status:text(row,'status','Not Started') as AppSnapshot['mbi'][number]['status'], owner:text(row,'owner_name'), plannedDate:text(row,'planned_date'), registeredAt:text(row,'registered_at')||undefined, pending:text(row,'pending_reason'), note:text(row,'note'), slaDays:number(row,'sla_days') }))
  for (const squad of squads) {
    const squadIdeas=ideas.filter((idea)=>idea.squadId===squad.id), squadActions=actions.filter((action)=>action.squadId===squad.id)
    squad.ideasCount=squadIdeas.length; squad.approvedCount=squadIdeas.filter((idea)=>idea.status===APPROVED_IDEA_STATUS).length; squad.implementedCount=squadIdeas.filter((idea)=>idea.status===IMPLEMENTED_IDEA_STATUS).length
    squad.meetingsCount=meetings.filter((meeting)=>meeting.squadId===squad.id).length; squad.openActions=squadActions.filter((action)=>!['Completed','Cancelled'].includes(action.status)).length
    squad.saving=squadIdeas.reduce((sum,idea)=>sum+idea.approvedSaving,0); squad.performance=squad.target?Math.round(squad.saving/squad.target*100):0
  }
  const annualTarget=squads.reduce((sum,squad)=>sum+squad.target,0)
  return { profiles:[], squads, ideas, monthlySavings:buildMonthlySavings(payload,annualTarget), meetings, actions, mbi, notifications:[], generatedReports:current.generatedReports }
}
