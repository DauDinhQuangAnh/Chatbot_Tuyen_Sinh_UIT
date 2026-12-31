export const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
export function shift(date, days = 0, months = 0) {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCMonth(d.getUTCMonth() + months)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export const validDate = (d) =>
  /^\d{4}-\d\d-\d\d$/.test(d) && Number.isFinite(Date.parse(d)) && shift(d) === d

export const dateVN = (date) => date.split('-').reverse().join('/')
export const monthStart = (date) => date.slice(0, 8) + '01'

export function previousPeriod(from, to) {
  const end = shift(from, -1)
  // Compare a whole month with the whole previous month, even in February.
  const fullMonth = from.endsWith('-01') && to === shift(from, -1, 1)
  const elapsedDays = (Date.parse(to) - Date.parse(from)) / 86_400_000
  return { from: fullMonth ? shift(from, 0, -1) : shift(end, -elapsedDays), to: end }
}
