import { defineConfig } from 'vite';
import legacy from '@vitejs/plugin-legacy';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export default defineConfig({
  root: '.',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        'public-profile': resolve(__dirname, 'public-profile.html')
      },
      output: {
        manualChunks: undefined
      }
    }
  },
  server: {
    port: 3000,
    open: true
  },
  plugins: [
    legacy({
      targets: ['defaults', 'not IE 11']
    }),
    {
      name: 'copy-functions-and-legal',
      closeBundle() {
        // Copy Cloudflare Pages Functions and legal files to dist after build
        import('fs').then(fs => {
          import('path').then(path => {
            // Copy functions folder
            const functionsSource = path.resolve(__dirname, 'functions');
            const functionsDest = path.resolve(__dirname, 'dist/functions');

            if (fs.existsSync(functionsSource)) {
              fs.cpSync(functionsSource, functionsDest, { recursive: true });
              console.log('✓ Copied functions/ to dist/functions/');
            }

            // Copy legal folder
            const legalSource = path.resolve(__dirname, 'legal');
            const legalDest = path.resolve(__dirname, 'dist/legal');

            if (fs.existsSync(legalSource)) {
              fs.cpSync(legalSource, legalDest, { recursive: true });
              console.log('✓ Copied legal/ to dist/legal/');
            }
          });
        });
      }
    }
  ]
});