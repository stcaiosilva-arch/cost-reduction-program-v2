export const packagePremises = {
  version: 'logistics-2026-10-v1',
  container: { length: 12000, width: 2300, height: 2550 },
  exchangeRate: 5.81,
  inlandUSD: 802.33,
  oceanUSD: { KR: 5400, MX: 1500, CH: 5700, IN: 6000 },
} as const

export function fixedPremiseDraft() {
  const p = packagePremises
  return { containerLength: String(p.container.length), containerWidth: String(p.container.width), containerHeight: String(p.container.height), exchangeRate: String(p.exchangeRate), inlandBRL: String(p.inlandUSD * p.exchangeRate), oceanKR: String(p.oceanUSD.KR), oceanMX: String(p.oceanUSD.MX), oceanCH: String(p.oceanUSD.CH), oceanIN: String(p.oceanUSD.IN), costsConfirmed: true }
}
