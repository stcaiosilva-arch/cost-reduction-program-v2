import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'supabase/tests/**/*.test.ts'],
    environment: 'jsdom',
    // Bound concurrent jsdom / ExcelJS / PostgreSQL instances on development machines.
    maxWorkers: 4,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
