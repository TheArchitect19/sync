import type { IncomingMessage, ServerResponse } from 'node:http'
import pg from 'pg'

// GET /api/rows/<table>?order=<column>: the demo tables (db/demo.sql) as JSON. One handler for both
// places it runs: a Vercel serverless function in production, and the dev / preview server
// (server/demo-db.ts). The connection string stays server side (SYNCONE_DATABASE_URL, never VITE_*).
// Read only: an allow-list of tables, and every query runs in a read-only transaction.

const TABLES = new Set([
  'roles', 'users', 'approval_rules', 'accounts', 'company', 'tax_codes', 'payment_terms', 'items', 'stock', 'bom_lines', 'customers', 'suppliers', 'warehouses', 'transfers',
  'v_stock', 'v_bom_lines', 'v_supplier_prices', 'v_doc_lines', 'v_quotations', 'v_sales_orders',
  'v_purchase_requisitions', 'v_purchase_orders', 'v_goods_receipts', 'v_shipments',
])

// Same JSON shapes the screens expect: numeric as numbers, dates as 'yyyy-mm-dd' (no time zone shift).
pg.types.setTypeParser(pg.types.builtins.NUMERIC, parseFloat)
pg.types.setTypeParser(pg.types.builtins.INT8, Number)
pg.types.setTypeParser(pg.types.builtins.DATE, (v: string) => v)

let pool: pg.Pool | null = null

export default async function rows(req: IncomingMessage, res: ServerResponse) {
  const send = (status: number, body: unknown) => {
    res.statusCode = status
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(body))
  }
  // Vercel appends the route param (?table=…) to the URL, so read the query by name.
  const u = new URL(req.url ?? '', 'http://x')
  const table = u.pathname.match(/^\/api\/rows\/([a-z_]+)$/)?.[1]
  const order = u.searchParams.get('order') ?? ''
  if (!table || !/^[a-z_]*$/.test(order) || req.method !== 'GET') return send(404, { error: 'Not found' })
  const url = process.env.SYNCONE_DATABASE_URL
  if (!url) return send(503, { error: 'not-configured' })
  if (!TABLES.has(table)) return send(404, { error: `Unknown table: ${table}` })

  pool ??= new pg.Pool({ connectionString: url, max: 3, ssl: { rejectUnauthorized: false } })
  const client = await pool.connect().catch((e: Error) => e)
  if (client instanceof Error) return send(500, { error: client.message })
  try {
    await client.query('begin read only')
    const { rows } = await client.query(`select * from "${table}"${order ? ` order by "${order}"` : ''}`)
    await client.query('commit')
    send(200, rows)
  } catch (e) {
    await client.query('rollback').catch(() => {})
    send(500, { error: (e as Error).message })
  } finally {
    client.release()
  }
}
