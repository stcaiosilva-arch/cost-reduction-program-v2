import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('crp-demo-session', 'true'))
})

test('configura ideia por volume, salva rascunho, fecha e reabre a competência', async ({ page }) => {
  await page.goto('/mce/forecast')
  await expect(page.getByRole('heading', { name: /MCE · Business Plan/i })).toBeVisible()

  await page.getByRole('button', { name: /Configurar ideia/i }).click()
  const ideaSelect = page.getByLabel('Ideia / MBI')
  await ideaSelect.selectOption({ index: 1 })
  await page.getByRole('button', { name: 'Por volume' }).click()
  await page.getByRole('button', { name: /Continuar/i }).click()

  await page.getByLabel('Annual Saving MCE (R$)').fill('12000')
  await page.getByLabel('Volume anual BP (carros)').fill('1200')
  await page.getByRole('dialog').getByLabel('EPI Date').fill('2026-02-06')
  await page.getByRole('button', { name: /Continuar/i }).click()

  for (const month of ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']) {
    await page.getByLabel(`Volume ${month}`).fill('100')
  }
  await page.getByRole('button', { name: /Continuar/i }).click()
  await expect(page.getByText(/Prévia das 13 competências/i)).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('mce-preview.png') })
  await expect(page.getByText('Carry over').first()).toBeVisible()
  await page.getByRole('button', { name: /Continuar/i }).click()
  await page.getByRole('button', { name: /Salvar configuração/i }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.getByRole('link', { name: /Fechar mês/i }).click()
  await page.getByLabel('Competência do fechamento').fill('2026-02')
  await page.getByRole('button', { name: /Iniciar \/ retomar fechamento/i }).click()
  await page.getByRole('button', { name: /Continuar/i }).click()
  const plannedButtons = page.getByRole('button', { name: /Usar planejado/i })
  for (let index = 0; index < await plannedButtons.count(); index += 1) await plannedButtons.nth(index).click()
  await page.getByRole('button', { name: /Continuar/i }).click()
  const ideaPlannedButtons = page.getByRole('button', { name: /Usar planejado/i })
  for (let index = 0; index < await ideaPlannedButtons.count(); index += 1) await ideaPlannedButtons.nth(index).click()
  await page.getByRole('button', { name: /Continuar/i }).click()
  const skip = page.getByRole('button', { name: /Pular esta etapa/i })
  if (await skip.isVisible()) await skip.click(); else await page.getByRole('button', { name: /Continuar/i }).click()
  await page.getByRole('button', { name: /Salvar rascunho no sistema/i }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.getByRole('button', { name: /Iniciar \/ retomar fechamento/i }).click()
  await page.getByRole('button', { name: /Continuar/i }).click()
  await page.getByRole('button', { name: /Continuar/i }).click()
  await page.getByRole('button', { name: /Continuar/i }).click()
  if (await page.getByRole('button', { name: /Pular esta etapa/i }).isVisible()) await page.getByRole('button', { name: /Pular esta etapa/i }).click()
  else await page.getByRole('button', { name: /Continuar/i }).click()
  await page.getByRole('button', { name: /Fechar competência/i }).click()
  await expect(page.getByText(/Fechado por/i)).toBeVisible()

  await page.getByRole('button', { name: /Reabrir com justificativa/i }).click()
  await page.getByText('Motivo da reabertura').locator('..').getByRole('textbox').fill('Correção de volume após conferência')
  await page.getByRole('button', { name: /Reabrir competência/i }).click()
  await expect(page.getByRole('button', { name: /Iniciar \/ retomar fechamento/i })).toBeVisible()
})

test('MCE permanece utilizável em viewport móvel', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/mce/forecast')
  await page.getByRole('button', { name: /Configurar ideia/i }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByRole('button', { name: /Fechar assistente/i })).toBeVisible()
  await expect(page.getByRole('button', { name: /Abrir em tela cheia/i })).toBeHidden()
  await page.screenshot({ path: test.info().outputPath('mce-mobile.png') })
})
