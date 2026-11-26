import path from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    port: 5173,
    strictPort: false, // Usa porta alternativa automaticamente se a 5173 já estiver ocupada no localhost
    host: true,
  },
  preview: {
    port: 4173,
    strictPort: false, // Usa porta alternativa automaticamente se a 4173 já estiver ocupada
    host: true,
  },
})
