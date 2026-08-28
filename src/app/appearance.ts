export type UiScale = 'compact' | 'default' | 'large' | 'extra-large'

export const UI_SCALE_STORAGE_KEY = 'crp-ui-scale'

const VALID_UI_SCALES: UiScale[] = ['compact', 'default', 'large', 'extra-large']

function isUiScale(value: string | null): value is UiScale {
  return value !== null && VALID_UI_SCALES.includes(value as UiScale)
}

export function getStoredUiScale(): UiScale {
  try {
    const storedScale = localStorage.getItem(UI_SCALE_STORAGE_KEY)
    return isUiScale(storedScale) ? storedScale : 'default'
  } catch {
    return 'default'
  }
}

export function applyUiScale(scale: UiScale) {
  document.documentElement.dataset.uiScale = scale
}

export function initializeUiScale() {
  applyUiScale(getStoredUiScale())
}
