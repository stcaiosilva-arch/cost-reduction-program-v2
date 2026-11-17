// @vitest-environment node
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LocalDatabase } from './localDb'

describe('cadastro gerencial solicitado',()=>{
  it('preserva Douglas, senha, histórico e dados existentes e registra somente uma vez',async()=>{
    const dir=await mkdtemp(join(tmpdir(),'crp-manager-'))
    try{
      const db=new LocalDatabase(join(dir,'local-db.json'),join(process.cwd(),'src/mocks/seedData.json'))
      await db.run(true,d=>{d.snapshot.profiles.push({id:'douglas-existente',username:'37100117',name:'Douglas Demaret Black Neto',email:'',role:'SQUAD_MEMBER',department:'Motores',active:true,squadId:'squad-6'});d.auth={credentials:{'douglas-existente':'hash-preservado'},sessions:{}}})
      const before=await db.run(false,d=>({ideas:d.snapshot.ideas,profiles:d.snapshot.profiles.length}))
      await db.registerManagerRoster()
      const stored=await db.run(false,d=>d)
      expect(stored.snapshot.ideas).toEqual(before.ideas)
      expect(stored.snapshot.profiles).toHaveLength(before.profiles+3)
      const douglas=stored.snapshot.profiles.find(p=>p.username==='37100117')!
      expect(douglas).toMatchObject({id:'douglas-existente',role:'MANAGER',managementArea:'Logística'})
      expect(douglas.squadId).toBeUndefined();expect(stored.auth?.credentials[douglas.id]).toBe('hash-preservado')
      expect(stored.snapshot.profiles.find(p=>p.username==='37100130')).toMatchObject({name:'Carlos Alberto Cavigioli',role:'MANAGER',managementArea:'Materiais'})
      expect(stored.participants.find(p=>p.hmc==='37100117')?.active).toBe(false)
      const bytes=await readFile(join(dir,'local-db.json'),'utf8')
      await db.registerManagerRoster()
      expect(await readFile(join(dir,'local-db.json'),'utf8')).toBe(bytes)
      expect((await readdir(dir)).filter(f=>f.includes('before-manager-registration'))).toHaveLength(1)
    }finally{await rm(dir,{recursive:true,force:true})}
  })
})
