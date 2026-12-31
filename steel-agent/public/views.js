// HTML helpers receive state explicitly. Escape data before inserting it into a template.
const esc = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const icon = (name) => `<i data-lucide="${name}"></i>`
const num = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format
const money = (n) => (n >= 1e9 ? num(n / 1e9) + ' tỷ ₫' : num(n / 1e6) + ' tr ₫')
const vn = (d) => d.split('-').reverse().join('/')
const examples = [
  ['chart-no-axes-combined', 'Doanh thu tháng này so với tháng trước'],
  ['package-search', 'Mã thép nào đang dưới mức tồn tối thiểu?'],
  ['calculator', 'Báo giá 5 tấn thép tấm T10'],
  ['file-spreadsheet', 'Xuất Excel các đơn hàng quá hạn'],
  ['chart-column', 'Top 5 khách hàng theo doanh thu tháng này'],
  ['boxes', 'Tồn kho thép hộp tại Bình Dương'],
  ['calendar-days', 'Doanh thu theo tháng trong 6 tháng gần nhất'],
  ['truck', 'Các đơn hàng chờ giao tại Đồng Nai'],
  ['trending-up', 'Dự báo nhu cầu 7 ngày tới'],
  ['tags', 'Bảng giá thép hình'],
]
const pins = [
  ['boxes', 'Tồn kho theo mã', 'Tồn kho theo mã'],
  ['trending-up', 'Dự báo nhu cầu', 'Dự báo nhu cầu 7 ngày tới'],
  ['tags', 'Bảng giá thép', 'Bảng giá thép'],
]
const prompts = (list) =>
  list
    .map(
      ([i, q]) =>
        `<button class="prompt" data-q="${esc(q)}">${icon(i)}<span>${esc(q)}</span>${icon('arrow-up-right')}</button>`,
    )
    .join('')

function kpis(stats) {
  const total = stats.warehouses.reduce((s, r) => s + r.kg, 0)
  const low = stats.warehouses.reduce((s, r) => s + r.low, 0)
  return (
    '<div class="kpis">' +
    [
      [
        'chart-column',
        'Doanh thu tháng',
        money(stats.sales.amount),
        num(stats.sales.orders) + ' đơn đã giao',
        'Doanh thu tháng này so với tháng trước',
      ],
      [
        'boxes',
        'Tồn khả dụng',
        num(total / 1000) + ' tấn',
        low + ' vị trí dưới ngưỡng',
        'Tồn kho tất cả các mã',
      ],
      [
        'truck',
        'Đơn chờ giao',
        stats.schedule.pending + ' đơn',
        stats.schedule.late + ' đơn quá hạn',
        'Tất cả đơn chờ giao',
      ],
    ]
      .map(
        ([i, title, value, detail, q]) =>
          `<button data-q="${q}"><span class="tile">${icon(i)}</span><span>${title}<strong>${value}</strong><small>${detail}</small></span></button>`,
      )
      .join('') +
    '</div>'
  )
}
function welcome(stats) {
  return `<div class="hero"><div class="eyebrow">${icon('sparkles')} STEELPILOT AI</div>
    <h1>Trợ lý sắt thép</h1><p>Bạn muốn tìm hiểu gì về tình hình<br> kinh doanh sắt thép hôm nay?</p></div>
    ${kpis(stats)}<div class="section-head"><h2>Gợi ý câu hỏi</h2><button class="link" data-examples>Xem tất cả ${icon('chevron-right')}</button></div>
    <div class="suggestions">${prompts(examples.slice(0, 4))}</div>`
}
function bars(rows, key, format = money) {
  const max = Math.max(1, ...rows.map((r) => r[key]))
  return (
    '<div class="bars">' +
    rows
      .map(
        (r) =>
          `<div><span>${esc(r.label)}</span><div><b style="width:${(100 * r[key]) / max}%"></b></div><strong>${format(r[key])}</strong></div>`,
      )
      .join('') +
    '</div>'
  )
}
function overview(stats) {
  return `<h1>Tổng quan kinh doanh</h1><p class="muted">Dữ liệu mô phỏng đến ngày ${vn(stats.asOf)}</p>
    ${kpis(stats)}<section><h2>Doanh thu 6 tháng</h2>${bars(stats.trend, 'revenue')}
    <button class="link" data-q="${examples[6][1]}">Phân tích doanh thu ${icon('arrow-right')}</button></section>
    <section><h2>Tồn khả dụng theo kho</h2>${bars(
      stats.warehouses.map((r) => ({ ...r, label: r.warehouse })),
      'kg',
      (n) => num(n / 1000) + ' tấn',
    )}
    <button class="link" data-q="${examples[1][1]}">Xem đề xuất nhập hàng ${icon('arrow-right')}</button></section>`
}

const reportQuestions = [
  'Tồn kho tất cả các mã',
  'Doanh thu tháng này',
  'Tất cả đơn quá hạn',
  'Dự báo nhu cầu 7 ngày tới',
]
function reportLink(report) {
  const detail = report.scope.join(' · ') || vn(report.asOf)
  return `<button class="report" data-file="${esc(report.id)}">
    ${icon('file-spreadsheet')}<span>${esc(report.title)}<small>${esc(detail)}</small></span>
    ${icon('download')}</button>`
}

function reportList(reports) {
  const links = reports.map(reportLink).join('') || '<p class="muted">Chưa có báo cáo nào.</p>'
  const choices = reportQuestions.map((q) => ['file-spreadsheet', 'Xuất Excel ' + q])
  return `<h1>Báo cáo Excel</h1><p class="muted">Tạo báo cáo mới từ dữ liệu SQLite hoặc tải lại kết quả trong phiên này.</p>
    <div class="suggestions">${prompts(choices)}</div>
    <section><h2>Đã tạo trong phiên</h2>${links}</section>`
}

function cell(key, value, asOf) {
  const numeric = typeof value === 'number'
  const warn = (key === 'shortage' && value > 0) || (key === 'due' && value < asOf)
  const classes = [numeric && 'number', warn && 'warn'].filter(Boolean).join(' ')
  return `<td class="${classes}">${numeric ? num(value) : esc(value)}</td>`
}

function grid({ columns, rows, name, chart }, asOf) {
  const keys = Object.keys(columns)
  const headings = Object.values(columns)
    .map((title) => `<th>${esc(title)}</th>`)
    .join('')
  const body = rows
    .map((row) => {
      const cells = keys.map((key) => cell(key, row[key], asOf)).join('')
      return `<tr>${cells}</tr>`
    })
    .join('')
  const graph = chart && rows.length > 1 && rows.length <= 12 ? bars(rows, chart) : ''
  return `<h3>${esc(name)} <small>· ${rows.length} dòng</small></h3>
    ${graph}<div class="table"><table>
    <thead><tr>${headings}</tr></thead><tbody>${body}</tbody></table></div>`
}

function traceStep(step) {
  return `<h3>${esc(step.label)} · ${step.count} dòng · ${num(step.ms)} ms</h3>
    <pre>${esc(step.sql)}\n${esc(JSON.stringify(step.params))}</pre>`
}
function response(r, asOf) {
  if (r.error) return `<section>${esc(r.error)}</section>`
  return `<section>
    <div class="result-title"><span class="tile">${icon('sparkles')}</span><h2>${esc(r.title)}</h2></div>
    ${r.scope.length ? '<p class="filter">' + esc(r.scope.join(' · ')) + '</p>' : ''}
    <p class="answer">${esc(r.answer)}</p>
    ${r.tables.map((table) => grid(table, asOf)).join('')}
    ${r.note ? '<p class="muted">' + esc(r.note) + '</p>' : ''}
    <div class="actions"><button class="excel" data-file="${r.id}">${icon('file-spreadsheet')}${r.requestFile ? 'Tải lại Excel' : 'Xuất Excel'}</button>
    <span>${esc(r.mode)} · ${num(r.ms)} ms</span></div>
    <details><summary>${r.trace.length} bước truy vấn · Xem SQL</summary>
    ${r.trace.map(traceStep).join('')}</details></section>
    <div class="next">${r.next.map((q) => `<button data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>`
}

function message({ question, result }, asOf) {
  const answer = result ? response(result, asOf) : '<p class="loading">Đang truy vấn dữ liệu…</p>'
  return `<article><div class="user">${esc(question)}</div>${answer}</article>`
}

function history(chats, current) {
  if (!chats.length) return ''
  const items = chats.map((chat, i) => {
    const selected = chat === current ? 'current' : ''
    return `<button data-chat="${i}" class="${selected}">
      ${icon('message-square')}<span>${esc(chat[0].question)}</span></button>`
  })
  return '<div class="section">Gần đây</div>' + items.join('')
}

function pinned() {
  return pins.map(([i, title, q]) => `<button data-q="${esc(q)}">${icon(i)}${esc(title)}</button>`).join('')
}

function helpText(stats) {
  return `<p>Hỏi bằng tiếng Việt, có dấu hoặc không dấu. Ví dụ, hỏi “Báo giá 5 tấn T10”, sau đó “Còn ở Đồng Nai?”. Gõ “Xuất Excel” để tải bảng kết quả.</p>
  <p>Kho mô phỏng gồm Bình Dương, Đồng Nai và TP.HCM. Hỏi “Bảng giá” để tra mã. Doanh thu tính theo đơn đã giao, có thể lọc theo dd/mm/yyyy.</p>
  <p>${stats.model ? 'Mô hình được cấu hình để chọn công cụ. Nếu không gọi được, hệ thống chuyển sang quy tắc cục bộ.' : 'Chế độ cục bộ dùng quy tắc nhận diện câu hỏi. Chưa kết nối mô hình ngôn ngữ.'} Dữ liệu là giả lập. Lịch sử và danh sách báo cáo trên trang chỉ giữ đến khi tải lại.</p>`
}

function mode(stats) {
  if (stats.ollama) return icon('cpu') + 'Ollama · ROG'
  return icon('cpu') + (stats.model ? 'LLM + công cụ' : 'Xử lý cục bộ')
}

export { welcome, overview, reportList, history, message, pinned, helpText, mode, vn }
export const sampleQuestions = () => prompts(examples)
