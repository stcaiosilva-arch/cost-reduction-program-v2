import { test,expect } from '@playwright/test'

test('tres navegadores: roles independentes, criacao compartilhada e aprovacao em tempo real',async({browser,baseURL})=>{
  const a=await browser.newContext({baseURL}),b=await browser.newContext({baseURL}),c=await browser.newContext({baseURL})
  const admin=await a.newPage(),member=await b.newPage(),viewer=await c.newPage()
  let ideaId:string|undefined
  const title=`Piloto LAN E2E ${Date.now()}`
  try{
    await Promise.all([admin.goto('/ideas'),member.goto('/ideas'),viewer.goto('/ideas')])
    await expect(admin.getByRole('heading',{name:'Monitoramento de ideias'})).toBeVisible({timeout:90_000})
    for(const role of ['Key Person · ADMIN','Participante · SQUAD_MEMBER','Gerência · MANAGER']){
      await admin.getByRole('button',{name:role,exact:true}).click()
      await expect(admin.getByRole('button',{name:role,exact:true})).toHaveAttribute('aria-pressed','true')
    }
    await admin.getByRole('button',{name:'Key Person · ADMIN',exact:true}).click()
    await member.getByRole('button',{name:'Participante · SQUAD_MEMBER',exact:true}).click()
    await viewer.getByRole('button',{name:'Gerência · MANAGER',exact:true}).click()
    await expect(viewer.getByRole('button',{name:'Nova ideia',exact:true})).toHaveCount(0)
    await member.getByRole('button',{name:'Nova ideia',exact:true}).first().click()
    await expect(member.getByRole('heading',{name:'Conte a sua ideia'})).toBeVisible()
    await member.getByLabel(/Titulo da ideia|Título da ideia/).fill(title)
    await member.getByLabel(/Descricao|Descrição/).fill('Ideia para verificar sincronizacao entre computadores da rede.')
    await member.getByRole('button',{name:/Continuar/}).click()
    await member.getByLabel(/Responsavel|Responsável/).fill('Marcos Membro')
    await member.getByRole('button',{name:/Continuar/}).click()
    await member.getByRole('button',{name:/Continuar/}).click()
    await member.getByRole('button',{name:/Criar ideia/}).click()
    await expect(member.getByRole('heading',{level:1,name:title})).toBeVisible()
    ideaId=new URL(member.url()).pathname.split('/').pop()
    await expect(admin.getByText(title,{exact:true}).first()).toBeVisible({timeout:30_000})
    await expect(viewer.getByText(title,{exact:true}).first()).toBeVisible({timeout:30_000})
    const approve=await admin.request.post('/api/local-db/rpc',{headers:{'X-Sandbox-Role':'ADMIN'},data:{method:'updateIdea',args:[ideaId,{status:'Aprovadas (LI4)'}]}})
    expect(approve.ok()).toBeTruthy()
    await expect(member.getByText('Aprovadas (LI4)',{exact:true}).first()).toBeVisible({timeout:30_000})
    const denied=await viewer.request.post('/api/local-db/rpc',{headers:{'X-Sandbox-Role':'MANAGER'},data:{method:'updateIdea',args:[ideaId,{title:'Nao autorizado'}]}})
    expect(denied.status()).toBe(403)
    await member.reload()
    await expect(member.getByRole('button',{name:'Participante · SQUAD_MEMBER',exact:true})).toHaveAttribute('aria-pressed','true')
    await expect(admin.getByRole('button',{name:'Key Person · ADMIN',exact:true})).toHaveAttribute('aria-pressed','true')
    await viewer.goto('/users')
    await expect(viewer.getByRole('alert')).toContainText('nao tem permissao')
  }finally{
    if(ideaId)await admin.request.delete('/api/local-db',{headers:{'X-Sandbox-Role':'ADMIN'},data:{collection:'ideas',id:ideaId}})
    await Promise.all([a.close(),b.close(),c.close()])
  }
})
