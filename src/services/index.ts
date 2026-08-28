import { dataRepository } from '../repositories'
import { DataService } from './data.service'

export const dataService = new DataService(dataRepository)

// Named facades keep feature boundaries explicit while sharing the initial repository.
export const dashboardService = dataService
export const ideasService = dataService
export const squadsService = dataService
export const mbiService = dataService
export const mceService = dataService
export const savingsService = dataService
export const meetingsService = dataService
export const actionsService = dataService
export const notificationsService = dataService
export const reportsService = dataService
export const usersService = dataService
