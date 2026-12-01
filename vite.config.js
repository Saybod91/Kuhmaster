import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import injectHTML from 'vite-plugin-html-inject';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  // относительные пути, чтобы dist/index.html открывался с диска (file://)
  base: './',
  server: { port: 5274, host: true },
  preview: { port: 5275 },
  css: {
    preprocessorOptions: {
      // компоненты подключают токены как @use 'variables'
      scss: { loadPaths: [fileURLToPath(new URL('./sourses/css', import.meta.url))] },
    },
  },
  plugins: [
    // <load src="components/<name>/<name>.html" /> в index.html
    // непереданные аргументы <load> → пробел (пустую строку плагин игнорирует)
    injectHTML({ replace: { undefined: ' ' } }),
    // CSS и JS инлайнятся в dist/index.html, картинки остаются в dist/img
    viteSingleFile({ useRecommendedBuildConfig: false, removeViteModuleLoader: true }),
  ],
  build: {
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        assetFileNames: 'img/[name][extname]',
      },
    },
  },
});
