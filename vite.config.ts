import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  server: { host: '0.0.0.0' },
  // The XLSM worker is discovered on first download. Prebundle its dependencies
  // up front so Vite does not reload the page in the middle of that download.
  optimizeDeps: { include: ['jpeg-js', 'fflate', '@noble/hashes/sha2.js'] },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon-32x32.png',
        'apple-touch-icon.png',
        'crp-logo-blue.png',
        'crp-logo-white.png',
      ],
      manifest: {
        name: 'Cost Reduction Program',
        short_name: 'CR Program',
        lang: 'pt-BR',
        description: 'Gestão do Cost Reduction Program — Production Control',
        theme_color: '#002c5f',
        background_color: '#f3f6fa',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ]
      }
    })
  ],
  build: { sourcemap: true, chunkSizeWarningLimit: 900 }
})
