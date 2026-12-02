import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' faz o build usar caminhos relativos, para rodar dentro do app (sem servidor).
export default defineConfig({
  base: './',
  plugins: [react()],
})
