import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { samulOfflinePlugin } from './build/samulOfflinePlugin.js';

const abcjsLicense = readFileSync(new URL('./node_modules/abcjs/LICENSE.md', import.meta.url), 'utf8');

export default defineConfig({
  plugins: [samulOfflinePlugin()],
  base: '/oh-my-band/', // Required for GitHub Pages deployment under https://<username>.github.io/oh-my-band/
  build: {
    outDir: 'dist',
    rolldownOptions: {
      output: {
        // The render-only entry bypasses abcjs's root notice; retain it in its lazy chunk.
        postBanner: chunk => chunk.name === 'sheetMusic' ? `/*! abcjs 6.6.3\n${abcjsLicense}\n*/` : '',
      },
    },
  }
});
