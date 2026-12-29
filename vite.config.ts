import { copyFileSync, mkdirSync } from 'node:fs';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// The engine loads its .wasm by file name, so both files are served untouched from public/.
mkdirSync('public/engine', { recursive: true });
for (const extension of ['js', 'wasm']) {
  const file = `stockfish-19-lite-single.${extension}`;
  copyFileSync(`node_modules/stockfish/bin/${file}`, `public/engine/${file}`);
}

export default defineConfig({
  // Relative paths work under any GitHub Pages repository name.
  base: './',
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Chess Buddy',
        short_name: 'Chess Buddy',
        description: 'Allena la visione della scacchiera e le aperture.',
        lang: 'it',
        display: 'standalone',
        background_color: '#f7f6f3',
        theme_color: '#2f6f4f',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,json,wasm}', '**/nunito-latin-wght-normal*.woff2'],
        maximumFileSizeToCacheInBytes: 5_000_000,
      },
    }),
  ],
});
