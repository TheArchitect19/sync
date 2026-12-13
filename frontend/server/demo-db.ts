import type { Connect, Plugin } from 'vite'
import rows from '../api/rows/[table]'

// Dev / preview server plugin: serves GET /api/rows/<table> with the same handler Vercel runs as a
// serverless function (api/rows/[table].ts), so local and deployed reads behave the same.
export function demoDb(): Plugin {
  const handler: Connect.NextHandleFunction = (req, res, next) => {
    if (!req.url?.startsWith('/api/rows/')) return next()
    void rows(req, res)
  }
  return {
    name: 'syncone-demo-db',
    configureServer: (server) => void server.middlewares.use(handler),
    configurePreviewServer: (server) => void server.middlewares.use(handler),
  }
}
