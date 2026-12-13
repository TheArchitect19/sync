import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { fileURLToPath } from 'url'
import { demoDb } from './server/demo-db'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig(({ mode }) => {
  // SYNCONE_* values (frontend/.env.local) stay on the dev server; only VITE_* would reach the page.
  // A real environment variable wins over the file (as on Vercel, where the file does not exist).
  process.env.SYNCONE_DATABASE_URL ??= loadEnv(mode, __dirname, 'SYNCONE_').SYNCONE_DATABASE_URL
  return {
    plugins: [react(), tailwindcss(), demoDb()],
    server: { port: 5175, strictPort: true },
    preview: { port: 5175, strictPort: true },
    resolve: {
      alias: { '@': path.resolve(__dirname, './src') },
    },
  }
})
