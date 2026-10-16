import { LocalStudioRepository } from '../repositories/studio.local'
// Package Studio is deliberately local until the separately scheduled backend integration.
export const studioService = new LocalStudioRepository()
