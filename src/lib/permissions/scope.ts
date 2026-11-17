import type { AppSnapshot, Profile, Idea, NotificationItem } from '../../types/domain'
import type { MceState } from '../../types/mce'
import { monthNames } from '../utils/formatters'

export function scopeMce(state:MceState, ids:Set<string>):MceState {
  return {...state, configurations:state.configurations.filter(r=>ids.has(r.ideaId)), forecasts:state.forecasts.filter(r=>ids.has(r.ideaId)), actuals:state.actuals.filter(r=>ids.has(r.ideaId)), events:state.events.filter(r=>r.ideaId && ids.has(r.ideaId))}
}

/** Beneficiary access is read-only; write authorization continues to use the operational squad. */
export function canReadIdea(actor:Profile,idea:Idea):boolean {
  return actor.active&&(actor.role!=='SQUAD_MEMBER'||Boolean(actor.squadId)&&(idea.squadId===actor.squadId||Boolean(idea.annualApproval?.shares.some(s=>s.squadId===actor.squadId))))
}

export function canReadNotification(actor:Profile,item:NotificationItem):boolean {
  if(item.recipientId)return item.recipientId===actor.id
  if(item.audience==='ADMIN')return actor.role==='ADMIN'
  if(item.squadId)return actor.role!=='SQUAD_MEMBER'||actor.squadId===item.squadId
  return actor.role!=='SQUAD_MEMBER'
}

function notificationsFor(snapshot:AppSnapshot,actor:Profile):NotificationItem[] {
  return snapshot.notifications.filter(item=>canReadNotification(actor,item)).map(item=>({...item,read:item.read||Boolean(item.readBy?.includes(actor.id))}))
}

/** Remove records before returning data to a participant, including global aggregates. */
export function scopeSnapshot(snapshot:AppSnapshot, actor:Profile):AppSnapshot {
  if(!actor.active) throw new Error('Usuário inativo.')
  if(actor.role==='ADMIN') return {...snapshot,notifications:notificationsFor(snapshot,actor)}
  if(actor.role==='MANAGER') return {...snapshot,profiles:snapshot.profiles.filter(p=>p.id===actor.id),notifications:notificationsFor(snapshot,actor)}
  const ideas=snapshot.ideas.filter(i=>canReadIdea(actor,i))
  const ids=new Set(ideas.map(i=>i.id))
  const squads=snapshot.squads.filter(s=>s.id===actor.squadId)
  const ownAnnualSquads=snapshot.annualCredits?.squads.filter(s=>s.squadId===actor.squadId)??[]
  const annualCredits=snapshot.annualCredits?{...snapshot.annualCredits,total:ownAnnualSquads.reduce((sum,s)=>sum+s.approved,0),ideas:ideas.filter(i=>i.annualApproval?.year===snapshot.annualCredits?.year&&i.annualApproval?.shares.some(s=>s.squadId===actor.squadId)).length,squads:ownAnnualSquads}:undefined
  const mce=snapshot.mce?scopeMce(snapshot.mce,ids):undefined
  const year=snapshot.year??new Date().getFullYear()
  let cumulativeTarget=0,cumulativeForecast=0,cumulativeActual=0
  const monthlySavings=monthNames.map((month,index)=>{
    const key=`${year}-${String(index+1).padStart(2,'0')}-01`
    const target=squads.reduce((sum,s)=>sum+s.target,0)/12
    const forecast=(mce?.forecasts??[]).filter(f=>f.month===key).reduce((sum,f)=>sum+f.planned,0)
    const actual=(mce?.actuals??[]).filter(a=>a.month===key&&!mce?.closures.some(c=>c.month===key&&c.status==='draft')).reduce((sum,a)=>sum+a.actual,0)
    cumulativeTarget+=target;cumulativeForecast+=forecast;cumulativeActual+=actual
    return {month,monthNumber:index+1,target,forecast,expected:forecast,actual,cumulativeTarget,cumulativeForecast,cumulativeActual}
  })
  return {...snapshot, ideas, squads:snapshot.squads.filter(s=>s.id===actor.squadId), profiles:snapshot.profiles.filter(p=>p.id===actor.id),
    meetings:snapshot.meetings.filter(m=>m.squadId===actor.squadId), actions:snapshot.actions.filter(a=>a.squadId===actor.squadId),
    mbi:snapshot.mbi.filter(m=>ids.has(m.ideaId)), notifications:notificationsFor(snapshot,actor), generatedReports:snapshot.generatedReports.filter(report=>report.generatedBy===actor.id),
    monthlySavings, mce, annualCredits}
}
