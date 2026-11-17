import { dataService } from './index'
import type { Idea, IdeaDraft } from '../types/domain'
export { dataService }
export const getIdeas = async () => (await dataService.getSnapshot()).ideas
export const createIdea = (draft:IdeaDraft) => dataService.createIdea(draft)
export const updateIdeaStatus = (id:string,status:Idea['status']) => dataService.updateIdea(id,{status})
export const getSquads = async () => (await dataService.getSnapshot()).squads
export const getSavings = async () => (await dataService.getSnapshot()).monthlySavings
