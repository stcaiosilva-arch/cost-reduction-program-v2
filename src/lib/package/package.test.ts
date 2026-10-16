// @vitest-environment node
/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import jpeg from 'jpeg-js'
import { unzipSync, strFromU8 } from 'fflate'
import { demoDraft, draftToData, emptyDraft, packageNumber } from './draft'
import { calculate } from './calculate'
import { generateWorkbook } from './generate'
import { packageManifest, sha256Bytes } from './manifest'
import { packageSchema } from './schema'

const template=new Uint8Array(readFileSync('public/templates/package-v1.xlsm'))
const image=jpeg.encode({width:2,height:2,data:new Uint8Array(16).fill(255)},80).data
const fixture=()=>{const draft=demoDraft();draft.actual.photo=draft.proposal.photo=`data:image/jpeg;base64,${Buffer.from(image).toString('base64')}`;draft.costsConfirmed=true;draft.reviewConfirmed=true;return draftToData(draft)}
const cache=(xml:string,cell:string)=>Number(xml.match(new RegExp(`<c\\b[^>]*r="${cell}"[^>]*>([\\s\\S]*?)</c>`))?.[1].match(/<v>([^<]*)<\/v>/)?.[1])
describe('Package Studio authoritative template and calculations',()=>{
  it('starts with fixed costs and handles Brazilian numeric input',()=>{expect(emptyDraft().exchangeRate).toBe('5.81');expect(packageNumber('1.600,50')).toBe(1600.5);expect(packageNumber('')).toBeNaN()})
  it('reference is 3600 to 4800 pieces per container without rounding shipments',()=>{const result=calculate(fixture());expect(result.actual.partsPerContainer).toBe(3600);expect(result.proposal.partsPerContainer).toBe(4800);expect(result.annualSaving).toBeCloseTo(4003.948588888889,8);expect(result.fewerContainers).toBeCloseTo(1/9,12)})
  it('preserves zero and negative savings and rejects impossible capacity',()=>{const data=fixture();data.proposal.partsPerBox=45;expect(calculate(data).annualSaving).toBe(0);data.proposal.partsPerBox=30;expect(calculate(data).annualSaving).toBeLessThan(0);data.actual.case.length=13000;expect(()=>calculate(data)).toThrow(/Capacidade/);data.actual.case.length=0;expect(()=>calculate(data)).toThrow()})
  it('unknown, unconfirmed and zero demand never become a valid export',()=>{expect(packageSchema.safeParse({...fixture(),annualDemand:0}).success).toBe(false);expect(packageSchema.safeParse({...fixture(),costsConfirmed:false}).success).toBe(false);expect(()=>calculate({...fixture(),exchangeRate:0})).toThrow()})
  it.each(['KR','MX','CH','IN'] as const)('exports fixed premises and matching cached results for %s',async(origin)=>{
    const data={...fixture(),origin},output=await generateWorkbook(template,data)
    const xml=strFromU8(unzipSync(output.bytes)['xl/worksheets/sheet1.xml'])
    expect(cache(xml,'D33')).toBe(12000);expect(cache(xml,'E33')).toBe(2300);expect(cache(xml,'F33')).toBe(2550)
    expect(cache(xml,'H30')).toBe(5.81)
    for(const row of [27,28,29,30])expect(cache(xml,`F${row}`)).toBeCloseTo(802.33,8)
    expect(cache(xml,'G27')).toBeCloseTo(6202.33,8);expect(cache(xml,'G28')).toBeCloseTo(2302.33,8)
    expect(cache(xml,'G29')).toBeCloseTo(6502.33,8);expect(cache(xml,'G30')).toBeCloseTo(6802.33,8)
    expect(cache(xml,'Q28')).toBeCloseTo(calculate(data).annualSaving,8)
  })
  it('exports historical premises without replacing them with current program defaults',async()=>{
    const historical={...fixture(),exchangeRate:5.8,inlandBRL:4653.5}
    const output=await generateWorkbook(template,historical),xml=strFromU8(unzipSync(output.bytes)['xl/worksheets/sheet1.xml'])
    expect(cache(xml,'H30')).toBe(5.8)
    expect(cache(xml,'Q28')).toBeCloseTo(3997.0555555555557,8)
  })
  it('exports a pending HMC as empty text without fictitious identifiers',async()=>{
    const output=await generateWorkbook(template,{...fixture(),name:'Henrique Zandoná Berto',hmc:''})
    const xml=strFromU8(unzipSync(output.bytes)['xl/worksheets/sheet1.xml'])
    expect(xml).toMatch(/r="D36"[^>]*t="inlineStr"><is><t xml:space="preserve"><\/t>/)
    expect(xml).toContain('Henrique Zandoná Berto')
  })
  it('uses the OneDrive original, preserving every unapproved part, VBA and shared formulas',async()=>{
    expect(await sha256Bytes(template)).toBe(packageManifest.sha256)
    const original=unzipSync(template),data={...fixture(),hmc:'00001234',name:'Ana & <Teste>',partName:'=HYPERLINK("https://invalid", "text")'}
    const generated=await generateWorkbook(template,data,'7'),parts=unzipSync(generated.bytes),xml=strFromU8(parts['xl/worksheets/sheet1.xml']),drawing=strFromU8(parts['xl/drawings/drawing1.xml'])
    expect(await sha256Bytes(parts['xl/vbaProject.bin'])).toBe(packageManifest.vbaSha256)
    for(const[name,bytes]of Object.entries(original))if(!packageManifest.allowedParts.includes(name as typeof packageManifest.allowedParts[number]))expect(parts[name],name).toEqual(bytes)
    expect(xml).toContain('00001234');expect(xml).toContain('Ana &amp; &lt;Teste&gt;');expect(xml).toMatch(/r="D6"[^>]*t="inlineStr"/)
    expect(xml).toContain('t="shared" ref="F27:F30" si="0"');expect(xml).toContain('4661.5373/$H$30');expect(xml).toContain('D16*D17');expect(cache(xml,'Q28')).toBeCloseTo(4003.948588888889,8)
    expect(drawing).not.toContain('add 3');expect(drawing).toContain('Bolinha_Modelo')
    for(const macro of ['ExportarTemplateParaPPT','RestaurarFormulas_TemplatePacking','LimparCampos_TemplatePacking','MostrarInstrucoesPreenchimento','AlternarModelo'])expect(drawing).toContain(macro)
    expect(generated.filename).toBe('Package_DEMO-001_SU2B_7.xlsm')
  })
  it('supports all model markers, a changed inland and real image decoding',async()=>{
    for(const model of ['BR2','SU2B','BC4'] as const){const output=await generateWorkbook(template,{...fixture(),model,inlandBRL:1000});const parts=unzipSync(output.bytes),sheet=strFromU8(parts['xl/worksheets/sheet1.xml']);expect(sheet).toContain('1000/$H$30');expect(cache(sheet,'Q28')).toBeCloseTo(calculate({...fixture(),inlandBRL:1000}).annualSaving,8)}
    await expect(generateWorkbook(template,{...fixture(),actual:{...fixture().actual,photo:'data:image/jpeg;base64,/9j/2Q=='}})).rejects.toThrow()
    const corrupt=template.slice();corrupt[0]=0;await expect(generateWorkbook(corrupt,fixture())).rejects.toThrow(/hash/)
  })
})
