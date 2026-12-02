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

  const htmlPath = join(dist, 'index.html');
  let html = readFileSync(htmlPath, 'utf8');
  html = html.replace(/(?<!\.)\/sourses\/img/g, './sourses/img');
  html = html.replaceAll('../sourses/img', './sourses/img');

  const byName = indexImages(imgRoot);
  html = html.replace(/(\.\/img\/)([^"'%)\]\s]+)/g, (full, prefix, file) => {
    const matches = byName.get(file) || [];
    if (matches.length === 1) return `./sourses/img/${matches[0]}`;
    return full;
  });

  html = html.replaceAll('../sourses/img', './sourses/img');
  writeFileSync(htmlPath, html);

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

  writeShareFiles(html, join(dist, 'sourses/img'));
}

/**
 * MIME для data-URL по расширению файла.
 * @param {string} file - Имя файла.
 * @returns {string} MIME-тип.
 */
function mimeFor(file) {
  if (file.endsWith('.svg')) return 'image/svg+xml';
  if (file.endsWith('.png')) return 'image/png';
  if (file.endsWith('.jpg') || file.endsWith('.jpeg')) return 'image/jpeg';
  return 'image/webp';
}

/**
 * Вшивает картинки в HTML data-URL, чтобы один файл открывался без папки `sourses`.
 * @param {string} html - Сборка с путями `./sourses/img/...`.
 * @param {string} imgDir - Корень `sourses/img` рядом со сборкой.
 * @returns {string} HTML со встроенными фото.
 */
function inlineImages(html, imgDir) {
  /** @type {Record<string, string>} */
  const aliases = {};
  for (const match of html.matchAll(/([A-Za-z_$][\w$]*)=`(\.\/sourses\/img\/[^`]+)`/g)) {
    aliases[match[1]] = match[2];
  }
  let out = html.replace(/\$\{([A-Za-z_$][\w$]*)\}\/([A-Za-z0-9._-]+\.(?:webp|svg|png|jpe?g))/g, (full, key, file) => (
    aliases[key] ? `${aliases[key]}/${file}` : full
  ));

  /** @type {Map<string, string>} */
  const cache = new Map();
  const refs = [...new Set(out.match(/\.\/sourses\/img\/[A-Za-z0-9_./-]+\.(?:webp|svg|png|jpe?g)/g) || [])];
  for (const ref of refs) {
    const abs = join(imgDir, ref.replace('./sourses/img/', ''));
    if (!existsSync(abs)) throw new Error(`Демо inline: нет ${ref}`);
    const b64 = readFileSync(abs).toString('base64');
    cache.set(ref, `data:${mimeFor(ref)};base64,${b64}`);
  }

  for (const ref of [...cache.keys()].sort((a, b) => b.length - a.length)) {
    out = out.replaceAll(ref, cache.get(ref) || ref);
  }
  return out;
}

/**
 * Кладёт файлы, которые можно скинуть: один HTML и zip с папкой.
 * Пишет в `downloads/`, корень репо и `/opt/cursor/artifacts`.
 * @param {string} packedHtml - HTML после pack (относительные пути).
 * @param {string} imgDir - `dist/sourses/img`.
 * @returns {void}
 */
function writeShareFiles(packedHtml, imgDir) {
  const downloads = join(root, 'downloads');
  mkdirSync(downloads, { recursive: true });

  const inlined = inlineImages(packedHtml, imgDir);
  const htmlName = 'kuhmaster.html';
  writeFileSync(join(root, htmlName), inlined);
  writeFileSync(join(downloads, htmlName), inlined);
  writeFileSync(join(downloads, 'index.html'), inlined);

  const staging = join('/tmp', 'kuhmaster-demo');
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  writeFileSync(join(staging, 'index.html'), packedHtml);
  cpSync(join(root, 'demo/sourses'), join(staging, 'sourses'), { recursive: true });
  writeFileSync(
    join(staging, 'КАК_ОТКРЫТЬ.txt'),
    'Распаковать целиком. Открыть index.html в Chrome/Edge. Папка sourses должна лежать рядом с index.html.\n',
  );

  const zipPath = join(root, 'kuhmaster-demo.zip');
  rmSync(zipPath, { force: true });
  const zip = spawnSync('zip', ['-r', zipPath, 'kuhmaster-demo'], { cwd: '/tmp', stdio: 'inherit' });
  if (zip.status !== 0) throw new Error('zip failed');
  cpSync(zipPath, join(downloads, 'kuhmaster-demo.zip'));

  const artifacts = '/opt/cursor/artifacts';
  if (existsSync(artifacts)) {
    writeFileSync(join(artifacts, htmlName), inlined);
    cpSync(zipPath, join(artifacts, 'kuhmaster-demo.zip'));
    cpSync(zipPath, join(artifacts, 'kuhmaster.zip'));
  }
}

packDemo();
