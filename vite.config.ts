import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { configDefaults, defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  // Relative paths so the build works under any GitHub Pages sub-path.
  base: './',
  plugins: [react(), tailwindcss()],
  // e2e/ is Playwright (npm run e2e), not vitest.
  test: { exclude: [...configDefaults.exclude, 'e2e/**', '.claude/**'] },
})
