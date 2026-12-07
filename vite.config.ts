import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { viteStaticCopy } from 'vite-plugin-static-copy';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CONTENT_DIR = path.resolve(__dirname, 'content');

const MIME_TYPES: Record<string, string> = {
  '.json': 'application/json; charset=utf-8',
  '.geojson': 'application/geo+json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

/**
 * Serves top-level `content/` at `/content/` during `vite dev` and `vite preview`
 * so dev matches the `vite-plugin-static-copy` production layout in `dist/content/`.
 */
function serveContentPlugin(): Plugin {
  const attachMiddleware = (
    middlewares: { use: (route: string, fn: (req: { url?: string }, res: { statusCode: number; setHeader: (k: string, v: string) => void; end: (b?: Buffer) => void }, next: () => void) => void) => void },
  ) => {
    middlewares.use('/content', (req, res, next) => {
      const cleanPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
      const target = path.resolve(CONTENT_DIR, '.' + cleanPath);
      if (!target.startsWith(CONTENT_DIR) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        next();
        return;
      }
      const ext = path.extname(target).toLowerCase();
      res.setHeader('Content-Type', MIME_TYPES[ext] ?? 'application/octet-stream');
      res.end(fs.readFileSync(target));
    });
  };

  return {
    name: 'serve-top-level-content',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    serveContentPlugin(),
    viteStaticCopy({
      targets: [
        {
          src: ['content/*', '!content/_history_placeholder'],
          dest: 'content',
        },
      ],
    }),
    VitePWA({
      registerType: 'prompt',
      includeManifestIcons: false,
      manifest: {
        name: 'خريطة مصر التفاعلية',
        short_name: 'خريطة مصر',
        description: 'لعبة جغرافية تعليمية تفاعلية للأطفال لتعلّم محافظات مصر بالصوت والخريطة دون إنترنت',
        dir: 'rtl',
        lang: 'ar',
        theme_color: '#0f766e',
        background_color: '#fdfbf7',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          {
            src: './icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: './icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: './icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2,geojson,json,mp3}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        clientsClaim: true,
      },
    }),
  ],
});
