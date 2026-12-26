import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  // Relative paths so the build works under any GitHub Pages sub-path.
  base: './',
  plugins: [react(), tailwindcss()],
  // Screens are lazy chunks (JJ-123). Without this the dev server finds pdfjs-dist, tesseract.js and jsqr only when a chunk
  // is first opened, re-optimizes and reloads the page: an open sheet vanishes (JJ-159, e2e SI-1/SI-2).
  optimizeDeps: { include: ['pdfjs-dist', 'tesseract.js', 'jsqr', 'lucide-react', '@supabase/supabase-js'] },
  // e2e/ is Playwright (npm run e2e), not vitest.
  test: { exclude: [...configDefaults.exclude, 'e2e/**', '.claude/**'] },
})
