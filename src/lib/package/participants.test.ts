// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { packageParticipants, participantSnapshot, searchPackageParticipants } from './participants'

describe('user supplied participant directory',()=>{
  it('preserves all 40 people, 35 textual HMCs and five pending HMCs',()=>{
    expect(packageParticipants).toHaveLength(40)
    expect(packageParticipants.filter(p=>p.hmc)).toHaveLength(35)
    expect(packageParticipants.filter(p=>p.hmc===null).map(p=>p.name)).toEqual(['Arthur Locatelli','Henrique Zandoná Berto','Aline da Silva Oliveira Sturion','Thais Rosana Lopes','Giovanna Ribeiro Rizzato'])
    expect(new Set(packageParticipants.map(p=>p.id)).size).toBe(40)
    expect(packageParticipants.filter(p=>p.isScrumMaster)).toHaveLength(7)
  })
  it('prioritizes exact HMC without converting the identifier to a number',()=>{
    const found=searchPackageParticipants('37107734')
    expect(found[0]).toMatchObject({name:'Lucas Dias do Val',hmc:'37107734',squadCode:'06',department:'Spec'})
    expect(searchPackageParticipants('037107734')).toEqual([])
  })
  it('suggests from the first character and limits results to eight',()=>{
    expect(searchPackageParticipants('l').length).toBeGreaterThan(0)
    expect(searchPackageParticipants('a').length).toBeLessThanOrEqual(8)
    expect(searchPackageParticipants('')).toEqual([])
  })
  it('ignores accents/case/spaces and resolves the provided name variation',()=>{
    expect(searchPackageParticipants('  HENRIQUE ZANDONA  ')[0]).toMatchObject({name:'Henrique Zandoná Berto',hmc:null,squadCode:'06'})
    expect(searchPackageParticipants('Felipe Maia Vizentin')[0]).toMatchObject({name:'Felipe Vizentin Maia',hmc:'37105073'})
  })
  it('offers small name typos as suggestions but never guesses a mistyped HMC',()=>{
    expect(searchPackageParticipants('Henrque')[0].name).toBe('Henrique Zandoná Berto')
    expect(searchPackageParticipants('Giovana Rizzato')[0].name).toBe('Giovanna Ribeiro Rizzato')
    expect(searchPackageParticipants('37107735')).toEqual([])
    expect(searchPackageParticipants('zzzzzzzzzz')).toEqual([])
  })
  it('retains multiple Lucas results and returns independent snapshots',()=>{
    const matches=searchPackageParticipants('Lucas')
    expect(matches).toHaveLength(3)
    const snapshot=participantSnapshot(matches[0]);snapshot.name='Changed';snapshot.aliases.push('changed')
    expect(searchPackageParticipants('Lucas')[0].name).not.toBe('Changed')
    expect(packageParticipants.flatMap(p=>p.aliases)).not.toContain('changed')
  })
})
