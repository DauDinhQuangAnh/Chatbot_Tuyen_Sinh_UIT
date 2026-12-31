import { after } from 'node:test'
import { mkdtempSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from '../database.js'

export function fixture() {
  const folder = mkdtempSync(join(tmpdir(), 'steel-test-'))
  const file = join(folder, 'fixture.db')
  const s = openDatabase(file, '2026-12-31')
  after(() => {
    s.db.close()
    unlinkSync(file)
    rmdirSync(folder)
  })

  return s
}

export async function listen(t, server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  return 'http://127.0.0.1:' + server.address().port
}
