import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import injectHTML from 'vite-plugin-html-inject';
import { fileURLToPath } from 'node:url';
import { attachLeadApi, loadDotEnv } from './backend/http.js';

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
    leadApiPlugin(),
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
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        about: fileURLToPath(new URL('./about.html', import.meta.url)),
        contacts: fileURLToPath(new URL('./contacts.html', import.meta.url)),
        blog: fileURLToPath(new URL('./blog.html', import.meta.url)),
        blogShkaf: fileURLToPath(new URL('./blog-shkaf.html', import.meta.url)),
        payment: fileURLToPath(new URL('./payment.html', import.meta.url)),
        calc: fileURLToPath(new URL('./calc.html', import.meta.url)),
        staging: fileURLToPath(new URL('./staging.html', import.meta.url)),
        furniture: fileURLToPath(new URL('./furniture.html', import.meta.url)),
        cabinets: fileURLToPath(new URL('./cabinets.html', import.meta.url)),
        bathroom: fileURLToPath(new URL('./bathroom.html', import.meta.url)),
        wardrobe: fileURLToPath(new URL('./wardrobe.html', import.meta.url)),
        kids: fileURLToPath(new URL('./kids.html', import.meta.url)),
        privacy: fileURLToPath(new URL('./privacy.html', import.meta.url)),
        sitemap: fileURLToPath(new URL('./sitemap.html', import.meta.url)),
      },
      output: {
        /**
         * Не плющить всё в `img/cover.webp`: три галереи имеют одно имя файла.
         * @param {import('rollup').PreRenderedAsset} asset - Ассет Rollup/Vite.
         * @returns {string} Путь в dist.
         */
        assetFileNames(asset) {
          const orig = (asset.originalFileNames?.[0] || '').replaceAll('\\', '/');
          const marker = 'sourses/img/';
          const at = orig.indexOf(marker);
          if (at !== -1) return orig.slice(at);
          return 'img/[name][extname]';
        },
      },
    },
  },
});

/**
 * На dev-сервере принимает POST /api/lead тем же кодом, что `backend/server.js`.
 * @returns {import('vite').Plugin} Плагин Vite.
 */
function leadApiPlugin() {
  return {
    name: 'kuhmaster-lead-api',
    configureServer(server) {
      loadDotEnv(fileURLToPath(new URL('./.env', import.meta.url)));
      attachLeadApi(server.middlewares);
    },
  };
}
