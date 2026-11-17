import { LocalStudioRepository } from '../repositories/studio.local'
import { lanStudioRepository } from '../repositories/studio.lan'
import { isLanShared } from '../lib/dataMode'
// Package Studio is deliberately local until the separately scheduled backend integration.
export const studioService = isLanShared ? lanStudioRepository : new LocalStudioRepository()
