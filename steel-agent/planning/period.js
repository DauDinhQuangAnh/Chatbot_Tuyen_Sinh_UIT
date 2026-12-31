import { shift, validDate, monthStart } from '../dates.js'
import { Clarify } from './plan.js'
export function period(q, now) {
  const month = monthStart(now)
  const dates = [...q.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g)].map(
    ([, d, m, y]) => y + '-' + m.padStart(2, '0') + '-' + d.padStart(2, '0'),
  )
  if (dates.length) return { from: dates[0], to: dates.at(-1) }
  if (/hom qua/.test(q)) return { from: shift(now, -1), to: shift(now, -1) }
  if (/hom nay/.test(q)) return { from: now, to: now }
  const days = q.match(/(\d+) ngay/)
  if (days) {
    if (+days[1] < 1 || +days[1] > 396) throw new Clarify('Dữ liệu mẫu gồm 396 ngày gần nhất.')
    return { from: shift(now, 1 - Number(days[1])), to: now }
  }
  const months = q.match(/(\d+) thang (gan|qua|vua)/)
  if (months) {
    if (+months[1] < 1 || +months[1] > 13) throw new Clarify('Hãy chọn tối đa 13 tháng gần nhất.')
    return { from: shift(month, 0, 1 - Number(months[1])), to: now }
  }
  const explicit = q.match(/thang\s*(\d{1,2})(?:(?:\/| nam | )(\d{4}))?/)
  if (explicit) {
    const from = (explicit[2] || now.slice(0, 4)) + '-' + explicit[1].padStart(2, '0') + '-01'
    if (!validDate(from)) throw new Clarify('Vui lòng chọn tháng từ 1 đến 12.')
    return { from, to: shift(from, -1, 1) }
  }
  if (/thang nay/.test(q)) return { from: month, to: now }
  if (/thang (truoc|roi|vua qua)/.test(q)) return { from: shift(month, 0, -1), to: shift(month, -1) }
  if (/quy [1-4]|nam 20\d\d|tuan nay|tuan truoc/.test(q))
    throw new Clarify('Vui lòng ghi rõ khoảng thời gian từ dd/mm/yyyy đến dd/mm/yyyy.')
  if (/nam nay/.test(q)) return { from: now.slice(0, 4) + '-01-01', to: now }
}
