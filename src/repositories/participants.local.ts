import { randomUUID } from '../lib/utils/uuid'
import { localDb } from '../lib/database/localDb'
import { packageParticipants, searchPackageParticipants, type PackageParticipant } from '../lib/package/participants'
import type { Squad } from '../types/domain'

export interface ParticipantMembershipChange { id: string; participantId: string; previousSquad: string; nextSquad: string; changedAt: string }
export async function listLocalParticipants() {
  await localDb.transaction('rw',localDb.studioParticipants,async()=>{
    if(!await localDb.studioParticipants.count())await localDb.studioParticipants.bulkAdd(structuredClone([...packageParticipants]))
  })
  return (await localDb.studioParticipants.toArray()).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))
}
export function applyParticipantSquads(squads: Squad[], participants:PackageParticipant[]):Squad[] {
  return squads.map(squad=>{
    if(!/^squad-[1-8]$/.test(squad.id))return squad
    const people=participants.filter(p=>p.squadId===squad.id),existing=new Map(squad.members.map(m=>[m.id,m]))
    return {...squad,leader:people.filter(p=>p.isScrumMaster).map(p=>p.name).join(', ')||'Scrum Master não informado',departments:[...new Set(people.map(p=>p.department))],members:people.map(p=>({id:p.id,name:p.name,hmc:p.hmc,department:p.department,role:p.isScrumMaster?'Scrum Master':'Participante',active:true,joinedAt:existing.get(p.id)?.joinedAt??''}))}
  })
}
export class LocalParticipantRepository {
  listParticipants(){return listLocalParticipants()}
  async searchParticipants(query:string){return searchPackageParticipants(query,8,await listLocalParticipants())}
  async updateParticipantSquad(participantId:string,squadCode:string){
    if(!/^0[1-8]$/.test(squadCode))throw new Error('Selecione um Squad de 01 a 08.')
    await listLocalParticipants()
    return localDb.transaction('rw',[localDb.studioParticipants,localDb.participantMembershipChanges],async()=>{
      const prior=await localDb.studioParticipants.get(participantId)
      if(!prior)throw new Error('Participante não encontrado na relação local.')
      if(prior.squadCode===squadCode)return prior
      const change:ParticipantMembershipChange={id:randomUUID(),participantId,previousSquad:prior.squadCode,nextSquad:squadCode,changedAt:new Date().toISOString()}
      const next={...prior,squadCode,squadId:`squad-${Number(squadCode)}`,sourceVersion:`${prior.sourceVersion.split('/')[0]}/${change.id}`}
      await localDb.studioParticipants.put(next);await localDb.participantMembershipChanges.add(change)
      return next
    })
  }
}
