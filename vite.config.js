import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import {ensureSvgDimensions} from './src/svg-dimensions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCREEPS_IMAGES_DIR = path.resolve(__dirname, 'node_modules/@screeps/renderer-metadata/images');
const SCREEPS_ASSET_PREFIX = '/screeps-assets/';

function screepsRendererAssetsPlugin() {
  return {
    name: 'screeps-renderer-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = req.url || '';
        const pathname = rawUrl.split('?')[0];
        if (!pathname.startsWith(SCREEPS_ASSET_PREFIX)) return next();

        const rel = pathname.slice(SCREEPS_ASSET_PREFIX.length);
        if (!rel || rel.includes('..') || rel.includes('/') || rel.includes('\\')) {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }
        const filePath = path.join(SCREEPS_IMAGES_DIR, rel);
        if (!fs.existsSync(filePath)) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }
        const ext = path.extname(rel).toLowerCase();
        res.setHeader(
          'Content-Type',
          ext === '.svg' ? 'image/svg+xml' : ext === '.png' ? 'image/png' : 'application/octet-stream',
        );
        res.setHeader('Cache-Control', 'public, max-age=3600');
        if (ext === '.svg') {
          const svg = ensureSvgDimensions(fs.readFileSync(filePath, 'utf8'));
          res.end(svg);
          return;
        }
        fs.createReadStream(filePath).pipe(res);
      });
    },
    generateBundle() {
      if (!fs.existsSync(SCREEPS_IMAGES_DIR)) {
        throw new Error(`Screeps renderer images directory not found: ${SCREEPS_IMAGES_DIR}`);
      }
      const files = fs.readdirSync(SCREEPS_IMAGES_DIR).sort();
      for (const file of files) {
        const fullPath = path.join(SCREEPS_IMAGES_DIR, file);
        if (!fs.statSync(fullPath).isFile()) continue;
        const source = file.toLowerCase().endsWith('.svg')
          ? Buffer.from(ensureSvgDimensions(fs.readFileSync(fullPath, 'utf8')), 'utf8')
          : fs.readFileSync(fullPath);
        this.emitFile({
          type: 'asset',
          fileName: `screeps-assets/${file}`,
          source,
        });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), screepsRendererAssetsPlugin()],
  publicDir: false,
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './frontend'),
    },
  },
  build: {
    outDir: 'dist/frontend',
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {name: 'react-vendor', test: /node_modules\/(react|react-dom)\//},
            {name: 'charts-vendor', test: /node_modules\/(recharts|d3-|victory-vendor)/},
            {
              name: 'ui-vendor',
              test: /node_modules\/(@radix-ui|radix-ui|lucide-react|cmdk|class-variance-authority)\//,
            },
            {
              name: 'screeps-renderer-vendor',
              test: /node_modules\/(@screeps\/renderer|pixi\.js|@pixi\/)\//,
            },
          ],
        },
      },
    },
  },
  server: {proxy: {'/api': 'http://127.0.0.1:3100'}},
});
