// Reads the demo tables through the dev server (server/demo-db.ts). Only src/lib/api.ts and src/demo/ use this file.
export const NOT_CONFIGURED = 'not-configured'

export async function fetchRows<T>(table: string, orderBy?: string): Promise<T[]> {
  const res = await fetch(`/api/rows/${table}${orderBy ? `?order=${orderBy}` : ''}`)
  const body = (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as T[] | { error: string }
  if (!res.ok) throw new Error('error' in body ? body.error : `HTTP ${res.status}`)
  return body as T[]
}
