import { describe, expect, it } from 'vitest'
import { isMemberIdea, resolveOwnerProfileId } from './memberIdeas'
import type { AppSnapshot, Idea, Profile } from '../types/domain'

const member = { id: 'person-1', name: 'Ana Silva', role: 'SQUAD_MEMBER', squadId: 'squad-1', active: true } as Profile
const data = { squads: [{ id: 'squad-1', members: [{ id: 'm1', name: 'Ana Silva', profileId: member.id, active: true }] }] } as AppSnapshot
const idea = { id: 'idea-1', squadId: 'squad-1', owner: 'Ana Silva' } as Idea

describe('identificação das ideias do membro', () => {
  it('reconhece um vínculo por perfil e nomes únicos do mesmo squad', () => {
    expect(isMemberIdea(data, { ...idea, ownerProfileId: member.id }, member)).toBe(true)
    expect(isMemberIdea(data, idea, member)).toBe(true)
    expect(isMemberIdea(data, { ...idea, squadId: 'squad-2', ownerProfileId: member.id }, member)).toBe(false)
  })

  it('não atribui ideias de homônimos ou um vínculo explícito de outra pessoa', () => {
    const ambiguous = { squads: [{ ...data.squads[0], members: [...data.squads[0].members, { id: 'm2', name: 'Ana Silva', profileId: 'person-2', active: true }] }] } as AppSnapshot
    expect(resolveOwnerProfileId(ambiguous, 'squad-1', idea.owner)).toBeUndefined()
    expect(isMemberIdea(ambiguous, idea, member)).toBe(false)
    expect(isMemberIdea(data, { ...idea, ownerProfileId: 'person-2' }, member)).toBe(false)
  })

  it('usa o vínculo validado do histórico quando houver', () => {
    expect(isMemberIdea(data, { ...idea, owner: 'Nome antigo', historical: { ownerProfileId: member.id } as Idea['historical'] }, member)).toBe(true)
  })
})
