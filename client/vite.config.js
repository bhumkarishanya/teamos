import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const here = path.dirname(fileURLToPath(import.meta.url));

// Some hosts reject a raw U+FFFD character, which the Markdown parser contains. Write it as an escape.
const asciiReplacement = {
  name: 'ascii-replacement-character',
  writeBundle({ dir }) {
    const file = path.join(dir, 'index.html');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll('\uFFFD', '\\uFFFD'));
  },
};

// "demo" mode builds one HTML file that runs without a server: the same screens,
// with src/demo/demoBackend.jsx in place of the API. The normal build contains none of it.
export default defineConfig(({ mode }) => {
  const demo = mode === 'demo';
  return {
    plugins: [react(), tailwindcss(), ...(demo ? [viteSingleFile(), asciiReplacement] : [])],
    resolve: { alias: {
      '@shared': path.resolve(here, '../shared'),
      '@backend': path.resolve(here, demo ? 'src/demo/demoBackend.jsx' : 'src/services/liveBackend.js'),
    } },
    build: { outDir: demo ? 'dist-demo' : 'dist', chunkSizeWarningLimit: 900 },
    server: {
      port: 5173,
      fs: { allow: ['..'] },
      proxy: { '/api': 'http://localhost:5000', '/socket.io': { target: 'http://localhost:5000', ws: true } },
    },
  };
});
