import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// Oefenversie: dezelfde app, maar met een nep-database in de browser.
// Wordt gebouwd naar dist/demo en staat online op /demo/.
const demo = fileURLToPath(new URL('./src/demo/demoSupabase.ts', import.meta.url));

export default defineConfig({
  base: '/demo/',
  build: { outDir: 'dist/demo', emptyOutDir: false },
  publicDir: false,
  plugins: [
    react(),
    {
      name: 'oefen-database',
      enforce: 'pre',
      resolveId(source) {
        if (source.startsWith('.') && /(^|\/)supabase$/.test(source)) return demo;
        return null;
      },
    },
  ],
});
