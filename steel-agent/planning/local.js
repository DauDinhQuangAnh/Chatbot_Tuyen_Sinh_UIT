import { Clarify } from './plan.js'
import { period } from './period.js'
import { monthStart } from '../dates.js'

const fold = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd')

export function normalize(question) {
  return fold(question)
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[?!.]+$/, '')
    .replace(/(\d)\s*[x×]\s*(?=\d)/g, '$1x')
}

// More specific intents take precedence over generic product questions.
const intents = [
  ['forecast', /du bao|nhu cau|du doan/],
  ['low', /duoi|sap het|thieu hang|can nhap|nhap them|canh bao|bo sung|ton thap/],
  ['late', /tre han|qua han|giao tre|cham giao|tre giao/],
  ['sales', /doanh thu|doanh so|ban chay|top|ban duoc|xep hang/],
  ['orders', /cho giao|chua giao|don hang|don nao|lich giao|dang giao/],
  ['quote', /bao gia|tinh tien|mua |du giao|du hang|thanh tien|\d\s*(tan|kg|ky)\b/],
  ['prices', /bang gia|don gia|\bgia\b/],
  ['stock', /ton kho|\bton |con bao nhieu|kha dung|kiem kho|hang con|^kho$/],
]
const dimensions = [
  ['customer', /khach|doi tac/],
  ['warehouse', /theo kho|tung kho/],
  ['day', /theo ngay|tung ngay/],
  ['month', /theo thang|\d+ thang gan/],
  ['product', /san pham|mat hang|theo ma|ban chay/],
  ['category', /nhom|loai thep/],
]
const match = (rules, text) => rules.find(([, pattern]) => pattern.test(text))?.[0]
const profiles = { '40x40': 'H40', '50x50': 'H50', '30x60': 'H60', '60x30': 'H60' }
const aliases = [
  ['Thép ống', /\bong (den|ma|thep)/],
  ['Tôn & xà gồ', /xa go|ton ma kem/],
  ['Thép xây dựng', /thep gan|thep cuon/],
]

function skuBySize(text) {
  const plate = /(?:tam|ss400).*?\b(6|10|12)\s*(?:mm|ly)/.exec(text)
  if (plate) return 'T' + plate[1].padStart(2, '0')
  const profile = text.match(/\b(40x40|50x50|30x60|60x30)\b/)
  if (profile) return profiles[profile[1]]
  const pipe = text.match(/(?:\bong|phi|ø)\s*(?:ma kem |den |phi |ø)?(34|60)\b/)
  if (pipe) return 'O' + pipe[1]
}

const quantity = /(-?\d+(?:[.,]\d+)?)\s*(tan|kg|ky)\b/
function weightKg(text) {
  const found = text.match(quantity)
  if (!found) return
  const [, amount, unit] = found
  if (unit === 'tan') return Number((Number(amount.replace(',', '.')) * 1000).toFixed(6))
  return Number(amount.replace(/\.(?=\d{3}$)/, '').replace(',', '.'))
}

function filters({ catalog, warehouses, customers }, text) {
  // A weight like 304 kg must not be treated as the stainless steel SKU 304.
  const tokens = new Set(text.replace(quantity, ' ').split(/\W+/))
  const ids = catalog.filter((p) => tokens.has(fold(p.sku)))
  const places = warehouses.filter(
    (w) => text.includes(fold(w)) || (w === 'TP.HCM' && /hcm|ho chi minh|sai gon/.test(text)),
  )
  if (ids.length > 1 || places.length > 1)
    throw new Clarify('Hãy chọn một mã và một kho, hoặc hỏi tất cả các kho.')
  const sku = ids[0]?.sku || skuBySize(text)
  const warehouse = places[0]
  const customer = customers.find((name) => text.includes(fold(name)))
  const category = catalog.find((p) => text.includes(fold(p.category)))?.category || match(aliases, text)
  if (!warehouse && /\bkho (?:tai |o )?(?:ha noi|da nang|long an|can tho|hai phong)|^kho [a-z]$/.test(text))
    throw new Clarify('Kho hiện có gồm Bình Dương, Đồng Nai và TP.HCM.')
  if (!sku && /\b[a-z]{1,3}\d{2,4}\b/.test(text.replace(/ss400|cb400|cb240/g, '')))
    throw new Clarify('Không tìm thấy mã này. Hãy hỏi “Bảng giá” để xem các mã có sẵn.')

  return { sku, category, warehouse, customer }
}

function detectTask(text, prev, filters, analytics) {
  const explicit = match(intents, text)
  if (explicit) return explicit
  const hasFilter = Object.values(filters).some(Boolean)
  if (prev && (hasFilter || analytics || /tat ca|toan bo|ma nay/.test(text))) return prev.task
  if (analytics) return 'sales'
  if (hasFilter) return 'stock'
  throw new Clarify(
    'Mình có thể tra tồn kho, gợi ý nhập hàng, kiểm tra đơn chờ giao, tính báo giá hoặc phân tích doanh thu. Bạn muốn xem mục nào?',
  )
}

function context(text, task, prev) {
  if (!prev || /tat ca|toan bo|tong quan/.test(text)) return {}
  if (task === prev.task || /ma nay|\bdo\b|tren|chi |^con |^tai |^o |^theo |xuat|bang gia/.test(text))
    return prev
  const productTasks = ['stock', 'low', 'prices', 'quote']
  if (productTasks.includes(task) && productTasks.includes(prev.task)) return prev
  if (task === 'late' && prev.task === 'orders') return prev
  return {}
}

export function localPlan(source, text, previous) {
  const current = filters(source, text)
  const time = period(text, source.asOf)
  const group = match(dimensions, text)
  const compare = /so (sanh|voi)|tang truong/.test(text)
  const task = detectTask(text, previous, current, time || group || compare)
  if (time && !['sales', 'forecast'].includes(task) && !/hom nay/.test(text))
    throw new Clarify(
      'Kho, báo giá và đơn chờ giao chỉ có dữ liệu hiện tại. Bạn có thể lọc doanh thu theo thời gian.',
    )
  const old = context(text, task, previous)
  const product = current.sku || current.category ? current : old
  const plan = { task, warehouse: current.warehouse || old.warehouse, sku: product.sku }
  if (!plan.sku) plan.category = product.category
  if (['sales', 'orders', 'late'].includes(task)) plan.customer = current.customer || old.customer
  if (task === 'quote') plan.kg = weightKg(text) ?? old.kg
  if (task === 'sales') {
    const top = text.match(/top\s*(\d+)/)
    plan.from = time?.from ?? old.from ?? monthStart(source.asOf)
    plan.to = time?.to ?? old.to ?? source.asOf
    plan.group = group || old.group || 'category'
    if (top) plan.top = Number(top[1])
    else if (!group && !compare) plan.top = old.top
    plan.compare = compare
  }
  return plan
}
