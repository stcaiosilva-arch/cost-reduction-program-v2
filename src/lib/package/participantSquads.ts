import type { PackageParticipant } from './participants'
import type { Squad } from '../../types/domain'
export function applyParticipantSquads(squads:Squad[],participants:PackageParticipant[]):Squad[]{
  return squads.map(squad=>{
    if(!/^squad-[1-8]$/.test(squad.id))return squad
    const people=participants.filter(p=>p.squadId===squad.id),existing=new Map(squad.members.map(m=>[m.id,m]))
    return {...squad,leader:people.filter(p=>p.isScrumMaster&&p.active!==false).map(p=>p.name).join(', ')||'Scrum Master nao informado',departments:[...new Set(people.map(p=>p.department))],members:people.map(p=>({id:p.id,profileId:p.profileId,name:p.name,hmc:p.hmc,department:p.department,role:p.isScrumMaster?'Scrum Master':'Participante',active:p.active!==false,joinedAt:existing.get(p.id)?.joinedAt??''}))}
  })
}
