import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const version = JSON.parse(readFileSync(here('./package.json'), 'utf8')).version as string;

// The phone build: the same app, with the Electron-only imports of the shared lookup code swapped out.
// The dual-screen companion page is one self-contained file, copied next to the app.
const companion: Plugin = {
  name: 'noctune-companion-page',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'companion.html', source: readFileSync(here('./src/mobile/companion.html'), 'utf8') });
  },
};

export default defineConfig({
  base: './',
  plugins: [
    react(),
    companion,
    {
      // only the shared main-process files import './store' for their caches; the app's own './store' stays
      name: 'phone-cache-store',
      enforce: 'pre',
      resolveId(source, importer) {
        if (/[\\/]mobile\/hook$|^\.\/mobile\/hook$/.test(source)) return here('./src/mobile/hook.phone.ts');
        if (source === './store' && importer && /[\\/]electron[\\/]/.test(importer)) return here('./src/mobile/kv.ts');
        return null;
      },
    },
  ],
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: {
    alias: [
      { find: '@assets', replacement: here('../assets') },
      { find: /^electron$/, replacement: here('./src/mobile/electron-stub.ts') },
    ],
  },
  envPrefix: 'VITE_',
  build: { outDir: 'dist-mobile', emptyOutDir: true, target: 'es2022', assetsInlineLimit: 0 },
});
