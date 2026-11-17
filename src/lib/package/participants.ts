/** Relação informada pelo usuário em 14/10/2026. Não representa validação em RH. */
export const participantDirectoryVersion = 'user-roster-2026-10-14'
export interface PackageParticipant {
  id: string
  profileId?: string
  active?: boolean
  name: string
  aliases: string[]
  hmc: string | null
  squadCode: string
  squadId: string
  department: string
  isScrumMaster: boolean
  sourceVersion: string
}

const person = (id: string, squadCode: string, name: string, department: string, hmc: string | null, isScrumMaster = false, aliases: string[] = []): PackageParticipant => ({
  id, squadCode, squadId: `squad-${Number(squadCode)}`, name, department, hmc, isScrumMaster, aliases, sourceVersion: participantDirectoryVersion,
})

export const packageParticipants: readonly PackageParticipant[] = [
  person('package-person-001','01','Eric Tadeu Reis','Logística','37105884',true),
  person('package-person-002','01','Felipe Vizentin Maia','Materiais LP','37105073',false,['Felipe Maia Vizentin']),
  person('package-person-003','01','Lucas Almeida Franco','Materiais KD','37104452'),
  person('package-person-004','01','Matheus de Lima Macedo','Motores','37108464'),
  person('package-person-005','01','Arthur Locatelli','Logística',null),
  person('package-person-006','02','Sergio Henrique Pinto','Logística','37104780',true),
  person('package-person-007','02','Thierry Franco Monteiro','Materiais KD','37107505'),
  person('package-person-008','02','Gabriel Mendes Gozzer','Process','37104098'),
  person('package-person-009','02','Caio Marchesani Schoereder','Spec','37108147'),
  person('package-person-010','02','Lucas de Oliveira Rodrigues','Motores','37100815'),
  person('package-person-011','02','Rayan Queiroz Harder','Materiais LP','37107728'),
  person('package-person-012','03','Leandro Zaidan Nunes','Process','37109323'),
  person('package-person-013','03','Jessica Pereira da Silva','Spec','37108481'),
  person('package-person-014','03','Felipe Freire Ramos','Materiais KD','37107470'),
  person('package-person-015','03','Tiago da Silva de Lara','Motores','37107819'),
  person('package-person-016','03','Julio Cesar Barreiro de Lima','Materiais LP','37105672'),
  person('package-person-017','04','Debora Vitoria Oliveira Medeiros','Process','37106872',true),
  person('package-person-018','04','Ramon Victor Fortes','Materiais LP','37107269'),
  person('package-person-019','04','Ricardo Martins dos Santos','Materiais KD','37107180'),
  person('package-person-020','04','Linda Helena Coutinho Andraues','Motores','37108303'),
  person('package-person-021','04','Felipe Gregolin','Spec','37108758'),
  person('package-person-022','05','Thiago Cazemiro Almeida Pina','Motores','37100495',true),
  person('package-person-023','05','Raphael Garcia Domingues','Materiais LP','37101732'),
  person('package-person-024','05','Maria Fernanda Baptista de Oliveira','Logística','37109241'),
  person('package-person-025','05','Levi Buck Borges','Materiais KD','37108462'),
  person('package-person-026','05','Rafael Tezoto','Spec','37107815'),
  person('package-person-027','05','Kaue Rossato','Process','37103001'),
  person('package-person-028','06','Douglas Demaret Black Neto','Motores','37100117',true),
  person('package-person-029','06','Giovanni Gustavo Gobbo','Materiais LP','37107171'),
  person('package-person-030','06','Henrique Zandoná Berto','Materiais KD',null),
  person('package-person-031','06','Lucas Dias do Val','Spec','37107734'),
  person('package-person-032','06','Aline da Silva Oliveira Sturion','Process',null),
  person('package-person-033','07','Daniela Resende Lima','Materiais KD','37100992',true),
  person('package-person-034','07','Monique de Godoi Ribeiro','Logística','37108067'),
  person('package-person-035','07','Rodrigo Carradore','Motores','37106735'),
  person('package-person-036','07','Moises Kwon','Logística','37106385'),
  person('package-person-037','08','Samuel de Francisco Lazarim','Materiais LP','37104879',true),
  person('package-person-038','08','Fabio Giordani','Motores','37100131'),
  person('package-person-039','08','Thais Rosana Lopes','Materiais KD',null),
  person('package-person-040','08','Giovanna Ribeiro Rizzato','Logística',null),
]

export const normalizeParticipantSearch = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLocaleLowerCase('pt-BR').replace(/\s+/g,' ')
function distance(a: string, b: string) {
  let previous = Array.from({length:b.length+1},(_,i)=>i)
  for(let i=1;i<=a.length;i++) { const row=[i]; for(let j=1;j<=b.length;j++)row[j]=Math.min(row[j-1]+1,previous[j]+1,previous[j-1]+Number(a[i-1]!==b[j-1])); previous=row }
  return previous[b.length]
}
function nameScore(name: string, query: string): number {
  const normalized=normalizeParticipantSearch(name)
  if(normalized===query)return 1000
  if(normalized.startsWith(query))return 800
  if(normalized.includes(query))return 700
  const words=normalized.split(' '),terms=query.split(' ')
  if(terms.every(t=>words.some(w=>w.startsWith(t))))return 600
  if(terms.every(t=>words.some(w=>w.startsWith(t)||(t.length>=4&&Math.abs(w.length-t.length)<=2&&distance(w,t)<=(t.length>=6?2:1)))))return 300
  return 0
}
export function searchPackageParticipants(query: string, limit=8, directory:readonly PackageParticipant[]=packageParticipants): PackageParticipant[] {
  const q=normalizeParticipantSearch(query)
  if(!q)return []
  return directory.map(p=>({p,score:p.hmc===q?2000:/^\d+$/.test(q)?(p.hmc?.startsWith(q)?1200:0):Math.max(...[p.name,...p.aliases].map(n=>nameScore(n,q)))}))
    .filter(row=>row.score>0).sort((a,b)=>b.score-a.score||a.p.name.localeCompare(b.p.name,'pt-BR')).slice(0,limit).map(row=>structuredClone(row.p))
}
export function findPackageParticipant(id: string) { const participant=packageParticipants.find(p=>p.id===id);return participant?structuredClone(participant):undefined }
export function participantSnapshot(value: PackageParticipant): PackageParticipant {
  return {...value,aliases:[...value.aliases],hmc:value.hmc?.trim()||null}
}
