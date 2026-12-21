import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  availableArticleSlug,
  createArticle,
  deleteArticle,
  getArticle,
  listArticles,
  restoreArticle,
  updateArticle,
  validateArticle,
} from './articles-db.js';
import {
  availableSlug,
  createProject,
  deleteProject,
  getProject,
  listProjects,
  openDatabase,
  restoreProject,
  slugFromTitle,
  updateProject,
  validateProject,
} from './projects-db.js';

const UI_DIR = fileURLToPath(new URL('./admin-ui/', import.meta.url));
const STORES = {
  works: { prefix: '/sourses/img/works/', key: 'mediaRoot' },
  blog: { prefix: '/sourses/img/blog/', key: 'blogRoot' },
};
const COOKIE = 'kuh_admin';
const MAX_JSON = 256 * 1024;
const MAX_UPLOAD = 12 * 1024 * 1024;

/**
 * Разбирает запросы `/admin` и `/api/admin`.
 * @param {import('node:http').IncomingMessage} req - Запрос.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {object} config - Конфиг сервера: пароль, путь базы, каталог картинок, сессии.
 * @returns {Promise<void>}
 * @sideEffect Может писать базу, файлы картинок и cookie.
 */
export async function handleAdmin(req, res, config) {
  const path = pathname(req);
  if (path === '/admin') {
    sendFile(res, join(UI_DIR, 'index.html'), 'text/html; charset=utf-8');
    return;
  }
  if (path === '/admin/app.css') {
    sendFile(res, join(UI_DIR, 'app.css'), 'text/css; charset=utf-8');
    return;
  }
  if (path === '/admin/app.js') {
    sendFile(res, join(UI_DIR, 'app.js'), 'text/javascript; charset=utf-8');
    return;
  }
  if (path === '/admin/articles.js') {
    sendFile(res, join(UI_DIR, 'articles.js'), 'text/javascript; charset=utf-8');
    return;
  }
  if (!path.startsWith('/api/admin')) {
    sendJson(res, 404, { ok: false, error: 'unavailable' });
    return;
  }

  if (path === '/api/admin/login' && req.method === 'POST') {
    await login(req, res, config);
    return;
  }
  if (path === '/api/admin/logout' && req.method === 'POST') {
    logout(req, res, config);
    return;
  }
  if (path === '/api/admin/session' && req.method === 'GET') {
    sendJson(res, authed(req, config) ? 200 : 401, { ok: authed(req, config) });
    return;
  }
  if (!authed(req, config)) {
    sendJson(res, 401, { ok: false, error: 'auth' });
    return;
  }

  const slug = slugFromPath(path);
  if (path === '/api/admin/projects' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, projects: listProjects(database(config), { deleted: deletedOnly(req) }) });
    return;
  }
  if (path === '/api/admin/projects' && req.method === 'POST') {
    await saveNew(req, res, config);
    return;
  }
  if (slug && path === `/api/admin/projects/${slug}` && req.method === 'GET') {
    const project = getProject(database(config), slug);
    sendJson(res, project ? 200 : 404, project ? { ok: true, project } : { ok: false, error: 'missing' });
    return;
  }
  if (slug && path === `/api/admin/projects/${slug}` && req.method === 'PUT') {
    await saveExisting(req, res, config, slug);
    return;
  }
  if (slug && path === `/api/admin/projects/${slug}` && req.method === 'DELETE') {
    removeProject(res, config, slug);
    return;
  }
  const projectRestore = restoreSlugFromPath(path, 'projects');
  if (projectRestore && req.method === 'POST') {
    const project = restoreProject(database(config), projectRestore);
    sendJson(res, project ? 200 : 404, project ? { ok: true, project } : { ok: false, error: 'missing' });
    return;
  }
  if (path === '/api/admin/articles' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, articles: listArticles(database(config), { deleted: deletedOnly(req) }) });
    return;
  }
  if (path === '/api/admin/articles' && req.method === 'POST') {
    await saveNewArticle(req, res, config);
    return;
  }
  const articleSlug = articleSlugFromPath(path);
  if (articleSlug && path === `/api/admin/articles/${articleSlug}` && req.method === 'GET') {
    const article = getArticle(database(config), articleSlug);
    sendJson(res, article ? 200 : 404, article ? { ok: true, article } : { ok: false, error: 'missing' });
    return;
  }
  if (articleSlug && path === `/api/admin/articles/${articleSlug}` && req.method === 'PUT') {
    await saveExistingArticle(req, res, config, articleSlug);
    return;
  }
  if (articleSlug && path === `/api/admin/articles/${articleSlug}` && req.method === 'DELETE') {
    removeArticle(res, config, articleSlug);
    return;
  }
  const articleRestore = restoreSlugFromPath(path, 'articles');
  if (articleRestore && req.method === 'POST') {
    const article = restoreArticle(database(config), articleRestore);
    sendJson(res, article ? 200 : 404, article ? { ok: true, article } : { ok: false, error: 'missing' });
    return;
  }
  if (path === '/api/admin/uploads' && req.method === 'POST') {
    await upload(req, res, config);
    return;
  }
  sendJson(res, 404, { ok: false, error: 'unavailable' });
}

/**
 * Проверяет пароль и ставит сессионную cookie.
 * @param {import('node:http').IncomingMessage} req - POST с `{ password }`.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {object} config - Конфиг с `adminPassword` и `sessions`.
 * @returns {Promise<void>}
 * @sideEffect Добавляет сессию и заголовок Set-Cookie.
 */
async function login(req, res, config) {
  if (limited(config, clientIp(req))) {
    sendJson(res, 429, { ok: false, error: 'rate' });
    return;
  }
  if (!config.adminPassword) {
    sendJson(res, 503, { ok: false, error: 'unconfigured' });
    return;
  }
  const body = await readJson(req);
  const password = body && typeof body.password === 'string' ? body.password : '';
  if (!sameSecret(password, config.adminPassword)) {
    sendJson(res, 401, { ok: false, error: 'auth' });
    return;
  }
  const token = randomBytes(32).toString('hex');
  config.sessions.set(token, Date.now());
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=1209600`);
  sendJson(res, 200, { ok: true });
}

/**
 * Сбрасывает сессию.
 * @param {import('node:http').IncomingMessage} req - Запрос с cookie.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {object} config - Конфиг с `sessions`.
 * @returns {void}
 * @sideEffect Удаляет токен и обнуляет cookie.
 */
function logout(req, res, config) {
  const token = readCookie(req, COOKIE);
  if (token) config.sessions.delete(token);
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
  sendJson(res, 200, { ok: true });
}

/**
 * Создаёт проект и переносит загруженные кадры в папку его slug.
 * @param {import('node:http').IncomingMessage} req - JSON проекта.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {object} config - Конфиг.
 * @returns {Promise<void>}
 * @sideEffect База и файлы картинок.
 */
async function saveNew(req, res, config) {
  const body = await readJson(req);
  const checked = validateProject(body);
  if (!checked.ok) {
    sendJson(res, 400, { ok: false, error: checked.error });
    return;
  }
  const db = database(config);
  const draft = { ...checked.value };
  if (draft.slug && getProject(db, draft.slug)) {
    sendJson(res, 409, { ok: false, error: 'slug' });
    return;
  }
  if (!draft.slug) draft.slug = availableSlug(db, slugFromTitle(draft.title));
  try {
    draft.cover = relocate(config, draft.cover, draft.slug);
    draft.photos = draft.photos.map((photo) => ({ ...photo, src: relocate(config, photo.src, draft.slug) }));
  } catch {
    sendJson(res, 400, { ok: false, error: 'photos' });
    return;
  }
  const project = createProject(db, draft);
  sendJson(res, 201, { ok: true, project });
}

/**
 * Обновляет проект по slug из URL.
 * @param {import('node:http').IncomingMessage} req - JSON проекта.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {object} config - Конфиг.
 * @param {string} slug - Slug в пути.
 * @returns {Promise<void>}
 * @sideEffect База, перенос новых кадров, удаление снятых файлов.
 */
async function saveExisting(req, res, config, slug) {
  const previous = getProject(database(config), slug);
  if (!previous) {
    sendJson(res, 404, { ok: false, error: 'missing' });
    return;
  }
  const body = await readJson(req);
  const checked = validateProject({ ...body, slug });
  if (!checked.ok) {
    sendJson(res, 400, { ok: false, error: checked.error });
    return;
  }
  const draft = { ...checked.value, slug };
  try {
    draft.cover = relocate(config, draft.cover, slug);
    draft.photos = draft.photos.map((photo) => ({ ...photo, src: relocate(config, photo.src, slug) }));
  } catch {
    sendJson(res, 400, { ok: false, error: 'photos' });
    return;
  }
  const project = updateProject(database(config), slug, draft);
  const nextSrcs = [project.cover, ...project.photos.map((photo) => photo.src)].filter(Boolean);
  const prevSrcs = [previous.cover, ...previous.photos.map((photo) => photo.src)].filter(Boolean);
  dropUnused(config, slug, prevSrcs, nextSrcs);
  sendJson(res, 200, { ok: true, project });
}

/**
 * Прячет проект в корзину. Файлы в папке slug не трогает.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {object} config - Конфиг.
 * @param {string} slug - Slug.
 * @returns {void}
 * @sideEffect Пишет `deleted_at`.
 */
function removeProject(res, config, slug) {
  if (!deleteProject(database(config), slug)) {
    sendJson(res, 404, { ok: false, error: 'missing' });
    return;
  }
  sendJson(res, 200, { ok: true, project: getProject(database(config), slug) });
}

/**
 * Создаёт статью и переносит обложку в папку её slug.
 * @param {import('node:http').IncomingMessage} req - JSON статьи.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {object} config - Конфиг.
 * @returns {Promise<void>}
 * @sideEffect База и файл обложки.
 */
async function saveNewArticle(req, res, config) {
  const body = await readJson(req);
  const checked = validateArticle(body);
  if (!checked.ok) {
    sendJson(res, 400, { ok: false, error: checked.error });
    return;
  }
  const db = database(config);
  const draft = { ...checked.value };
  if (draft.slug && getArticle(db, draft.slug)) {
    sendJson(res, 409, { ok: false, error: 'slug' });
    return;
  }
  if (!draft.slug) draft.slug = availableArticleSlug(db, slugFromTitle(draft.title));
  try {
    draft.cover = relocate(config, draft.cover, draft.slug);
  } catch {
    sendJson(res, 400, { ok: false, error: 'photos' });
    return;
  }
  const article = createArticle(db, draft);
  sendJson(res, 201, { ok: true, article });
}

/**
 * Обновляет статью по slug из URL.
 * @param {import('node:http').IncomingMessage} req - JSON статьи.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {object} config - Конфиг.
 * @param {string} slug - Slug в пути.
 * @returns {Promise<void>}
 * @sideEffect База и файл обложки.
 */
async function saveExistingArticle(req, res, config, slug) {
  const previous = getArticle(database(config), slug);
  if (!previous) {
    sendJson(res, 404, { ok: false, error: 'missing' });
    return;
  }
  const body = await readJson(req);
  const checked = validateArticle({ ...body, slug });
  if (!checked.ok) {
    sendJson(res, 400, { ok: false, error: checked.error });
    return;
  }
  const draft = { ...checked.value, slug };
  try {
    draft.cover = relocate(config, draft.cover, slug);
  } catch {
    sendJson(res, 400, { ok: false, error: 'photos' });
    return;
  }
  const article = updateArticle(database(config), slug, draft);
  dropUnused(config, slug, [previous.cover].filter(Boolean), [article.cover].filter(Boolean));
  sendJson(res, 200, { ok: true, article });
}

/**
 * Прячет статью в корзину. Файл обложки не трогает.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {object} config - Конфиг.
 * @param {string} slug - Slug.
 * @returns {void}
 * @sideEffect Пишет `deleted_at`.
 */
function removeArticle(res, config, slug) {
  if (!deleteArticle(database(config), slug)) {
    sendJson(res, 404, { ok: false, error: 'missing' });
    return;
  }
  sendJson(res, 200, { ok: true, article: getArticle(database(config), slug) });
}

/**
 * Принимает один кадр и кладёт его в `_incoming` каталога работ или блога.
 * Поле `bucket=blog` пишет в `sourses/img/blog`, иначе в `sourses/img/works`.
 * @param {import('node:http').IncomingMessage} req - multipart с полем `file` и необязательным `bucket`.
 * @param {import('node:http').ServerResponse} res - Ответ `{ src }`.
 * @param {object} config - Конфиг, `mediaRoot` и `blogRoot`.
 * @returns {Promise<void>}
 * @sideEffect Пишет файл картинки.
 */
async function upload(req, res, config) {
  const declared = Number(req.headers['content-length'] || 0);
  if (declared > MAX_UPLOAD) {
    sendJson(res, 413, { ok: false, error: 'photos' });
    return;
  }
  const type = String(req.headers['content-type'] || '');
  const boundary = boundaryOf(type);
  if (!boundary) {
    sendJson(res, 400, { ok: false, error: 'photos' });
    return;
  }
  let raw;
  try {
    raw = await readBuffer(req, MAX_UPLOAD);
  } catch {
    sendJson(res, 413, { ok: false, error: 'photos' });
    return;
  }
  const parts = parseMultipart(raw, boundary);
  const file = parts.find((part) => part.name === 'file' && part.filename);
  const bucket = parts.find((part) => part.name === 'bucket' && !part.filename)?.body.toString('utf8').trim();
  const ext = file ? detectImage(file.body) : '';
  if (!ext) {
    sendJson(res, 400, { ok: false, error: 'photos' });
    return;
  }
  const store = bucket === 'blog' ? STORES.blog : STORES.works;
  const dir = join(config[store.key], '_incoming');
  mkdirSync(dir, { recursive: true });
  const name = `${randomBytes(8).toString('hex')}.${ext}`;
  writeFileSync(join(dir, name), file.body);
  sendJson(res, 201, { ok: true, src: `${store.prefix}_incoming/${name}` });
}

/**
 * Переносит файл из `_incoming` в папку slug того каталога, откуда пришёл путь.
 * @param {object} config - Конфиг с `mediaRoot` и `blogRoot`.
 * @param {string} src - Путь `/sourses/img/works/...` или `/sourses/img/blog/...`. Пустая строка остаётся пустой.
 * @param {string} slug - Папка записи.
 * @returns {string} Новый публичный путь.
 * @throws {Error} Если файла нет или путь выходит из своего каталога.
 * @sideEffect Переименовывает файл.
 */
function relocate(config, src, slug) {
  if (!src) return '';
  const store = storeFor(src);
  const abs = absFromSrc(config, src);
  if (!store || !abs || !existsSync(abs)) throw new Error('missing file');
  const dir = join(config[store.key], slug);
  mkdirSync(dir, { recursive: true });
  const dest = join(dir, basename(abs));
  if (resolve(abs) !== resolve(dest)) renameSync(abs, dest);
  return `${store.prefix}${slug}/${basename(dest)}`;
}

/**
 * Удаляет файлы записи, которых больше нет, только внутри её папки в том же каталоге.
 * @param {object} config - Конфиг.
 * @param {string} slug - Папка проекта.
 * @param {string[]} previous - Старые пути.
 * @param {string[]} next - Пути, которые остаются.
 * @returns {void}
 * @sideEffect unlink.
 */
function dropUnused(config, slug, previous, next) {
  const keep = new Set(next);
  for (const src of previous) {
    if (keep.has(src)) continue;
    const store = storeFor(src);
    if (!store) continue;
    const folder = join(config[store.key], slug);
    const abs = absFromSrc(config, src);
    if (!abs || !inside(folder, abs)) continue;
    if (existsSync(abs)) unlinkSync(abs);
  }
}

/**
 * Каталог картинки по префиксу публичного пути.
 * @param {string} src - Путь `/sourses/img/...`.
 * @returns {{ prefix: string, key: 'mediaRoot' | 'blogRoot' }|null} Описание каталога или null.
 */
function storeFor(src) {
  if (src.startsWith(STORES.blog.prefix)) return STORES.blog;
  if (src.startsWith(STORES.works.prefix)) return STORES.works;
  return null;
}

/**
 * Превращает публичный путь в абсолютный файл внутри своего каталога.
 * @param {object} config - Конфиг с `mediaRoot` и `blogRoot`.
 * @param {string} src - Путь работ или блога.
 * @returns {string} Абсолютный путь или пустая строка.
 */
function absFromSrc(config, src) {
  const store = storeFor(src);
  if (!store || src.includes('..')) return '';
  const root = config[store.key];
  if (!root) return '';
  const parts = src.slice(store.prefix.length).split('/').filter(Boolean);
  if (parts.some((part) => part === '.' || part === '..')) return '';
  const abs = resolve(root, ...parts);
  if (!inside(root, abs)) return '';
  return abs;
}

/**
 * Проверяет, что файл лежит внутри каталога.
 * @param {string} root - Разрешённый каталог.
 * @param {string} target - Файл.
 * @returns {boolean} true, если target внутри root и не равен ему.
 */
function inside(root, target) {
  const rel = relative(resolve(root), resolve(target));
  return rel !== '' && !rel.startsWith('..') && !rel.includes(`..${sep}`);
}

/**
 * Открывает базу один раз на процесс и кладёт её в конфиг.
 * @param {object} config - Конфиг с `dbPath`. Поле `db` дописывается.
 * @returns {import('node:sqlite').DatabaseSync} База проектов.
 * @sideEffect Создаёт файл базы при первом вызове.
 */
function database(config) {
  if (!config.db) config.db = openDatabase(config.dbPath);
  return config.db;
}

/**
 * Есть ли живая сессия в cookie.
 * @param {import('node:http').IncomingMessage} req - Запрос.
 * @param {object} config - Конфиг с `sessions`.
 * @returns {boolean} true, если токен известен.
 */
function authed(req, config) {
  const token = readCookie(req, COOKIE);
  return Boolean(token) && config.sessions.has(token);
}

/**
 * Достаёт cookie по имени.
 * @param {import('node:http').IncomingMessage} req - Запрос.
 * @param {string} name - Имя cookie.
 * @returns {string} Значение или пустая строка.
 */
function readCookie(req, name) {
  const raw = String(req.headers.cookie || '');
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return '';
}

/**
 * Сравнивает секреты по хешу, чтобы длина пароля не давала ранний выход.
 * @param {string} input - То, что прислали.
 * @param {string} expected - Пароль из окружения.
 * @returns {boolean} true, если совпали.
 */
function sameSecret(input, expected) {
  const left = createHash('sha256').update(input).digest();
  const right = createHash('sha256').update(expected).digest();
  return timingSafeEqual(left, right);
}

/**
 * Лимит попыток входа: 8 за 10 минут с одного IP.
 * @param {object} config - Конфиг. Поле `loginHits` создаётся здесь.
 * @param {string} ip - Адрес.
 * @returns {boolean} true, если лимит уже исчерпан.
 * @sideEffect Пишет метки времени в `config.loginHits`.
 */
function limited(config, ip) {
  if (!config.loginHits) config.loginHits = new Map();
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const prev = (config.loginHits.get(ip) || []).filter((stamp) => now - stamp < windowMs);
  if (prev.length >= 8) {
    config.loginHits.set(ip, prev);
    return true;
  }
  prev.push(now);
  config.loginHits.set(ip, prev);
  return false;
}

/**
 * IP для лимита входа.
 * @param {import('node:http').IncomingMessage} req - Запрос.
 * @returns {string} Адрес, не длиннее 64 символов.
 */
function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = typeof forwarded === 'string' && forwarded.trim() ? forwarded.split(',')[0] : req.socket?.remoteAddress || '';
  return String(raw).trim().slice(0, 64);
}

/**
 * Slug из `/api/admin/projects/:slug`.
 * @param {string} path - Путь запроса.
 * @returns {string} Slug или пустая строка.
 */
function slugFromPath(path) {
  const match = /^\/api\/admin\/projects\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(path);
  return match ? match[1] : '';
}

/**
 * Смотрит, просит ли список корзину: `?deleted=1`.
 * @param {import('node:http').IncomingMessage} req - Запрос.
 * @returns {boolean} true для корзины.
 */
function deletedOnly(req) {
  const raw = req.url || '';
  const q = raw.indexOf('?');
  if (q === -1) return false;
  return new URLSearchParams(raw.slice(q + 1)).get('deleted') === '1';
}

/**
 * Slug из `/api/admin/<kind>/:slug/restore`.
 * @param {string} path - Путь запроса.
 * @param {'projects'|'articles'} kind - Раздел.
 * @returns {string} Slug или пустая строка.
 */
function restoreSlugFromPath(path, kind) {
  const match = new RegExp(`^/api/admin/${kind}/([a-z0-9]+(?:-[a-z0-9]+)*)/restore$`).exec(path);
  return match ? match[1] : '';
}

/**
 * Slug из `/api/admin/articles/:slug`.
 * @param {string} path - Путь запроса.
 * @returns {string} Slug или пустая строка.
 */
function articleSlugFromPath(path) {
  const match = /^\/api\/admin\/articles\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(path);
  return match ? match[1] : '';
}

/**
 * Путь без query.
 * @param {import('node:http').IncomingMessage} req - Запрос.
 * @returns {string} Путь.
 */
function pathname(req) {
  const raw = req.url || '/';
  const end = raw.indexOf('?');
  return end === -1 ? raw : raw.slice(0, end);
}

/**
 * Читает небольшое JSON-тело.
 * @param {import('node:http').IncomingMessage} req - Запрос.
 * @returns {Promise<object|null>} Объект или null, если это не JSON-объект.
 */
async function readJson(req) {
  let raw = '';
  try {
    raw = (await readBuffer(req, MAX_JSON)).toString('utf8');
  } catch {
    return null;
  }
  try {
    const body = JSON.parse(raw);
    return body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

/**
 * Читает тело с потолком размера.
 * @param {import('node:http').IncomingMessage} req - Запрос.
 * @param {number} limit - Максимум байт.
 * @returns {Promise<Buffer>} Тело.
 * @throws {Error} Если тело больше лимита.
 */
function readBuffer(req, limit) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        fail(new Error('too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolveBody(Buffer.concat(chunks));
    });
    req.on('error', (error) => fail(error));
  });
}

/**
 * Достаёт boundary из Content-Type.
 * @param {string} header - Заголовок Content-Type.
 * @returns {string} Boundary или пустая строка.
 */
function boundaryOf(header) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(header);
  return (match?.[1] || match?.[2] || '').trim();
}

/**
 * Режет multipart на части.
 * @param {Buffer} buffer - Тело запроса.
 * @param {string} boundary - Boundary без ведущих дефисов.
 * @returns {{ name: string, filename: string, body: Buffer }[]} Части.
 */
function parseMultipart(buffer, boundary) {
  const sep = Buffer.from(`--${boundary}`);
  const parts = [];
  let start = buffer.indexOf(sep);
  if (start === -1) return parts;
  start += sep.length;
  while (start < buffer.length) {
    if (buffer[start] === 45 && buffer[start + 1] === 45) break;
    if (buffer[start] === 13 && buffer[start + 1] === 10) start += 2;
    const next = buffer.indexOf(sep, start);
    if (next === -1) break;
    let chunk = buffer.subarray(start, next);
    if (chunk.length >= 2 && chunk[chunk.length - 2] === 13 && chunk[chunk.length - 1] === 10) {
      chunk = chunk.subarray(0, chunk.length - 2);
    }
    const headerEnd = chunk.indexOf('\r\n\r\n');
    if (headerEnd !== -1) {
      const headerText = chunk.subarray(0, headerEnd).toString('utf8');
      const name = /name="([^"]+)"/.exec(headerText)?.[1] || '';
      const filename = /filename="([^"]*)"/.exec(headerText)?.[1] || '';
      parts.push({ name, filename, body: chunk.subarray(headerEnd + 4) });
    }
    start = next + sep.length;
  }
  return parts;
}

/**
 * Определяет картинку по сигнатуре, не по имени файла.
 * @param {Buffer} body - Байты файла.
 * @returns {'png'|'jpg'|'webp'|''} Расширение или пустая строка.
 */
function detectImage(body) {
  if (body.length > 8 && body[0] === 0x89 && body[1] === 0x50 && body[2] === 0x4e && body[3] === 0x47) return 'png';
  if (body.length > 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff) return 'jpg';
  if (body.length > 12 && body.toString('ascii', 0, 4) === 'RIFF' && body.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return '';
}

/**
 * Отдаёт статический файл админки без кеша.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {string} filePath - Абсолютный путь.
 * @param {string} type - Content-Type.
 * @returns {void}
 */
function sendFile(res, filePath, type) {
  const body = readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'Content-Length': body.length,
  });
  res.end(body);
}

/**
 * Пишет JSON.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {number} status - HTTP-статус.
 * @param {object} payload - Тело.
 * @returns {void}
 */
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}
