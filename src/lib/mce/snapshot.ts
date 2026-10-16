import type { AppSnapshot } from '../../types/domain'
import type { MceState } from '../../types/mce'
import { monthNames } from '../utils/formatters'
import { roundMoney } from './calculations'

/** Managed financial totals use dated monthly snapshots; carryOver is informational. */
export function withMceSnapshot(snapshot:AppSnapshot,mce:MceState,year=new Date().getFullYear()):AppSnapshot {
  if(!mce.forecasts.length&&!mce.actuals.length)return {...snapshot,year,mce}
  const configured=new Map(mce.configurations.map(c=>[c.ideaId,c]))
  const tracked=new Set([...mce.forecasts,...mce.actuals].map(r=>r.ideaId))
  const closures=new Map(mce.closures.map(c=>[c.month,c.status]))
  const forecasts=mce.forecasts.filter(f=>f.month.startsWith(`${year}-`))
  // Imported historical actuals have no closure. Managed drafts stay in the MCE workspace.
  const actuals=mce.actuals.filter(a=>a.month.startsWith(`${year}-`)&&closures.get(a.month)!=='draft')
  const annualTarget=snapshot.squads.reduce((s,squad)=>s+squad.target,0)
  let cumulativeTarget=0,cumulativeForecast=0,cumulativeActual=0
  return {...snapshot,year,mce,ideas:snapshot.ideas.map(idea=>{
    const c=configured.get(idea.id)
    return {...idea,...(c?{mceMethod:c.method,mceAnnualSaving:c.annualSaving,mceBpAnnualVolume:c.annualVolume,actualImplementation:c.epiDate}:{}),...(tracked.has(idea.id)?{forecastSaving:roundMoney(forecasts.filter(f=>f.ideaId===idea.id).reduce((s,f)=>s+f.planned,0)),actualSaving:roundMoney(actuals.filter(a=>a.ideaId===idea.id).reduce((s,a)=>s+a.actual,0))}:{})}
  }),monthlySavings:monthNames.map((month,index)=>{
    const key=`${year}-${String(index+1).padStart(2,'0')}-01`
    const forecast=roundMoney(forecasts.filter(f=>f.month===key).reduce((s,f)=>s+f.planned,0))
    const actual=roundMoney(actuals.filter(a=>a.month===key).reduce((s,a)=>s+a.actual,0))
    const target=roundMoney(annualTarget/12)
    cumulativeTarget+=target;cumulativeForecast+=forecast;cumulativeActual+=actual
    return {month,monthNumber:index+1,target,expected:forecast,forecast,actual,cumulativeTarget,cumulativeForecast,cumulativeActual}
  })}
}
