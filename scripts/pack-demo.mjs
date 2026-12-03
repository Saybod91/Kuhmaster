import { cpSync, rmSync, readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const demo = join(root, 'demo');
const imgRoot = join(root, 'sourses/img');

/**
 * Собирает карту basename → относительные пути внутри `sourses/img`.
 * Нужна, чтобы Vite-плоские `./img/cover.webp` вернуть в уникальные вложенные пути.
 * @param {string} dir - Корень дерева картинок.
 * @returns {Map<string, string[]>} Имя файла → posix-пути от `sourses/img`.
 */
function indexImages(dir) {
  /** @type {Map<string, string[]>} */
  const map = new Map();

  /**
   * Рекурсивно обходит каталог и наполняет карту.
   * @param {string} current - Текущая папка.
   * @returns {void}
   */
  function walk(current) {
    for (const name of readdirSync(current)) {
      const full = join(current, name);
      if (statSync(full).isDirectory()) {
        walk(full);
        continue;
      }
      const rel = relative(dir, full).split('\\').join('/');
      const list = map.get(name) || [];
      list.push(rel);
      map.set(name, list);
    }
  }

  walk(dir);
  return map;
}

/**
 * Достаёт из HTML все пути к картинкам (src, href, url(), JS-строки).
 * @param {string} html - Содержимое index.html.
 * @returns {string[]} Уникальные пути как в файле.
 */
function collectImageRefs(html) {
  const refs = new Set();
  const patterns = [
    /(?:src|href)=["']([^"']+\.(?:webp|svg|png|jpe?g))["']/gi,
    /url\((['"]?)([^'")]+?\.(?:webp|svg|png|jpe?g))\1\)/gi,
    /["'`](\.?\/?(?:sourses\/img|img)\/[^"'`]+?\.(?:webp|svg|png|jpe?g))["'`]/gi,
  ];
  for (const re of patterns) {
    for (const match of html.matchAll(re)) {
      refs.add(match[2] || match[1]);
    }
  }
  return [...refs];
}

/**
 * Кладёт исходные фото рядом со сборкой и чинит пути под file://.
 * Итог: `demo/index.html` (CSS+JS внутри) + дерево `sourses/img`.
 * @returns {void}
 */
function packDemo() {
  cpSync(imgRoot, join(dist, 'sourses/img'), { recursive: true });

  const byName = indexImages(imgRoot);

  /**
   * Чинит пути картинок в одном HTML под `file://`.
   * @param {string} html - Сборка Vite.
   * @returns {string} HTML с `./sourses/img/...`.
   */
  function rewriteHtml(html) {
    let out = html.replace(/(?<!\.)\/sourses\/img/g, './sourses/img');
    out = out.replaceAll('../sourses/img', './sourses/img');
    out = out.replace(/(\.\/img\/)([^"'%)\]\s]+)/g, (full, _prefix, file) => {
      const matches = byName.get(file) || [];
      if (matches.length === 1) return `./sourses/img/${matches[0]}`;
      return full;
    });
    return out.replaceAll('../sourses/img', './sourses/img');
  }

  const htmlFiles = readdirSync(dist).filter((name) => name.endsWith('.html'));
  for (const name of htmlFiles) {
    const htmlPath = join(dist, name);
    writeFileSync(htmlPath, rewriteHtml(readFileSync(htmlPath, 'utf8')));
  }

  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  const missing = collectImageRefs(html).filter((ref) => {
    if (!ref.startsWith('./') && !ref.startsWith('sourses/') && !ref.startsWith('img/')) {
      return false;
    }
    const abs = join(dist, ref.replace(/^\.\//, ''));
    return !existsSync(abs);
  });

  if (missing.length) {
    throw new Error(`Демо: нет файлов для путей:\n${missing.join('\n')}`);
  }

  const leftoverImg = join(dist, 'img');
  if (existsSync(leftoverImg) && !html.includes('./img/')) {
    rmSync(leftoverImg, { recursive: true, force: true });
  }

  rmSync(demo, { recursive: true, force: true });
  cpSync(dist, demo, { recursive: true });

  writeShareZip();
}

/**
 * Собирает zip со всеми страницами `demo/`: распаковать и открыть `index.html`.
 * Не пишет 12 МБ single-file HTML.
 * @returns {void}
 */
function writeShareZip() {
  const staging = join('/tmp', 'kuhmaster-demo');
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  cpSync(join(root, 'demo'), staging, { recursive: true });
  writeFileSync(
    join(staging, 'КАК_ОТКРЫТЬ.txt'),
    'Распаковать целиком. Открыть index.html в Chrome или Edge. Папка sourses должна лежать рядом с HTML.\n',
  );

  const zipPath = join(root, 'kuhmaster-demo.zip');
  rmSync(zipPath, { force: true });
  const zip = spawnSync('zip', ['-r', '-q', zipPath, 'kuhmaster-demo'], { cwd: '/tmp', stdio: 'inherit' });
  if (zip.status !== 0) throw new Error('zip failed');

  const artifacts = '/opt/cursor/artifacts';
  if (existsSync(artifacts)) {
    cpSync(zipPath, join(artifacts, 'kuhmaster-demo.zip'));
  }
}

packDemo();
