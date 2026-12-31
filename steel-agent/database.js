import Database from 'better-sqlite3'
import { mkdirSync, existsSync } from 'node:fs'
import { dirname } from 'node:path'

import { today } from './dates.js'
import { seed } from './seed.js'

// Cache compiled statements per connection. Each call still reads the current data.
function prepareQueries(db) {
  const statements = new Map()
  return (sql) => {
    if (!statements.has(sql)) statements.set(sql, db.prepare(sql))
    return statements.get(sql)
  }
}

export function openDatabase(file, date = today()) {
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true })
    const writer = new Database(file)
    try {
      writer.transaction(seed)(writer, date)
    } finally {
      writer.close()
    }
  }
  const db = new Database(file, { readonly: true, fileMustExist: true })
  db.pragma('query_only = ON')
  const asOf = db.prepare('SELECT as_of FROM snapshot').get().as_of
  const catalog = db.prepare('SELECT sku,category,name FROM products').all()
  const warehouses = db.prepare('SELECT DISTINCT warehouse FROM stock ORDER BY warehouse').pluck().all()
  const customers = db.prepare('SELECT DISTINCT customer FROM orders ORDER BY customer').pluck().all()
  return { db, asOf, catalog, warehouses, customers, statement: prepareQueries(db) }
}
