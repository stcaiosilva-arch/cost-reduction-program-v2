import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { readFile, unlink, open, mkdir } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'

const root=fileURLToPath(new URL('../',import.meta.url))
const username=process.argv[2]?.trim().toLowerCase()
if(!username||!/^[a-z0-9][a-z0-9._-]{2,59}$/.test(username))throw new Error('Uso: npm run auth:provision -- nome.usuario')
if(!process.stdin.isTTY)throw new Error('Execute em um terminal interativo para informar a senha sem exibi-la.')
const lock=join(root,'src/mocks/local-db.json.server.lock')
await mkdir(join(root,'src/mocks'),{recursive:true})
try{
  const pid=Number(await readFile(lock,'utf8'))
  if(pid){try{process.kill(pid,0);throw new Error('Pare o servidor local antes de provisionar credenciais.')}catch(error){if(error.code!=='ESRCH')throw error}}
  await unlink(lock)
}catch(error){if(error.code!=='ENOENT')throw error}
const handle=await open(lock,'wx');await handle.writeFile(String(process.pid));await handle.close()
let server,rl
try{
  // No listener or external services; reuse the existing database transaction and hash.
  server=await createServer({root,configFile:false,server:{middlewareMode:true},appType:'custom'})
  const {LocalDatabase}=await server.ssrLoadModule('/src/server/localDb.ts')
  const {hashPassword}=await server.ssrLoadModule('/src/server/localAuth.ts')
  const db=new LocalDatabase(join(root,'src/mocks/local-db.json'),join(root,'src/mocks/seedData.json'))
  let hidden=false
  const output=new Writable({write(chunk,_encoding,done){if(!hidden)process.stdout.write(chunk);done()}})
  rl=createInterface({input:process.stdin,output,terminal:true})
  const name=await rl.question('Nome completo (para novo administrador): ')
  process.stdout.write('Senha (7 a 256 caracteres, entrada oculta): ');hidden=true
  const password=await rl.question('');process.stdout.write('\nConfirme a senha: ')
  const confirmation=await rl.question('');hidden=false;process.stdout.write('\n')
  if(password!==confirmation)throw new Error('As senhas não coincidem.')
  const hash=await hashPassword(password)
  await db.run(true,d=>{
    const existing=d.snapshot.profiles.find(p=>p.username?.toLowerCase()===username)
    const hasAdmin=d.snapshot.profiles.some(p=>p.active&&p.role==='ADMIN'&&d.auth?.credentials[p.id])
    if(hasAdmin&&!existing)throw new Error('Cadastre o perfil na tela Usuários antes de provisionar sua senha.')
    if(existing&&!existing.active)throw new Error('Ative o usuário antes de provisionar a senha.')
    if(!hasAdmin&&existing&&existing.role!=='ADMIN')throw new Error('O primeiro usuário provisionado deve ser ADMIN.')
    if(!existing&&name.trim().length<3)throw new Error('Informe o nome completo do administrador.')
    const profile=existing??{id:randomUUID(),username,name:name.trim(),email:'',department:'Production Control',role:'ADMIN',programFunction:'Key Person',active:true}
    if(!existing)d.snapshot.profiles.push(profile)
    const auth=d.auth??={credentials:{},sessions:{}}
    auth.credentials[profile.id]=hash
    for(const [id,session] of Object.entries(auth.sessions))if(session.profileId===profile.id)delete auth.sessions[id]
  })
  console.log('Credencial provisionada. Nenhuma senha foi gravada em texto puro. Inicie o servidor local.')
}finally{
  rl?.close();await server?.close();await unlink(lock)
}
