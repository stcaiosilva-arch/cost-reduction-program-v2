// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { IDEA_STATUSES, INITIAL_IDEA_STATUS, normalizeIdeaStatus } from './ideaStatus'

describe('idea status funnel', () => {
  it('preserva etapas LI1 a LI5 e rejeição LI6', () => {
    expect(IDEA_STATUSES).toEqual([
      'Brainstorm (LI1)',
      'Registrada (LI2)',
      'Com Saving Estimado (LI3)',
      'Aprovadas (LI4)',
      'Implementadas (LI5)',
      'Rejeitadas (LI6)',
    ])
  })

  it.each([
    ['Draft', 'Brainstorm (LI1)'],
    ['Submitted', 'Registrada (LI2)'],
    ['Under Analysis', 'Com Saving Estimado (LI3)'],
    ['Validation', 'Com Saving Estimado (LI3)'],
    ['LI4 Approved', 'Aprovadas (LI4)'],
    ['LI5 Implemented', 'Implementadas (LI5)'],
    ['LI6 Rejected', 'Rejeitadas (LI6)'],
    ['li6', 'Rejeitadas (LI6)'],
    ['LI2', 'Registrada (LI2)'],
  ])('converte o status legado %s para %s', (legacy, expected) => {
    expect(normalizeIdeaStatus(legacy)).toBe(expected)
  })

  it('usa LI1 para valores ausentes ou desconhecidos', () => {
    expect(normalizeIdeaStatus(undefined)).toBe(INITIAL_IDEA_STATUS)
    expect(normalizeIdeaStatus('Outro')).toBe(INITIAL_IDEA_STATUS)
  })
})
