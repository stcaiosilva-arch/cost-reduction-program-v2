import { z } from 'zod'
import type { Profile } from '../../types/domain'

export const userInputSchema=z.object({
  id:z.string().optional(), name:z.string().trim().min(3).max(150),
  username:z.string().trim().toLowerCase().min(3).max(60).regex(/^[a-z0-9][a-z0-9._-]*$/, 'Use letras sem acento, números, ponto, hífen ou sublinhado.'),
  email:z.union([z.literal(''),z.string().trim().email()]), department:z.string().trim().max(150),
  role:z.enum(['ADMIN','SQUAD_MEMBER','MANAGER']),
  programFunction:z.enum(['Key Person','Scrum Master','Squad Member','Gerência']), squadId:z.string().optional(), active:z.boolean(),
}).strict()
export type UserInput=z.infer<typeof userInputSchema>
export interface UserAudit { id:string; actorId:string; userId:string; at:string; action:'created'|'updated'; before:Profile|null; after:Profile }

export function validateUser(input:unknown, profiles:Profile[], squadIds:string[], actor:Profile):UserInput {
  if(!actor.active||actor.role!=='ADMIN')throw new Error('Somente ADMIN pode gerenciar usuários.')
  const value=userInputSchema.parse(input)
  const previous=value.id?profiles.find(p=>p.id===value.id):undefined
  if(value.id&&!previous)throw new Error('Usuário não encontrado.')
  if(profiles.some(p=>p.id!==value.id&&p.username?.toLowerCase()===value.username))throw new Error('Usuário já cadastrado.')
  if(value.email&&profiles.some(p=>p.id!==value.id&&p.email.toLowerCase()===value.email.toLowerCase()))throw new Error('E-mail já cadastrado.')
  if(value.role==='SQUAD_MEMBER'){
    if(!value.squadId||!squadIds.includes(value.squadId))throw new Error('Selecione um Squad válido para o participante.')
    if(!['Scrum Master','Squad Member'].includes(value.programFunction))throw new Error('Selecione a função do participante.')
  }else{
    value.squadId=undefined
    value.programFunction=value.role==='ADMIN'?'Key Person':'Gerência'
  }
  if(previous?.id===actor.id&&(!value.active||value.role!=='ADMIN'))throw new Error('Você não pode remover seu próprio acesso administrativo.')
  if(previous?.role==='ADMIN'&&previous.active&&(!value.active||value.role!=='ADMIN')&&!profiles.some(p=>p.id!==value.id&&p.role==='ADMIN'&&p.active))throw new Error('Mantenha ao menos um ADMIN ativo.')
  return value
}
