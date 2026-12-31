import * as ui from './views.js'

const $ = (selector) => document.querySelector(selector)
const text = $('textarea')
const content = $('#content')
const dialog = $('dialog')
const views = { chat: 'Trợ lý dữ liệu', overview: 'Tổng quan', reports: 'Báo cáo Excel' }
const chats = []
const results = new Map()
const reports = []
let stats
let view = 'chat'
let active = null
let busy = false
let timer

function notify(message) {
  clearTimeout(timer)
  $('#toast').textContent = message
  $('#toast').hidden = false
  timer = setTimeout(() => ($('#toast').hidden = true), 4500)
}

function resetInput() {
  text.value = ''
  text.style.height = ''
}

function render() {
  $('#page').textContent = views[view]
  $('footer').hidden = view !== 'chat'
  document
    .querySelectorAll('[data-view]')
    .forEach((el) => el.classList.toggle('selected', el.dataset.view === view))
  $('#recent').innerHTML = ui.history(chats, view === 'chat' ? active : null)
  if (!stats) content.textContent = 'Đang kết nối SQLite…'
  else if (view === 'reports') content.innerHTML = ui.reportList(reports)
  else if (view === 'overview') content.innerHTML = ui.overview(stats)
  else if (!active) content.innerHTML = ui.welcome(stats)
  else content.innerHTML = active.map((item) => ui.message(item, stats.asOf)).join('')
  updateIconsAndScroll()
}

function updateIconsAndScroll() {
  window.lucide.createIcons()
  const latest = content.querySelector('article:last-child')
  $('#scroll').scrollTop = latest ? latest.offsetTop - 12 : 0
}

async function download(result) {
  try {
    const res = await fetch('/api/excel/' + result.id)
    if (!res.ok) throw Error((await res.json()).error)
    const link = document.createElement('a')
    link.href = URL.createObjectURL(await res.blob())
    link.download = 'SteelPilot-' + result.plan.task + '-' + result.asOf + '.xlsx'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    if (!reports.includes(result)) reports.unshift(result)
    notify('Đã tạo ' + link.download)
  } catch (e) {
    notify('Lỗi xuất Excel. ' + e.message)
  }
}

async function query(question, previous) {
  const res = await fetch('/api/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, previous }),
  })
  const result = await res.json()
  if (result.id) results.set(result.id, result)
  return result
}

async function send(value, fresh = false) {
  const question = value.trim()
  if (!question || busy || !stats) return
  busy = true
  $('#send').disabled = true
  resetInput()
  const item = { question }
  const previous = fresh ? undefined : active?.findLast((turn) => turn.result?.id)?.result.id

  if (fresh || !active) {
    view = 'chat'
    active = [item]
    chats.unshift(active)
    render()
  } else {
    // Keep earlier tables, scroll positions and SQL details intact.
    active.push(item)
    content.insertAdjacentHTML('beforeend', ui.message(item, stats.asOf))
    updateIconsAndScroll()
  }
  try {
    item.result = await query(question, previous)
    if (item.result.requestFile) await download(item.result)
  } catch {
    item.result = { error: 'Mất kết nối. Hãy kiểm tra máy chủ SteelPilot.' }
  } finally {
    busy = false
    $('#send').disabled = false
    content.lastElementChild.outerHTML = ui.message(item, stats.asOf)
    updateIconsAndScroll()
    text.focus()
  }
}

function show(help) {
  $('dialog h2').textContent = help ? 'Hướng dẫn sử dụng' : 'Câu hỏi mẫu'
  $('#info').innerHTML = help ? ui.helpText(stats) : ui.sampleQuestions()
  window.lucide.createIcons()
  dialog.showModal()
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button')
  if (event.target === $('#shade')) document.body.classList.remove('open')
  if (event.target === dialog) dialog.close()
  if (!button) return
  const action = button.dataset
  if (button.id === 'menu')
    return document.body.classList.toggle(window.innerWidth <= 850 ? 'open' : 'compact')
  if (button.closest('aside')) document.body.classList.remove('open')
  if (button.closest('.dialog-header')) return dialog.close()
  if (!stats || busy) return
  if (button.id === 'help' || button.id === 'examples' || 'examples' in action)
    return show(button.id === 'help')
  if (action.q) {
    dialog.close()
    return send(action.q, view !== 'chat' || Boolean(button.closest('aside')))
  }
  if (action.file) return download(results.get(action.file))
  if (action.view) view = action.view
  else if ('new' in action || 'chat' in action) {
    view = 'chat'
    active = chats[action.chat] || null
    resetInput()
  } else return
  render()
  if (view === 'chat') text.focus()
})
$('form').onsubmit = (e) => {
  e.preventDefault()
  send(text.value)
}
text.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    send(text.value)
  }
}
text.oninput = () => {
  text.style.height = 'auto'
  text.style.height = Math.min(100, text.scrollHeight) + 'px'
}

async function load() {
  $('#pins').innerHTML = ui.pinned()
  render()
  try {
    const res = await fetch('/api/overview')
    if (!res.ok) throw Error()
    stats = await res.json()
  } catch {
    content.textContent = 'Không thể kết nối cơ sở dữ liệu. Vui lòng kiểm tra máy chủ rồi tải lại trang.'
    return
  }
  $('#connection').innerHTML = '<i></i>SQLite · Đã kết nối'
  $('#mode').innerHTML = ui.mode(stats)
  $('#disclaimer').textContent =
    'Dữ liệu mô phỏng · ' + ui.vn(stats.asOf) + ' · Không phải số liệu thực của Vina Đồng Thắng'
  render()
}

load()
