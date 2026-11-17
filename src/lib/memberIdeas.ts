import type { AppSnapshot, Idea, Profile } from '../types/domain'

const normalized = (value: string) => value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ')

/** A name only identifies an owner when exactly one active member in that squad has it. */
export function resolveOwnerProfileId(data: Pick<AppSnapshot, 'squads'>, squadId: string, owner: string): string | undefined {
  const matches = data.squads.find((squad) => squad.id === squadId)?.members.filter((member) => member.active && normalized(member.name) === normalized(owner)) ?? []
  return matches.length === 1 ? matches[0].profileId : undefined
}

export function isMemberIdea(data: Pick<AppSnapshot, 'squads'>, idea: Idea, profile: Profile): boolean {
  if (idea.squadId !== profile.squadId) return false
  const ownerId = idea.ownerProfileId ?? idea.historical?.ownerProfileId ?? resolveOwnerProfileId(data, idea.squadId, idea.owner)
  return ownerId === profile.id
}
