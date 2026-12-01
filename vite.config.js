import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  publicDir: false,
  build: {
    outDir: 'dist/frontend',
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {name: 'react-vendor', test: /node_modules\/(react|react-dom)\//},
            {name: 'charts-vendor', test: /node_modules\/(recharts|d3-|victory-vendor)/},
            {name: 'ui-vendor', test: /node_modules\/(@headlessui|motion|@heroicons)\//},
          ],
        },
      },
    },
  },
  server: {proxy: {'/api': 'http://127.0.0.1:3100'}},
});
