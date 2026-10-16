const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

export const monthLabel = (month: string) =>
  /^\d{4}-(0[1-9]|1[0-2])-01$/.test(month)
    ? `${months[Number(month.slice(5, 7)) - 1]}/${month.slice(0, 4)}`
    : '—'
