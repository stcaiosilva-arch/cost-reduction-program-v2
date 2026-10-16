import type { BusinessPlanEntry, PartVolumeImportPayload, VolumeAttributes } from '../types/part-volume'
export const demoVolumeAttributes:VolumeAttributes={model:'BC4b',market:'DOM',body:'BC4b',engine:'1.0 TGDI',transmission:'6AT'}
export function partVolumeDemo():PartVolumeImportPayload[] {
  const now='2026-01-01T00:00:00.000Z', pplId='00000000-0000-4000-8000-000000000101', bpId='00000000-0000-4000-8000-000000000102'
  const base={fileName:'Dados demonstrativos',fileHash:'demo',importedAt:now,importedBy:'Demo',rowCount:0,configurationCount:0,applicationCount:0,warnings:[],status:'completed' as const,coverageComplete:true}
  const configs=[{...demoVolumeAttributes,id:'dom',label:'BC4b DOM TGDI 6AT',sourceImportId:pplId},{...demoVolumeAttributes,market:'EXP',id:'exp',label:'BC4b EXP TGDI 6AT',sourceImportId:pplId},
    {...demoVolumeAttributes,model:'SU2b',body:'SU2b',id:'su2',label:'SU2b DOM',sourceImportId:pplId}]
  const parts=[{id:'28270 07BE0',partNumber:'28270 07BE0',searchKey:'2827007BE0',partName:'INTERCOOLER ASSY',supplier:'DOO WON (demo)',eoNumber:'C07SE163',group:'',source:'',upgVc:'',code:'',sourceImportId:pplId}]
  const applications=configs.slice(0,2).map(c=>({id:`app-${c.id}`,partId:parts[0].id,vehicleConfigurationId:c.id,quantityPerVehicle:1,sourceImportId:pplId}))
  const rows=[['DOM','1.0 Kappa','5MT',22183],['DOM','1.0 TGDI','6AT',11467],['EXP','1.0 Kappa','5MT',503],['EXP','1.0 TGDI','6AT',1747],['EXP','1.0 TGDI','6MT',0]] as const
  const businessPlan:BusinessPlanEntry[]=rows.map(([market,engine,transmission,total],i)=>({...demoVolumeAttributes,market,engine,transmission,id:`bp-${i}`,year:2026,rowKind:'DETAIL' as const,
    monthlyVolumes:Array.from({length:12},(_,m)=>Math.floor(total/12)+(m<total%12?1:0)),annualVolume:total,sourceImportId:bpId,createdAt:now,updatedAt:now}))
  businessPlan.push({...businessPlan[0],model:'SU2b',body:'SU2b',engine:'1.0 TGDI',transmission:'6AT',id:'su2',annualVolume:66011,monthlyVolumes:Array.from({length:12},(_,m)=>Math.floor(66011/12)+(m<66011%12?1:0))})
  return [{job:{...base,fileHash:'demo-ppl',id:pplId,kind:'ppl',year:null,rowCount:1,configurationCount:3,applicationCount:2},parts,configurations:configs,applications,businessPlan:[]},
    {job:{...base,fileHash:'demo-bp',id:bpId,kind:'bp',year:2026,rowCount:6},parts:[],configurations:[],applications:[],businessPlan}]
}
