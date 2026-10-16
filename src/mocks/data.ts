import type { AppSnapshot, Idea, IdeaStatus, IdeaType, Meeting, NotificationItem, Profile, ProgramAction, Squad } from '../types/domain'
import { monthNames } from '../lib/utils/formatters'
import { IDEA_STATUSES, IMPLEMENTED_IDEA_STATUS, INITIAL_IDEA_STATUS, isApprovedIdeaStatus } from '../lib/ideaStatus'

const squadPeople = [
  ['Lucas Alfonso Brigatto', 'Felipe Vizentin Maia', 'Lucas Almeida Franco', 'Matheus de Lima Macedo', 'Arthur Locatelli Santurbano'],
  ['Sergio Henrique Pinto', 'Thierry Franco Monteiro', 'Gabriel Mendes Gozzer', 'Caio Marchesani Schoereder', 'Lucas de Oliveira Rodrigues', 'Rayan Queiroz Harder'],
  ['Leandro Zaidan Nunes', 'Jessica Pereira da Silva', 'Felipe Freire Ramos', 'Tiago da Silva de Lara', 'Julio Cesar Barreiro de Lima'],
  ['Debora Vitoria Oliveira Medeiros', 'Ramon Victor Fortes', 'Ricardo Martins dos Santos', 'Linda Helena Coutinho Andraues', 'Felipe Gregolin'],
  ['Thiago Cazemiro Almeida Pina', 'Raphael Garcia Domingues', 'Maria Fernanda Baptista de Oliveira', 'Levi Buck Borges', 'Rafael Tezoto', 'Kaue Rossato'],
  ['Douglas Demaret Black Neto', 'Giovanni Gustavo Gobbo', 'Henrique Zandoná Berto', 'Lucas Dias do Val', 'Eric Tadeu Reis'],
  ['Daniela Resende Lima', 'Monique de Godoi Ribeiro', 'Rodrigo Carradore', 'Moises Kwon'],
  ['Samuel de Francisco Lazarim', 'Fabio Giordani', 'Henrique Zandoná Berto'],
]

const squadSavings = [448000, 603000, 372000, 520000, 1026000, 1582177.42, 319000, 411000]
const departments = ['SPEC', 'Materials', 'PCP', 'Quality Assurance', 'Cost Optimization']

export const mockSquads: Squad[] = squadPeople.map((people, index) => ({
  id: `squad-${index + 1}`,
  name: `SQUAD ${String(index + 1).padStart(2, '0')}`,
  leader: people[0],
  members: people.map((name, memberIndex) => ({
    id: `member-${index + 1}-${memberIndex + 1}`,
    name,
    department: departments[(index + memberIndex) % departments.length],
    role: memberIndex === 0 ? 'Líder' : 'Membro',
    active: true,
    joinedAt: `2026-0${(memberIndex % 4) + 1}-01`,
  })),
  departments: departments.slice(0, 3 + (index % 3)),
  target: index === 5 ? 1900000 : 1500000 + index * 75000,
  saving: squadSavings[index],
  ideasCount: 4 + (index % 3),
  approvedCount: 1 + (index % 3),
  implementedCount: index % 3,
  meetingsCount: 5 + index,
  openActions: 1 + (index % 4),
  performance: Math.round((squadSavings[index] / (index === 5 ? 1900000 : 1500000 + index * 75000)) * 100),
}))

const ideaTitles = [
  'Otimização de embalagem Latch Tailgate HS525P10', 'Conversão de fornecedor local para brackets',
  'Redução de espessura do separador plástico', 'Aumento da ocupação de containers CKD',
  'Otimização da rota interna de abastecimento', 'Reutilização de racks metálicos retornáveis',
  'Redução de filme stretch no sequenciamento', 'Padronização de caixas para peças pequenas',
  'Eliminação de proteção secundária do console', 'Melhoria do fator de ocupação SU2B',
  'Redução de custo do label de identificação', 'Aumento de peças por pallet door trim',
  'Conversão de material importado para nacional', 'Redução do ciclo de conferência logística',
  'Otimização de embalagem do rear bumper', 'Rebalanceamento da janela de recebimento',
  'Redução de espuma protetora no head lamp', 'Novo arranjo de cargas milk run',
  'Consolidação de fornecedores no inbound', 'Redução de descarte de divisórias PP',
  'Aumento da camada por case tailgate', 'Revisão da frequência de coleta JIT',
  'Substituição de embalagem one-way', 'Otimização do estoque de segurança',
  'Redução de movimentação com empilhadeira', 'Adequação do lote de peças service',
  'Otimização de container para transmission', 'Redução de consumo de etiquetas térmicas',
  'Revisão de custo de manuseio portuário', 'Aumento de cubagem no transporte nacional',
  'Eliminação de inspeção logística duplicada', 'Redução de embalagem para garnish',
  'Padronização de pallets entre fornecedores', 'Otimização da sequência de descarga',
  'Conversão de cinta plástica para reutilizável', 'Redução do custo de armazenagem externa',
]
const statuses: readonly IdeaStatus[] = IDEA_STATUSES
const types: IdeaType[] = ['Package', 'Parts', 'Process']

export const mockIdeas: Idea[] = ideaTitles.map((title, index) => {
  const status = statuses[index % statuses.length]
  const squad = mockSquads[index % 8]
  const expected = 95000 + (index * 43111) % 490000
  const approved = isApprovedIdeaStatus(status) ? Math.round(expected * 0.91) : 0
  const forecast = approved ? Math.round(approved * (0.72 + (index % 4) * 0.06)) : Math.round(expected * 0.24)
  const actual = status === IMPLEMENTED_IDEA_STATUS ? Math.round(forecast * 0.78) : 0
  const createdMonth = (index % 8) + 1
  return {
    id: `idea-${index + 1}`,
    mbiId: index % 4 === 0 ? undefined : `MBI-${createdMonth}-2026-${String(index + 1).padStart(4, '0')}`,
    title,
    description: `Oportunidade identificada pelo ${squad.name} para reduzir custos de ${types[index % 3].toLowerCase()} com validação técnica e financeira rastreável.`,
    category: ['Logística', 'Embalagem', 'Material', 'Processo'][index % 4],
    type: types[index % 3], status, squadId: squad.id,
    department: departments[index % departments.length], owner: squad.members[(index + 1) % squad.members.length].name,
    creator: squad.leader, expectedSaving: expected, approvedSaving: approved, forecastSaving: forecast, actualSaving: actual,
    createdAt: `2026-${String(createdMonth).padStart(2, '0')}-${String((index % 24) + 1).padStart(2, '0')}`,
    submittedAt: status === INITIAL_IDEA_STATUS ? undefined : `2026-${String(createdMonth).padStart(2, '0')}-${String((index % 20) + 5).padStart(2, '0')}`,
    plannedImplementation: `2026-${String(Math.min(createdMonth + 3, 12)).padStart(2, '0')}-15`,
    actualImplementation: status === IMPLEMENTED_IDEA_STATUS ? `2026-${String(Math.min(createdMonth + 2, 12)).padStart(2, '0')}-12` : undefined,
    validation: types[index % 3] === 'Package' ? 'Validação via SAP Containers' : types[index % 3] === 'Parts' ? 'Validação via EO Approval' : 'Validação técnica específica',
    priority: ['Baixa', 'Média', 'Alta', 'Crítica'][index % 4] as Idea['priority'], risk: ['Baixo', 'Médio', 'Alto'][index % 3] as Idea['risk'],
    tags: [types[index % 3], ['SU2B', 'Logística', 'Localização'][index % 3]], comments: index % 6, attachments: index % 4,
    history: [
      { id: `hist-${index}-1`, status: INITIAL_IDEA_STATUS, date: `2026-${String(createdMonth).padStart(2, '0')}-01`, author: squad.leader, note: 'Ideia criada no banco mestre.' },
      ...(status === INITIAL_IDEA_STATUS ? [] : [{ id: `hist-${index}-2`, status, date: `2026-${String(createdMonth).padStart(2, '0')}-15`, author: 'Production Control Admin', note: `Status atualizado para ${status}.` }]),
    ],
  }
})

const monthActuals = [510000, 680000, 790000, 830000, 910000, 1040000, 720000, 640000, 0, 0, 0, 0]
const monthForecasts = [540000, 720000, 820000, 890000, 1010000, 1120000, 1210000, 1340000, 1510000, 1670000, 1820000, 1960000]
let cumulativeTarget = 0, cumulativeForecast = 0, cumulativeActual = 0
const monthlySavings = monthNames.map((month, index) => {
  const target = 1250000, forecast = monthForecasts[index], actual = monthActuals[index]
  cumulativeTarget += target; cumulativeForecast += forecast; cumulativeActual += actual
  return { month, monthNumber: index + 1, target, expected: Math.round(forecast * 1.12), forecast, actual, cumulativeTarget, cumulativeForecast, cumulativeActual }
})

export const mockMeetings: Meeting[] = Array.from({ length: 12 }, (_, index) => ({
  id: `meeting-${index + 1}`,
  title: `${['Follow Up', 'Brainstorm', 'Out of Doors'][index % 3]} — ${mockSquads[index % 8].name}`,
  squadId: mockSquads[index % 8].id,
  type: ['Follow Up', 'Brainstorm', 'Out of Doors'][index % 3] as Meeting['type'],
  date: `2026-${String(8 + Math.floor(index / 6)).padStart(2, '0')}-${String(26 + (index % 5)).padStart(2, '0')}`,
  time: `${9 + (index % 7)}:00`, participants: mockSquads[index % 8].members.slice(0, 4).map((m) => m.name),
  agenda: ['Revisão das ideias prioritárias', 'Pendências de validação', 'Próximos marcos'],
  notes: 'Evolução revisada com responsáveis e prazos atualizados.', minutes: 'Decisões registradas e ações direcionadas aos responsáveis.',
  status: index < 3 ? 'Concluída' : 'Agendada',
}))

export const mockActions: ProgramAction[] = Array.from({ length: 18 }, (_, index) => ({
  id: `action-${index + 1}`,
  description: ['Validar memória de cálculo', 'Confirmar container no SAP', 'Obter EO approval', 'Atualizar cadastro MBI', 'Revisar forecast MCE', 'Anexar evidência técnica'][index % 6],
  origin: ['Ideia', 'MBI', 'MCE', 'Reunião'][index % 4] as ProgramAction['origin'], meetingId: `meeting-${(index % 12) + 1}`, ideaId: `idea-${(index % 36) + 1}`,
  squadId: `squad-${(index % 8) + 1}`, owner: mockSquads[index % 8].members[index % mockSquads[index % 8].members.length].name,
  priority: ['Média', 'Alta', 'Crítica'][index % 3] as ProgramAction['priority'], status: ['Open', 'In Progress', 'Blocked', 'Completed'][index % 4] as ProgramAction['status'],
  dueDate: `2026-0${8 + (index % 2)}-${String(20 + (index % 9)).padStart(2, '0')}`, completedAt: index % 4 === 3 ? '2026-08-25' : undefined,
}))

const mockProfiles: Profile[] = [
  { id: 'profile-demo', name: 'Production Control Admin', email: 'pc.admin@demo.local', role: 'ADMIN', department: 'Production Control', active: true },
  ...mockSquads.map((s, i) => ({ id: `profile-${i + 1}`, name: s.leader, email: `squad${i + 1}.leader@demo.local`, role: 'SQUAD_LEADER' as const, department: 'Production Control', squadId: s.id, active: true })),
]

const mockNotifications: NotificationItem[] = [
  { id: 'n1', title: 'Validação pendente', message: 'A ideia MBI-2-2026-0018 aguarda EO Approval.', type: 'warning', date: '2026-08-26', read: false },
  { id: 'n2', title: 'Saving atualizado', message: 'O Actual de agosto recebeu novos valores.', type: 'success', date: '2026-08-26', read: false },
  { id: 'n3', title: 'Ação próxima do prazo', message: 'Três ações vencem nas próximas 48 horas.', type: 'critical', date: '2026-08-25', read: false },
  { id: 'n4', title: 'Reunião agendada', message: 'Follow Up do SQUAD 06 confirmado.', type: 'info', date: '2026-08-24', read: true },
]

export const mockSnapshot: AppSnapshot = {
  profiles: mockProfiles,
  squads: mockSquads,
  ideas: mockIdeas,
  monthlySavings,
  meetings: mockMeetings,
  actions: mockActions,
  mbi: mockIdeas.slice(0, 24).map((idea, index) => ({
    id: `mbi-${index + 1}`, ideaId: idea.id,
    status: ['Pending', 'In Progress', 'Registered', 'Validated', 'Issue', 'Not Started'][index % 6] as AppSnapshot['mbi'][number]['status'],
    owner: idea.owner, plannedDate: `2026-08-${String(10 + (index % 18)).padStart(2, '0')}`,
    registeredAt: index % 6 > 1 && index % 6 < 5 ? `2026-08-${String(12 + (index % 14)).padStart(2, '0')}` : undefined,
    pending: index % 3 === 0 ? 'Completar texto em inglês' : index % 3 === 1 ? 'Anexar memória de cálculo' : 'Sem pendência crítica',
    note: 'Cadastro acompanhado pelo Production Control.', slaDays: 5 + (index % 8),
  })),
  notifications: mockNotifications,
  generatedReports: [],
}
