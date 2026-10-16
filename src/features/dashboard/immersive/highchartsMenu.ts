type NativeMenu = HTMLDivElement & { hideMenu: () => void }

/** Reparents Highcharts' own menu, keeping its actions and keyboard handlers intact. */
export function highchartsMenuOverlay(container: HTMLElement) {
  let menu: NativeMenu | null = null
  let layer: HTMLDivElement | null = null
  let parent: Node | null = null
  let sibling: ChildNode | null = null
  let originalStyle: string | null = null
  let destroyed = false
  const restore = () => {
    if (menu && parent) {
      parent.insertBefore(menu, sibling?.parentNode === parent ? sibling : null)
      if (originalStyle === null) menu.removeAttribute('style')
      else menu.setAttribute('style', originalStyle)
      menu.style.display = 'none'
    }
    layer?.remove()
    menu = null; layer = null; parent = null; sibling = null
  }
  const hide = () => { if (menu) menu.hideMenu(); restore() }
  const position = () => {
    if (!menu || !layer) return
    const root = layer.parentElement!
    const bounds = root.getBoundingClientRect()
    const anchor = container.querySelector('.highcharts-contextbutton')?.getBoundingClientRect()
    if (!anchor || anchor.bottom < 0 || anchor.top > window.innerHeight) { hide(); return }
    const sx = bounds.width / root.offsetWidth || 1
    const sy = bounds.height / root.offsetHeight || 1
    const left = Math.max(0, -bounds.left) / sx + 8
    const top = Math.max(0, -bounds.top) / sy + 8
    const right = (Math.min(window.innerWidth, bounds.right) - bounds.left) / sx - 8
    const bottom = (Math.min(window.innerHeight, bounds.bottom) - bounds.top) / sy - 8
    Object.assign(menu.style, { position: 'absolute', right: 'auto', bottom: 'auto', padding: '8px', margin: '0', overflow: 'auto', maxWidth: `${right - left}px`, maxHeight: `${bottom - top}px`, pointerEvents: 'auto' })
    const width = menu.offsetWidth, height = menu.offsetHeight
    const below = (anchor.bottom - bounds.top) / sy + 2
    const above = (anchor.top - bounds.top) / sy - height - 2
    menu.style.left = `${Math.max(left, Math.min((anchor.right - bounds.left) / sx - width, right - width))}px`
    menu.style.top = `${Math.max(top, Math.min(below + height <= bottom ? below : above, bottom - height))}px`
  }
  // Finish native accessibility handlers while the menu still belongs to chart.renderTo.
  // Otherwise Highcharts can mark the entire application aria-hidden when walking its parents.
  const show = () => queueMicrotask(() => {
    if (destroyed) return
    const root = container.closest<HTMLElement>('.immersive-dashboard')
    const native = container.querySelector<NativeMenu>('.highcharts-contextmenu')
    if (!root || !native || menu || native.style.display === 'none') return
    menu = native; parent = menu.parentNode; sibling = menu.nextSibling
    originalStyle = menu.getAttribute('style')
    layer = document.createElement('div')
    layer.className = 'immersive-highcharts-menu-layer'
    root.append(layer)
    layer.append(menu)
    position()
  })
  window.addEventListener('resize', position)
  document.addEventListener('scroll', position, true)
  document.addEventListener('fullscreenchange', position)
  const observer = new ResizeObserver(position)
  observer.observe(container)
  return {
    show, hide, restore,
    destroy() {
      destroyed = true
      hide(); observer.disconnect()
      window.removeEventListener('resize', position)
      document.removeEventListener('scroll', position, true)
      document.removeEventListener('fullscreenchange', position)
    },
  }
}

export type HighchartsMenuOverlay = ReturnType<typeof highchartsMenuOverlay>
