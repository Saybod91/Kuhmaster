import { cpSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const demo = join(root, 'demo');

/**
 * Кладёт исходные фото рядом со сборкой и чинит JS-пути, которые Vite не режет.
 * Итог: `demo/index.html` (CSS+JS внутри) + картинки для file://.
 * @returns {void}
 */
function packDemo() {
  cpSync(join(root, 'sourses/img'), join(dist, 'sourses/img'), { recursive: true });

  const htmlPath = join(dist, 'index.html');
  const html = readFileSync(htmlPath, 'utf8').replaceAll('/sourses/img', './sourses/img');
  writeFileSync(htmlPath, html);

  rmSync(demo, { recursive: true, force: true });
  cpSync(dist, demo, { recursive: true });
}

packDemo();
