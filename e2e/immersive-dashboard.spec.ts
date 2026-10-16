import { expect, test } from '@playwright/test'

test.use({ navigationTimeout: 30000 })

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('crp-demo-session', 'true'))
})

test('enters immersive mode, filters across pages, edits, saves, restores and exits', async ({ page }) => {
  await page.goto('/dashboard', { waitUntil: 'domcontentloaded' })
  const bodyAppearance = await page.evaluate(() => {
    const style = getComputedStyle(document.body)
    return { font: style.fontFamily, size: style.fontSize, background: style.backgroundColor, color: style.color }
  })
  await page.getByRole('button', { name: 'Modo dashboard' }).click()
  await expect(page).toHaveURL(/dashboard\/immersive/)
  await expect(page.locator('.immersive-widget')).toHaveCount(8, { timeout: 15000 })
  if (await page.evaluate(() => document.fullscreenEnabled)) {
    await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true)
  }
  await expect(page.locator('.topbar')).toHaveCount(0)
  await expect(page.locator('.app-sidebar')).toHaveCount(0)
  await expect(page.locator('.app-footer')).toHaveCount(0)
  await expect(page.locator('[data-widget="target"]')).toContainText('15')
  await expect(page.locator('.react-resizable-handle:visible')).toHaveCount(0)
  const departmentBar = page.locator('[data-widget="departments"] .immersive-chart svg path[fill="#0879be"]').first()
  await expect(departmentBar).toBeVisible()
  const departmentBounds = (await departmentBar.boundingBox())!
  // The SVG axis-pointer can cover the bar on hover; click the chart as a user would.
  await page.mouse.click(departmentBounds.x + departmentBounds.width / 2, departmentBounds.y + departmentBounds.height / 2)
  await expect(page.locator('.immersive-chip')).toHaveCount(1)
  await page.getByRole('button', { name: 'Limpar filtros' }).click()
  await page.getByRole('tab', { name: 'Squads', exact: true }).click()
  const firstSquad = page.locator('[data-widget="squad-table"] tbody button').first()
  const squadName = await firstSquad.textContent()
  await firstSquad.click()
  await expect(page.locator('.immersive-chip')).toContainText([squadName!])
  await page.getByRole('button', { name: 'Atualizar', exact: true }).click()
  await expect(page.locator('.immersive-chip')).toContainText([squadName!])
  await expect(page.locator('[data-widget="squad-table"]')).toBeVisible()
  await page.getByRole('tab', { name: 'Ideias', exact: true }).click()
  await expect(page.locator('.immersive-chip')).toContainText([squadName!])
  await page.getByRole('button', { name: 'Limpar filtros' }).click()
  await expect(page.locator('.immersive-chip')).toHaveCount(0)
  await page.getByLabel('Pesquisar ideias na tabela').fill('no-such-idea-xyz')
  await expect(page.getByText('Nenhuma ideia encontrada.')).toBeVisible()
  await page.getByLabel('Pesquisar ideias na tabela').fill('')
  await page.getByRole('tab', { name: 'Executivo', exact: true }).click()

  await page.getByRole('button', { name: 'Editar layout', exact: true }).click()
  const kpi = page.locator('[data-widget="target"]')
  const originalHeight = (await kpi.boundingBox())!.height
  const handle = page.getByRole('button', { name: 'Mover ou redimensionar Meta anual', exact: true })
  await handle.focus()
  await handle.press('Shift+ArrowUp')
  await expect.poll(async () => (await kpi.boundingBox())!.height).toBeLessThan(originalHeight)
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Layout salvo')
  await expect(kpi).toHaveAttribute('data-grid-h', '2')
  await page.reload()
  await expect(page.locator('.immersive-widget')).toHaveCount(8)
  await expect(kpi).toHaveAttribute('data-grid-h', '2')

  await page.getByRole('button', { name: 'Editar layout', exact: true }).click()
  await page.getByRole('button', { name: 'Restaurar padrão' }).click()
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await expect(kpi).toHaveAttribute('data-grid-h', '2')
  await page.getByRole('button', { name: 'Editar layout', exact: true }).click()
  await page.getByRole('button', { name: 'Restaurar padrão' }).click()
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(kpi).toHaveAttribute('data-grid-h', '3')
  await page.getByRole('button', { name: 'Sair', exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.locator('.topbar')).toBeVisible()
  expect(await page.evaluate(() => {
    const style = getComputedStyle(document.body)
    return { font: style.fontFamily, size: style.fontSize, background: style.backgroundColor, color: style.color }
  })).toEqual(bodyAppearance)
  expect(await page.locator('html').getAttribute('data-mantine-color-scheme')).toBeNull()
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(false)
})

test('supports searchable multi-selects and clears selections through Mantine controls', async ({ page }) => {
  await page.goto('/dashboard/immersive')
  await expect(page.locator('.immersive-widget')).toHaveCount(8)
  const squads = page.getByRole('combobox', { name: 'Filtrar Squads', exact: true })
  await squads.click()
  const names = await page.getByRole('option').allTextContents()
  for (const name of names.slice(0, 2)) {
    await squads.fill(name.trim())
    await page.getByRole('option', { name: name.trim(), exact: true }).click()
    await squads.press('Escape')
  }
  await expect(page.locator('.immersive-chip')).toHaveCount(2)
  await page.getByRole('button', { name: 'Limpar squads', exact: true }).click()
  await expect(page.locator('.immersive-chip')).toHaveCount(0)
  await squads.press('Escape')
  const period = page.getByRole('combobox', { name: 'Período do dashboard imersivo' })
  await period.click()
  await page.getByRole('option', { name: 'Ano completo', exact: true }).click()
  await expect(period).toHaveValue('Ano completo')
})

test('keeps zoom and legend state local while disabling chart interaction in edit mode', async ({ page }) => {
  await page.goto('/dashboard/immersive')
  const chart = page.locator('[data-widget="monthly"] .immersive-chart')
  // Hovering a legend changes bar colors. Count filled marks, independently of that emphasis.
  const bars = chart.locator('svg path[fill]:not([fill="none"]):not([fill="transparent"])')
  await expect(chart.locator('svg')).toBeVisible()
  const initialCount = await bars.count()
  expect(initialCount).toBeGreaterThan(4)
  const box = (await chart.boundingBox())!
  await page.mouse.move(box.x + box.width - 18, box.y + box.height - 12)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.62, box.y + box.height - 12, { steps: 12 })
  await page.mouse.up()
  await expect.poll(() => bars.count()).toBeLessThan(initialCount)
  const zoomedCount = await bars.count()
  await expect(page.locator('.immersive-chip')).toHaveCount(0)
  await chart.getByText('Realizado', { exact: true }).click()
  await expect.poll(() => bars.count()).toBeLessThan(zoomedCount)
  const hiddenCount = await bars.count()
  await page.getByRole('button', { name: 'Editar layout', exact: true }).click()
  await expect(chart).toHaveAttribute('inert')
  await expect(chart).toHaveAttribute('data-interactive', 'false')
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await expect(chart).not.toHaveAttribute('inert')
  await expect(bars).toHaveCount(hiddenCount)
  await chart.getByText('Realizado', { exact: true }).click()
  await page.mouse.move(5, 5)
  await expect(bars).toHaveCount(zoomedCount)
  await expect(page.locator('.immersive-chip')).toHaveCount(0)
})

test('supports pointer dragging and resizing only in edit mode', async ({ page }) => {
  await page.goto('/dashboard/immersive')
  await expect(page.locator('.immersive-widget')).toHaveCount(8)
  await page.getByRole('button', { name: 'Editar layout', exact: true }).click()
  const widget = page.locator('[data-widget="monthly"]')
  const initial = await widget.boundingBox()
  const resize = widget.locator('.react-resizable-handle-se')
  const box = (await resize.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2 - 80, { steps: 12 })
  await page.mouse.up()
  await expect.poll(async () => (await widget.boundingBox())!.width).toBeLessThan(initial!.width)
  const dragHandle = widget.locator('.immersive-drag-handle')
  const dragBox = (await dragHandle.boundingBox())!
  await page.mouse.move(dragBox.x + 30, dragBox.y + 12)
  await page.mouse.down()
  await page.mouse.move(dragBox.x + 150, dragBox.y + 12, { steps: 12 })
  await page.mouse.up()
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.locator('.immersive-drag-handle')).toHaveCount(0)
  await expect(page.locator('.react-resizable-handle:visible')).toHaveCount(0)
})

for (const viewport of [{ width: 1440, height: 960 }, { width: 1024, height: 768 }, { width: 390, height: 844 }]) {
  test(`fills the viewport without page overflow at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport)
    await page.goto('/dashboard/immersive')
    await expect(page.locator('.immersive-widget')).toHaveCount(8)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
    const bottom = page.getByRole('navigation', { name: 'Páginas do dashboard' })
    await expect(bottom).toBeInViewport()
    if (viewport.width >= 1200) {
      expect(await page.locator('.immersive-board').evaluate(el => el.scrollHeight <= el.clientHeight + 2)).toBe(true)
    }
    await page.screenshot({ path: test.info().outputPath(`immersive-${viewport.width}.png`) })
    await page.getByRole('tab', { name: 'Ideias', exact: true }).click()
    await expect(page.getByLabel('Pesquisar ideias na tabela')).toBeAttached()
    await page.getByRole('button', { name: 'Sair', exact: true }).click()
    await expect(page).toHaveURL(/\/dashboard$/)
  })
}
