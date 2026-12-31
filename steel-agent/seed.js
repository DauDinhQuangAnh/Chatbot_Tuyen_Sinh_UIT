import { shift } from './dates.js'

const products = [
  ['T06', 'Thép tấm', 'Thép tấm SS400 6 mm', 15800],
  ['T10', 'Thép tấm', 'Thép tấm SS400 10 mm', 16200],
  ['T12', 'Thép tấm', 'Thép tấm gân 12 mm', 16900],
  ['H40', 'Thép hộp', 'Thép hộp mạ 40×40×1.4', 19400],
  ['H50', 'Thép hộp', 'Thép hộp đen 50×50×2', 17100],
  ['H60', 'Thép hộp', 'Thép hộp mạ 30×60×1.8', 18800],
  ['O34', 'Thép ống', 'Ống mạ kẽm Ø34', 19800],
  ['O60', 'Thép ống', 'Ống đen Ø60', 17600],
  ['I200', 'Thép hình', 'Thép hình I200', 17300],
  ['U100', 'Thép hình', 'Thép hình U100', 16900],
  ['V50', 'Thép hình', 'Thép góc V50', 16700],
  ['D16', 'Thép xây dựng', 'Thép gân D16 CB400-V', 15100],
  ['D20', 'Thép xây dựng', 'Thép gân D20 CB400-V', 15200],
  ['C06', 'Thép xây dựng', 'Thép cuộn Ø6 CB240-T', 14900],
  ['S45C', 'Thép đặc biệt', 'Láp tròn S45C Ø50', 24600],
  ['304', 'Inox', 'Inox 304 tấm 2 mm', 66400],
  ['316', 'Inox', 'Inox 316 tấm 3 mm', 88500],
  ['X15', 'Tôn & xà gồ', 'Xà gồ C150', 18100],
  ['Z04', 'Tôn & xà gồ', 'Tôn mạ 0.4 mm', 20400],
]
const customers = [
  'Cơ khí Sao Nam',
  'Kết cấu An Hà',
  'Xây dựng Đại Lộc',
  'Nhà thép Trường Sơn',
  'Công nghiệp Hưng Phát',
  'Cơ khí Lam Giang',
  'Xây dựng Hồng Hà',
  'Kết cấu Tân Bình',
  'Cơ khí Đông Nam',
  'Nhà xưởng Minh Việt',
]
const warehouses = ['Bình Dương', 'Đồng Nai', 'TP.HCM']

export function seed(db, asOf) {
  db.exec(`
    CREATE TABLE snapshot(as_of TEXT NOT NULL);
    CREATE TABLE products(sku TEXT PRIMARY KEY,category TEXT,name TEXT,price INTEGER);
    CREATE TABLE stock(sku TEXT REFERENCES products,warehouse TEXT,on_hand INTEGER,minimum INTEGER,
      PRIMARY KEY(sku,warehouse));
    CREATE TABLE orders(id TEXT PRIMARY KEY,customer TEXT,sku TEXT,warehouse TEXT,kg INTEGER,
      price INTEGER,ordered TEXT,due TEXT,delivered TEXT,FOREIGN KEY(sku,warehouse) REFERENCES stock);
    CREATE INDEX sales_date ON orders(delivered,sku);
    CREATE INDEX pending ON orders(sku,warehouse) WHERE delivered IS NULL;
    CREATE VIEW inventory AS
      SELECT s.*,coalesce(r.reserved,0) reserved,on_hand-coalesce(r.reserved,0) available
      FROM stock s LEFT JOIN
        (SELECT sku,warehouse,sum(kg) reserved FROM orders WHERE delivered IS NULL GROUP BY sku,warehouse) r
      USING(sku,warehouse);
  `)
  db.prepare('INSERT INTO snapshot VALUES (?)').run(asOf)
  let state = 971
  const rand = (n) => (state = (state * 16807) % 2147483647) % n
  const pick = (list) => list[rand(list.length)]
  const addStock = db.prepare('INSERT INTO stock VALUES (?,?,?,?)')
  const addProduct = db.prepare('INSERT INTO products VALUES (?,?,?,?)')
  for (const product of products) {
    addProduct.run(...product)
    for (const warehouse of warehouses) {
      addStock.run(product[0], warehouse, 2200 + rand(240) * 100, 4000 + rand(50) * 100)
    }
  }
  const addOrder = db.prepare('INSERT INTO orders VALUES (?,?,?,?,?,?,?,?,?)')
  let id = 10000
  // One SKU per demo order. Pending orders reserve material in the dispatch warehouse.
  for (let i = -395; i <= 0; i++) {
    const date = shift(asOf, i)
    const count = 4 + rand(10)
    for (let j = 0; j < count; j++) {
      const [sku, , , price] = pick(products)
      const pending = i >= -10 && rand(3) === 0
      const orderDate = pending ? date : shift(date, -2 - rand(4))
      addOrder.run(
        'DH' + id++,
        pick(customers),
        sku,
        pick(warehouses),
        100 + rand(45) * 50,
        price - rand(9) * 100,
        orderDate,
        shift(orderDate, 3 + rand(5)),
        pending ? null : date,
      )
    }
  }
  db.exec('ANALYZE')
}
