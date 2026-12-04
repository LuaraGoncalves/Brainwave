const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const compactCurrency = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
})
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

export function formatCurrency(value: number) {
  return currency.format(value)
}

export function formatCompactCurrency(value: number) {
  return compactCurrency.format(value)
}

export function formatNumber(value: number) {
  return number.format(value)
}

/** Formats a table cell: numbers in money-like columns become BRL, other numbers get pt-BR separators. */
export function formatCell(value: unknown, column: string) {
  if (typeof value !== 'number') return value ?? '—'
  if (/revenue|value|price|receita|ticket|total/i.test(column)) return formatCurrency(value)
  return formatNumber(value)
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** Turns "2026-03" into "mar/26"; returns other labels unchanged. */
export function formatPeriodLabel(label: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(label)
  if (!match) return label
  const month = MONTHS[Number(match[2]) - 1]
  return month ? `${month}/${match[1]?.slice(2)}` : label
}
