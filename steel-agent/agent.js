import { localPlan, normalize } from './planning/local.js'
import { modelPlan, fallbackReason } from './planning/model.js'
import { validate, Clarify } from './planning/plan.js'
import { execute } from './tools.js'

export { Clarify }

const exportOnly =
  /^(?:(?:hay|cho toi|xuat|tai|file|bao gia|bao cao|ket qua|nay|tren|ra|excel|xlsx|giup toi)\s*)+$/

async function choosePlan(source, question, text, previous, config) {
  let mode = 'Cục bộ'
  if (config?.url && config.model) {
    try {
      const plan = await modelPlan(source, question, previous, config)
      mode = config.provider === 'ollama' ? 'Ollama · ' + config.model : 'LLM · Tool calling'
      return { plan, mode }
    } catch (error) {
      mode = 'Cục bộ · dự phòng (' + fallbackReason(error) + ')'
    }
  }
  const plan = validate(source, localPlan(source, text, previous))
  return { plan, mode }
}

export async function ask(source, question, previous, config) {
  const text = normalize(question)
  const previousPlan = previous?.plan ?? previous
  const requestFile = /excel|xlsx|bao cao|(?<!de |san )\bxuat\b|tai file/.test(text)
  if (requestFile && exportOnly.test(text)) {
    if (!previous) throw new Clarify('Bạn muốn xuất báo cáo nào? Ví dụ “Xuất Excel tồn kho”.')
    // The server retains a full result. Direct callers may only retain the validated plan.
    if (previous.tables)
      return {
        ...previous,
        reportQuestion: previous.reportQuestion ?? previous.question,
        mode: 'Kết quả đã lưu',
        requestFile,
      }
    return { ...(await execute(source, validate(source, previousPlan))), mode: 'Cục bộ', requestFile }
  }
  if (/loi nhuan|cong no|chi phi|xoa |cap nhat|chinh sua/.test(text))
    throw new Clarify(
      'Demo chỉ đọc dữ liệu kho, giá, đơn chờ giao và doanh thu. Yêu cầu này chưa được hỗ trợ.',
    )
  const { plan, mode } = await choosePlan(source, question, text, previousPlan, config)
  if (plan.task === 'forecast' && /\b(?!7 )\d+ ngay|thang toi/.test(text))
    throw new Clarify('Dự báo hiện hỗ trợ 7 ngày tới.')
  return { ...(await execute(source, plan)), mode, requestFile }
}
