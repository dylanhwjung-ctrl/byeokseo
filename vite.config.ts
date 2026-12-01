import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build --mode single` -> dist-single/index.html: one self-contained file
// (JS incl. lazy chunks, CSS, fonts, SVG all inlined) that runs from file:// offline.
export default defineConfig(({ mode }) => {
  if (mode === 'single') {
    return {
      base: './',
      plugins: [viteSingleFile()],
      build: {
        outDir: 'dist-single',
        emptyOutDir: true,
        assetsInlineLimit: 100_000_000,
        cssCodeSplit: false,
        chunkSizeWarningLimit: 100_000,
      },
    };
  }
  return {
    base: './',
    build: { assetsInlineLimit: 100_000_000 },
  };
});
