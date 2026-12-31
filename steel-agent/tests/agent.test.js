import test from 'node:test'
import assert from 'node:assert/strict'
import { ask, Clarify } from '../agent.js'
import { fixture } from './fixture.js'

import { previousPeriod } from '../dates.js'
import { validate } from '../planning/plan.js'

const s = fixture()
const chat = (q, prev) => ask(s, q, prev)

test('Kho chỉ đọc, trừ đúng hàng đã giữ và ngưỡng nhập', async () => {
  assert.equal(s.db.readonly, true)
  assert.throws(() => s.db.exec('CREATE TABLE scratch(i INTEGER)'), /readonly/)
  const { tables } = await chat('Ton kho thep tam')
  assert.equal(tables[0].rows.length, 9)
  for (const row of tables[0].rows) {
    const { kg } = s.db
      .prepare(
        'SELECT coalesce(sum(kg),0) kg FROM orders WHERE delivered IS NULL AND sku=? AND warehouse=?',
      )
      .get(row.sku, row.warehouse)
    assert.equal(row.available, row.on_hand - kg)
    assert.equal(row.shortage, Math.max(0, row.minimum - row.available))
  }
  const low = await chat('Mã thép nào đang dưới mức tồn tối thiểu?')
  assert.ok(low.tables[0].rows.length > 0 && low.tables[0].rows.every((r) => r.shortage > 0))
})

test('Thiếu mã thì hỏi lại, sau đó tính giá và điều chuyển đủ hàng', async () => {
  const first = await chat('Báo giá 5 tấn thép tấm')
  assert.match(first.answer, /mã hàng/)
  const second = await chat('T10', first)
  assert.equal(second.tables[0].rows[0].amount, 81000000)
  assert.equal(second.trace.length, 2)
  const local = await chat('Còn ở Đồng Nai?', second)
  const transfer = local.tables[2].rows[0]
  assert.equal(transfer.transfer, 800)
  assert.ok(transfer.available - transfer.transfer >= transfer.minimum)
  for (const t of local.trace) assert.equal(s.db.prepare(t.sql).all(...t.params).length, t.count)
  const x = await chat('Xuất báo cáo Excel', local)
  assert.equal(x.requestFile, true)
  assert.deepEqual(x.tables, local.tables)
  assert.equal((await chat('Báo giá 1,5 tấn T10')).plan.kg, 1500)
  assert.equal((await chat('Báo giá 5.000 kg T10')).plan.kg, 5000)
})

test('Doanh thu, kỳ trước, phân tích tiếp và xếp hạng', async () => {
  const r = await chat('Doanh thu tháng này so với tháng trước')
  assert.equal(r.tables[1].rows[0].period, '01/11/2026 – 30/11/2026')
  const { v } = s.db.prepare("SELECT sum(price*kg) v FROM orders WHERE delivered LIKE '2026-12-%'").get()
  assert.equal(r.tables[1].rows[1].revenue, v)
  const top = await chat('Top 5 khách hàng', r)
  assert.equal(top.tables[0].rows.length, 5)
  const byWarehouse = await chat('Phân tích theo kho', top)
  assert.equal(
    byWarehouse.tables[0].rows.reduce((s, r) => s + r.revenue, 0),
    v,
  )
  assert.equal((await chat('Doanh thu 6 tháng gần nhất')).tables[0].rows.length, 6)
  assert.equal((await chat('Doanh thu tháng 11/2026')).plan.to, '2026-11-30')
  assert.equal((await chat('Doanh thu từ 01/09/2026 đến 08/10/2026')).plan.to, '2026-10-08')
})

test('Tách đơn trễ khỏi đơn chưa giao', async () => {
  const orders = await chat('Đơn hàng chờ giao')
  const late = await chat('Chỉ đơn quá hạn', orders)
  assert.deepEqual(
    late.tables[0].rows,
    orders.tables[0].rows.filter((r) => r.due < s.asOf),
  )
})

test('Câu mơ hồ và tham số không hợp lệ', async () => {
  for (const q of [
    'chào bạn',
    'Tồn kho XYZ99',
    'Doanh thu tháng 17',
    'Tồn kho tháng trước',
    'Báo giá 0 kg T10',
    'Dự báo 30 ngày',
    'Top 100 khách hàng',
    'Xóa đơn hàng',
  ]) {
    await assert.rejects(chat(q), Clarify, q)
  }
})

test('Python dự báo theo mã và kho', async () => {
  const r = await chat('Dự báo nhu cầu 7 ngày tới cho thép tấm ở Bình Dương')
  assert.equal(r.tables[0].rows.length, 3)
  assert.ok(r.tables[0].rows.every((x) => x.demand >= 0 && x.mae >= 0))
  assert.equal(r.trace.length, 2)
})

test('Dùng lại câu SQL, tách tham số giữa các lượt', async () => {
  const first = await chat('Tồn kho T10')
  const next = await chat('Tồn kho H40')
  assert.equal(first.trace[0].sql, next.trace[0].sql)
  assert.deepEqual(first.trace[0].params, ['T10'])
  assert.ok(next.tables[0].rows.every((row) => row.sku === 'H40'))
  const sql = first.trace[0].sql
  assert.equal(s.statement(sql), s.statement(sql))
})

test('Xuất lại kết quả dự báo không gọi Python hoặc SQL lần hai', async () => {
  const result = await chat('Dự báo nhu cầu 7 ngày tới')
  const total = result.tables[0].rows.reduce((sum, row) => sum + row.demand, 0)
  assert.equal(total, 64226)
  const exported = await ask({}, 'Xuất Excel', result)
  assert.equal(exported.tables, result.tables)
  assert.equal(exported.requestFile, true)
})

test('Năm nhuận và kỳ so sánh qua năm', () => {
  assert.deepEqual(previousPeriod('2024-03-01', '2024-03-31'), { from: '2024-02-01', to: '2024-02-29' })
  assert.deepEqual(previousPeriod('2026-01-01', '2026-01-07'), { from: '2025-12-25', to: '2025-12-31' })
})

test('Kiểm tra cấu trúc và các trường theo tác vụ', () => {
  for (const plan of [
    { task: 'stock', sku: 'T10', category: 'Inox' },
    { task: 'sales', group: 'outside' },
    { task: 'orders', top: 10 },
    { task: 'sales', from: '2026-02-29' },
    { task: 'prices', unknown: 1 },
    { task: 'stock', kg: 1000 },
  ])
    assert.throws(() => validate(s, plan), Clarify)
})

test('Trọng lượng 304 kg, mã inox 304 và quy cách không bị nhầm', async () => {
  const quote = await chat('Báo giá 304 kg thép hộp 40 × 40')
  assert.equal(quote.plan.kg, 304)
  assert.equal(quote.plan.sku, 'H40')
  assert.equal((await chat('Tồn kho Inox 304')).plan.sku, '304')
  assert.equal((await chat('Báo giá thép tấm 10mm 4 tấn')).plan.sku, 'T10')
})

test('Kiểm tra giới hạn trước khi gọi mô hình', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', () => {
    throw Error('unexpected request')
  })
  await assert.rejects(ask(s, 'Xóa đơn hàng', null, { url: 'http://localhost', model: 'mock' }), Clarify)
  assert.equal(mock.mock.callCount(), 0)
})
