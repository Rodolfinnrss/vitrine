import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// WebView em file:// e Tizen < 5.0 não carregam <script type="module">.
function classicScript() {
  return {
    name: 'classic-script',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return html
          .replace(/<script type="module" crossorigin/g, '<script defer')
          .replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"');
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), classicScript()],
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'es2015',
    modulePreload: false,
    rollupOptions: {
      output: {
        format: 'iife',
      },
    },
  },
});
