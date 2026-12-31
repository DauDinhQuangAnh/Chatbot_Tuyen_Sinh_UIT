import ExcelJS from 'exceljs'
import { dateVN } from './dates.js'

const navy = '172B3A',
  teal = '087A66'
function band(row, color = navy, size = 11) {
  row.height = size + 18
  row.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + color } }
    cell.font = { name: 'Calibri', bold: true, size, color: { argb: 'FFFFFFFF' } }
    cell.alignment = { vertical: 'middle', indent: 1, wrapText: true }
  })
}

function addCover(book, result) {
  const cover = book.addWorksheet('Tổng hợp')
  cover.getColumn(1).width = 24
  cover.getColumn(2).width = 83
  band(cover.addRow(['SteelPilot', result.title]), navy, 16)
  const fields = [
    ['Nguồn', 'SQLite  •  DỮ LIỆU MÔ PHỎNG  •  Không phải số liệu hoặc báo giá của Vina Đồng Thắng'],
    ['Ngày dữ liệu', dateVN(result.asOf)],
    ['Câu hỏi', result.reportQuestion ?? result.question],
    ['Phạm vi', result.scope.join(' · ') || 'Tất cả'],
    ['Kết quả', result.answer],
    ['Ghi chú', result.note || 'Ngày quá hạn được tính tại ngày dữ liệu.'],
    ['Công cụ', result.trace.map((t) => t.label).join(' → ')],
  ]
  for (const [key, value] of fields) {
    const row = cover.addRow([key, value])
    row.height = Math.max(34, 20 * (1 + Math.ceil(value.length / 65)))
    row.alignment = { wrapText: true, vertical: 'middle', indent: 1 }
    row.getCell(1).font = { bold: true, color: { argb: 'FF' + teal } }
  }
}

function addTable(book, { name, columns, rows }, asOf) {
  const sheet = book.addWorksheet(name, {
    views: [{ state: 'frozen', ySplit: 2 }],
    pageSetup: { orientation: 'landscape', fitToPage: true },
  })
  const keys = Object.keys(columns)
  sheet.columns = keys.map((k) => ({
    key: k,
    width: Math.min(42, Math.max(15, columns[k].length + 6, ...rows.map((r) => String(r[k]).length + 5))),
  }))
  sheet.mergeCells(1, 1, 1, keys.length)
  sheet.getCell('A1').value = 'SteelPilot  /  ' + name + '  •  Mô phỏng  •  ' + dateVN(asOf)
  band(sheet.getRow(1), navy, 13)
  band(sheet.addRow(Object.values(columns)), teal)
  sheet.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: keys.length } }
  rows.forEach((data, i) => {
    const row = sheet.addRow(keys.map((k) => data[k]))
    row.height = 23
    row.eachCell((cell) => {
      cell.alignment = { vertical: 'middle', indent: 1 }
      if (typeof cell.value === 'number') cell.numFmt = Number.isInteger(cell.value) ? '#,##0' : '#,##0.0'
      if (i % 2 === 0) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF4F2' } }
    })
  })
}

export async function workbook(result) {
  const book = new ExcelJS.Workbook()
  book.creator = 'SteelPilot'
  addCover(book, result)
  for (const table of result.tables) addTable(book, table, result.asOf)
  return book.xlsx.writeBuffer()
}
