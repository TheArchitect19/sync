// pnpm db:setup — runs db/demo.sql against SYNCONE_DATABASE_URL (frontend/.env.local). Safe to re-run.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { loadEnv } from 'vite'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const url = process.env.SYNCONE_DATABASE_URL ?? loadEnv('development', root, 'SYNCONE_').SYNCONE_DATABASE_URL
if (!url) {
  console.error('SYNCONE_DATABASE_URL is not set. Add it to frontend/.env.local first.')
  process.exit(1)
}

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } })
await client.connect()
try {
  await client.query(readFileSync(path.join(root, 'db', 'demo.sql'), 'utf8'))
  const { rows } = await client.query('select (select count(*) from items) items, (select count(*) from bom_lines) bom, (select count(*) from demand) demand')
  console.log(`Demo tables ready: ${rows[0].items} items, ${rows[0].bom} BOM lines, ${rows[0].demand} demand lines.`)
} finally {
  await client.end()
}
