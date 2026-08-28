import { supabase } from '../lib/supabase/client'
import { monthNames } from '../lib/utils/formatters'
import type { AppSnapshot, GeneratedReport, Idea, IdeaDraft, IdeaStatus, IdeaType, ImportCommitRequest, ImportDomain, ImportJob, ImportPreview, MbiStatus, Priority, ProgramImportPayload, ReportFilterRequest, ReportStatus, ReportType, ResetPreview, ResetResult, Risk } from '../types/domain'
import type { DataRepository } from './contracts'

interface DbIdea {
  id:string;code:string;mbi_id?:string;title:string;description:string;category:string;idea_type:IdeaType;status:IdeaStatus;squad_id:string;
  department_name?:string;owner_name:string;expected_saving:number;approved_saving:number;forecast_saving:number;actual_saving:number;
  created_at:string;submitted_at?:string;planned_implementation?:string;actual_implementation?:string;validation_method?:string;priority:Priority;risk:Risk;tags?:string[]
}
interface DbSquad { id:string;name:string;annual_target:number;squad_members?:Array<{id:string;member_name:string;member_role:string;active:boolean;joined_at:string;departments?:{name:string}|null}> }
interface DbProfile { id:string;name:string;email:string;role:AppSnapshot['profiles'][number]['role'];active:boolean;departments?:{name:string}|null }
interface DbMeeting { id:string;title:string;squad_id:string;meeting_type:AppSnapshot['meetings'][number]['type'];meeting_date:string;start_time:string;agenda:string[];notes?:string;minutes?:string;status:AppSnapshot['meetings'][number]['status'];meeting_attendees?:Array<{attendee_name:string}> }
interface DbAction { id:string;description:string;origin:AppSnapshot['actions'][number]['origin'];meeting_id?:string;idea_id?:string;squad_id:string;owner_name:string;priority:Priority;status:AppSnapshot['actions'][number]['status'];due_date:string;completed_at?:string }
interface DbMbi { id:string;idea_id:string;status:MbiStatus;owner_name:string;planned_date:string;registered_at?:string;pending_reason?:string;note?:string;sla_days:number }
interface DbNotification { id:string;title:string;message:string;notification_type:string;created_at:string;read_at?:string }
interface DbSaving { reference_month:string;forecast_value?:number;actual_value?:number }
interface DbGeneratedReport { id:string;report_type:ReportType;name:string;filters:ReportFilterRequest;status:ReportStatus;generated_by:string;generated_by_name:string;file_name?:string;storage_path?:string;mime_type:string;size_bytes?:number;error_message?:string;created_at:string;completed_at?:string }
interface DbImportJob { id:string;file_name:string;file_hash:string;status:'completed'|'failed';total_rows:number;inserted_rows:number;updated_rows:number;warning_count:number;created_by_name:string;created_at:string;completed_at?:string;error_message?:string }

const mapGeneratedReport=(row:DbGeneratedReport):GeneratedReport=>({ id:row.id,type:row.report_type,name:row.name,filters:row.filters,status:row.status,generatedBy:row.generated_by,generatedByName:row.generated_by_name,fileName:row.file_name,filePath:row.storage_path,mimeType:row.mime_type,sizeBytes:row.size_bytes,error:row.error_message,createdAt:row.created_at,completedAt:row.completed_at })
const mapImportJob=(row:DbImportJob):ImportJob=>({id:row.id,fileName:row.file_name,fileHash:row.file_hash,status:row.status,totalRows:row.total_rows,insertedRows:row.inserted_rows,updatedRows:row.updated_rows,warningCount:row.warning_count,createdByName:row.created_by_name,createdAt:row.created_at,completedAt:row.completed_at,error:row.error_message})

const mapIdea=(row:DbIdea):Idea=>({
  id:row.id,code:row.code,mbiId:row.mbi_id,title:row.title,description:row.description,category:row.category,type:row.idea_type,status:row.status,squadId:row.squad_id,
  department:row.department_name??'Production Control',owner:row.owner_name,creator:'Usuário autenticado',expectedSaving:Number(row.expected_saving),approvedSaving:Number(row.approved_saving),forecastSaving:Number(row.forecast_saving),actualSaving:Number(row.actual_saving),
  createdAt:row.created_at.slice(0,10),submittedAt:row.submitted_at?.slice(0,10),plannedImplementation:row.planned_implementation??row.created_at.slice(0,10),actualImplementation:row.actual_implementation,
  validation:row.validation_method??'Validação a definir',priority:row.priority,risk:row.risk,tags:row.tags??[],comments:0,attachments:0,history:[],
})

function ideaPayload(input:Partial<Idea>|IdeaDraft){
  const payload:Record<string,unknown>={}
  const assign=(key:string,value:unknown)=>{if(value!==undefined)payload[key]=value}
  assign('mbi_id',input.mbiId);assign('title',input.title);assign('description',input.description);assign('category',input.category);assign('idea_type',input.type);assign('status',input.status);assign('squad_id',input.squadId);assign('department_name',input.department);assign('owner_name',input.owner);assign('expected_saving',input.expectedSaving);assign('approved_saving',input.approvedSaving);assign('forecast_saving',input.forecastSaving);assign('actual_saving',input.actualSaving);assign('submitted_at',input.submittedAt);assign('planned_implementation',input.plannedImplementation);assign('actual_implementation',input.actualImplementation);assign('validation_method',input.validation);assign('priority',input.priority);assign('risk',input.risk);assign('tags',input.tags)
  return payload
}

export class SupabaseDataRepository implements DataRepository {
  private ensureClient(){if(!supabase)throw new Error('Supabase não configurado. Use VITE_DATA_PROVIDER=mock.');return supabase}

  async getSnapshot():Promise<AppSnapshot>{
    const client=this.ensureClient()
    const [ideasResult,squadsResult,profilesResult,meetingsResult,actionsResult,mbiResult,notificationsResult,forecastsResult,actualsResult,reportsResult]=await Promise.all([
      client.from('ideas').select('*').order('created_at',{ascending:false}),
      client.from('squads').select('*, squad_members(*, departments(name))').eq('active',true),
      client.from('profiles').select('*, departments(name)').eq('active',true),
      client.from('meetings').select('*, meeting_attendees(attendee_name)').order('meeting_date'),
      client.from('meeting_actions').select('*').order('due_date'),client.from('mbi_tracking').select('*'),
      client.from('notifications').select('*').order('created_at',{ascending:false}),client.from('saving_forecasts').select('reference_month, forecast_value'),client.from('saving_actuals').select('reference_month, actual_value'),
      client.from('generated_reports').select('*').order('created_at',{ascending:false}),
    ])
    const firstError=[ideasResult,squadsResult,profilesResult,meetingsResult,actionsResult,mbiResult,notificationsResult,forecastsResult,actualsResult,reportsResult].find((result)=>result.error)?.error
    if(firstError)throw firstError
    const ideas=((ideasResult.data??[]) as unknown as DbIdea[]).map(mapIdea)
    const squads=((squadsResult.data??[]) as unknown as DbSquad[]).map((row)=>{
      const squadIdeas=ideas.filter((idea)=>idea.squadId===row.id),members=row.squad_members??[]
      const saving=squadIdeas.reduce((sum,idea)=>sum+idea.approvedSaving,0)
      return {id:row.id,name:row.name,leader:members.find((member)=>member.member_role==='Líder')?.member_name??'Não definido',members:members.map((member)=>({id:member.id,name:member.member_name,department:member.departments?.name??'Não informado',role:member.member_role,active:member.active,joinedAt:member.joined_at})),departments:[...new Set(members.map((member)=>member.departments?.name).filter((name):name is string=>Boolean(name)))],target:Number(row.annual_target),saving,ideasCount:squadIdeas.length,approvedCount:squadIdeas.filter((idea)=>idea.status==='LI4 Approved').length,implementedCount:squadIdeas.filter((idea)=>idea.status==='LI5 Implemented').length,meetingsCount:0,openActions:0,performance:Number(row.annual_target)?Math.round(saving/Number(row.annual_target)*100):0}
    })
    const profiles=((profilesResult.data??[]) as unknown as DbProfile[]).map((row)=>({id:row.id,name:row.name,email:row.email,role:row.role,department:row.departments?.name??'Não informado',active:row.active}))
    const meetings=((meetingsResult.data??[]) as unknown as DbMeeting[]).map((row)=>({id:row.id,title:row.title,squadId:row.squad_id,type:row.meeting_type,date:row.meeting_date,time:row.start_time.slice(0,5),participants:(row.meeting_attendees??[]).map((item)=>item.attendee_name),agenda:Array.isArray(row.agenda)?row.agenda:[],notes:row.notes??'',minutes:row.minutes??'',status:row.status}))
    const actions=((actionsResult.data??[]) as unknown as DbAction[]).map((row)=>({id:row.id,description:row.description,origin:row.origin,meetingId:row.meeting_id,ideaId:row.idea_id,squadId:row.squad_id,owner:row.owner_name,priority:row.priority,status:row.status,dueDate:row.due_date,completedAt:row.completed_at?.slice(0,10)}))
    const forecasts=(forecastsResult.data??[]) as unknown as DbSaving[], actuals=(actualsResult.data??[]) as unknown as DbSaving[]
    let cumulativeTarget=0,cumulativeForecast=0,cumulativeActual=0
    const monthlySavings=monthNames.map((month,index)=>{const prefix=`2026-${String(index+1).padStart(2,'0')}`;const forecast=forecasts.filter((row)=>row.reference_month.startsWith(prefix)).reduce((sum,row)=>sum+Number(row.forecast_value??0),0);const actual=actuals.filter((row)=>row.reference_month.startsWith(prefix)).reduce((sum,row)=>sum+Number(row.actual_value??0),0);const target=1250000;cumulativeTarget+=target;cumulativeForecast+=forecast;cumulativeActual+=actual;return{month,monthNumber:index+1,target,expected:forecast,forecast,actual,cumulativeTarget,cumulativeForecast,cumulativeActual}})
    return {profiles:profiles.length?profiles:mockSnapshot.profiles,squads:squads.length?squads:mockSnapshot.squads,ideas,monthlySavings,meetings,actions,mbi:((mbiResult.data??[]) as unknown as DbMbi[]).map((row)=>({id:row.id,ideaId:row.idea_id,status:row.status,owner:row.owner_name,plannedDate:row.planned_date,registeredAt:row.registered_at?.slice(0,10),pending:row.pending_reason??'',note:row.note??'',slaDays:row.sla_days})),notifications:((notificationsResult.data??[]) as unknown as DbNotification[]).map((row)=>({id:row.id,title:row.title,message:row.message,type:['info','success','warning','critical'].includes(row.notification_type)?row.notification_type as AppSnapshot['notifications'][number]['type']:'info',date:row.created_at.slice(0,10),read:Boolean(row.read_at)})),generatedReports:((reportsResult.data??[]) as unknown as DbGeneratedReport[]).map(mapGeneratedReport)}
  }

  async createIdea(draft:IdeaDraft){const{data,error}=await this.ensureClient().from('ideas').insert(ideaPayload(draft)).select().single();if(error)throw error;return mapIdea(data as unknown as DbIdea)}
  async updateIdea(id:string,changes:Partial<Idea>){const{data,error}=await this.ensureClient().from('ideas').update(ideaPayload(changes)).eq('id',id).select().single();if(error)throw error;return mapIdea(data as unknown as DbIdea)}

  async createGeneratedReport(input:{name:string;filters:ReportFilterRequest;generatedBy:string;generatedByName:string}){const{data,error}=await this.ensureClient().from('generated_reports').insert({report_type:input.filters.type,name:input.name,filters:input.filters,status:'generating',generated_by:input.generatedBy,generated_by_name:input.generatedByName,mime_type:'application/pdf'}).select().single();if(error)throw error;return mapGeneratedReport(data as unknown as DbGeneratedReport)}
  async completeGeneratedReport(id:string,fileName:string,file:Blob){const client=this.ensureClient();const{data:row,error:readError}=await client.from('generated_reports').select('*').eq('id',id).single();if(readError)throw readError;const current=row as unknown as DbGeneratedReport;const safeName=fileName.replace(/[^a-zA-Z0-9._-]/g,'-');const path=`${current.generated_by}/${id}/${safeName}`;const{error:uploadError}=await client.storage.from('generated-reports').upload(path,file,{contentType:'application/pdf',upsert:false});if(uploadError)throw uploadError;const{data,error}=await client.from('generated_reports').update({status:'completed',file_name:fileName,storage_path:path,size_bytes:file.size,completed_at:new Date().toISOString(),error_message:null}).eq('id',id).select().single();if(error){await client.storage.from('generated-reports').remove([path]);throw error}return mapGeneratedReport(data as unknown as DbGeneratedReport)}
  async failGeneratedReport(id:string,message:string){const{data,error}=await this.ensureClient().from('generated_reports').update({status:'failed',error_message:message}).eq('id',id).select().single();if(error)throw error;return mapGeneratedReport(data as unknown as DbGeneratedReport)}
  async downloadGeneratedReport(report:GeneratedReport){if(!report.filePath)throw new Error('Arquivo do relatório não está disponível.');const{data,error}=await this.ensureClient().storage.from('generated-reports').download(report.filePath);if(error)throw error;return data}
}
