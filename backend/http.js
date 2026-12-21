import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pushLead as amoPushLead } from './amocrm.js';
import { handleAdmin } from './admin.js';
import { loadMaxPosts } from './max.js';
import { cleanText, sanitizeSubdomain, validateLead } from './lead.js';

const BODY_LIMIT = 8192;

/**
 * Читает `.env` в `process.env`, не затирая переменные, которые уже заданы.
 * Нет файла — ничего не делает.
 * @param {string} [filePath] - Абсолютный или относительный путь. По умолчанию `.env` в cwd.
 * @returns {void}
 * @sideEffect Пишет в `process.env`.
 */
export function loadDotEnv(filePath = join(process.cwd(), '.env')) {
  let raw = '';
  try {
    raw = readFileSync(filePath, 'utf8');
  } catch {
    return;
  }

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    if (process.env[key] !== undefined) continue;
    let value = trimmed.slice(eq + 1).trim();
    const quoted = (value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"));
    if (quoted) value = value.slice(1, -1);
    process.env[key] = value;
  }
}

/**
 * Собирает конфиг приёма заявок из окружения и опций теста.
 * @param {{ env?: Record<string, string|undefined>, rateLimit?: number, rateWindowMs?: number, hits?: Map<string, number[]>, pushLead?: Function, fetchImpl?: Function }} [options] - Перекрытия. `env` перекрывает `process.env` только внутри этого объекта.
 * @returns {object} Конфиг сервера. Секреты остаются в нём и наружу в JSON не отдаются.
 */
export function resolveConfig(options = {}) {
  const env = { ...process.env, ...options.env };
  return {
    dryRun: isFlag(env.AMO_DRY_RUN),
    subdomain: sanitizeSubdomain(env.AMO_SUBDOMAIN),
    token: cleanText(env.AMO_ACCESS_TOKEN, 4000),
    pipelineId: positiveInt(env.AMO_PIPELINE_ID),
    statusId: positiveInt(env.AMO_STATUS_ID),
    responsibleUserId: positiveInt(env.AMO_RESPONSIBLE_USER_ID),
    port: positiveInt(env.LEAD_PORT) || 8787,
    host: cleanText(env.LEAD_HOST, 200) || '127.0.0.1',
    allowedOrigins: String(env.LEAD_ALLOWED_ORIGINS || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
    rateLimit: options.rateLimit ?? 8,
    rateWindowMs: options.rateWindowMs ?? 10 * 60 * 1000,
    hits: options.hits ?? new Map(),
    pushLead: options.pushLead,
    fetchImpl: options.fetchImpl,
    adminPassword: String(env.ADMIN_PASSWORD ?? ''),
    dbPath: options.dbPath || join(process.cwd(), 'backend', 'data', 'kuhmaster.sqlite'),
    mediaRoot: options.mediaRoot || join(process.cwd(), 'sourses', 'img', 'works'),
    blogRoot: options.blogRoot || join(process.cwd(), 'sourses', 'img', 'blog'),
    sessions: options.sessions ?? new Map(),
    maxFeedUrl: options.maxFeedUrl || 'https://max.ru/id742200089131_biz/__data.json',
    maxCache: options.maxCache ?? { at: 0, posts: null },
  };
}

/**
 * Режим интеграции для `/api/health` и лога старта.
 * @param {{ dryRun: boolean, subdomain: string, token: string }} config - Конфиг `resolveConfig`.
 * @returns {'dry-run'|'live'|'unconfigured'} `dry-run` не ходит в amo, `live` ходит, `unconfigured` отвечает 503.
 */
export function integrationMode(config) {
  if (config.dryRun) return 'dry-run';
  if (config.subdomain && config.token) return 'live';
  return 'unconfigured';
}

/**
 * Поднимает HTTP-сервер заявок. Слушать порт должен вызывающий код.
 * @param {Parameters<typeof resolveConfig>[0]} [options] - Опции `resolveConfig`.
 * @returns {import('node:http').Server & { context: object }} Сервер с полем `context`.
 * @sideEffect При входящих запросах пишет лог и может вызвать amoCRM.
 */
export function createLeadServer(options) {
  const config = resolveConfig(options);
  const server = createServer((req, res) => {
    route(req, res, config).catch((error) => {
      console.error('[lead]', error);
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'unavailable' });
    });
  });
  server.context = config;
  return server;
}

/**
 * Вешает `/api/lead` и `/api/health` на middleware Vite (Connect).
 * @param {{ use: Function }} middlewares - `server.middlewares` Vite.
 * @param {Parameters<typeof resolveConfig>[0]} [options] - Опции `resolveConfig`.
 * @returns {void}
 * @sideEffect Регистрирует обработчик и пишет режим в консоль.
 */
export function attachLeadApi(middlewares, options) {
  const config = resolveConfig(options);
  console.log(`[lead] /api mode=${integrationMode(config)}`);
  middlewares.use((req, res, next) => {
    const path = pathname(req);
    const admin = path === '/admin' || path.startsWith('/admin/') || path.startsWith('/api/admin');
    if (path !== '/api/lead' && path !== '/api/health' && path !== '/api/max/posts' && !admin) {
      next();
      return;
    }
    route(req, res, config).catch((error) => {
      console.error('[lead]', error);
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'unavailable' });
    });
  });
}

/**
 * Отправляет админку на свои пути, остальное — в приём заявок.
 * @param {import('node:http').IncomingMessage} req - Запрос.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {object} config - Конфиг `resolveConfig`.
 * @returns {Promise<void>}
 */
async function route(req, res, config) {
  const path = pathname(req);
  if (path === '/admin' || path.startsWith('/admin/') || path.startsWith('/api/admin')) {
    await handleAdmin(req, res, config);
    return;
  }
  await handleRequest(req, res, config);
}

/**
 * Отдаёт до 10 последних постов канала. При сбое MAX и живом кеше отдаёт кеш.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {object} config - Конфиг с `maxFeedUrl` и `maxCache`.
 * @returns {Promise<void>}
 * @sideEffect Может сходить в MAX и обновить кеш.
 */
async function sendMaxPosts(res, config) {
  try {
    const posts = await loadMaxPosts(config);
    sendJson(res, 200, { ok: true, posts });
  } catch (error) {
    if (config.maxCache?.posts?.length) {
      sendJson(res, 200, { ok: true, stale: true, posts: config.maxCache.posts });
      return;
    }
    console.error('[max]', error instanceof Error ? error.message : error);
    sendJson(res, 502, { ok: false, error: 'max' });
  }
}

/**
 * Разбирает `/api/health`, `/api/max/posts` и `/api/lead`.
 * @param {import('node:http').IncomingMessage} req - Входящий запрос.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {object} config - Конфиг `resolveConfig`.
 * @returns {Promise<void>}
 */
async function handleRequest(req, res, config) {
  const path = pathname(req);
  if (path === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, mode: integrationMode(config) });
    return;
  }
  if (path === '/api/max/posts' && req.method === 'GET') {
    await sendMaxPosts(res, config);
    return;
  }
  if (path !== '/api/lead') {
    sendJson(res, 404, { ok: false, error: 'unavailable' });
    return;
  }
  if (req.method === 'OPTIONS') {
    applyCors(req, res, config);
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'unavailable' });
    return;
  }

  applyCors(req, res, config);
  const ip = clientIp(req);
  if (hitLimit(config, ip)) {
    sendJson(res, 429, { ok: false, error: 'rate' });
    return;
  }
  if (!originAllowed(req, config)) {
    sendJson(res, 403, { ok: false, error: 'unavailable' });
    return;
  }

  const declared = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(declared) && declared > BODY_LIMIT) {
    sendJson(res, 413, { ok: false, error: 'unavailable' });
    return;
  }

  let raw = '';
  try {
    raw = await readBody(req, BODY_LIMIT);
  } catch (error) {
    const status = error.code === 'too-large' ? 413 : 400;
    sendJson(res, status, { ok: false, error: 'unavailable' });
    return;
  }

  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    sendJson(res, 400, { ok: false, error: 'bad' });
    return;
  }

  if (isHoneypot(body)) {
    console.log('[lead] honeypot');
    sendJson(res, 200, { ok: true });
    return;
  }

  const checked = validateLead(body);
  if (!checked.ok) {
    sendJson(res, 400, { ok: false, error: checked.error });
    return;
  }

  checked.lead.ip = ip;
  try {
    await deliver(config, checked.lead);
    sendJson(res, 200, { ok: true });
  } catch (error) {
    if (error?.detail) console.error('[lead] amo', error.status || '', error.detail);
    else console.error('[lead]', error?.message || error);
    if (!res.headersSent) sendJson(res, 503, { ok: false, error: 'unavailable' });
  }
}

/**
 * Отправляет заявку в amo или только пишет лог в режиме dry-run.
 * @param {object} config - Конфиг интеграции.
 * @param {Record<string, unknown>} lead - Проверенная заявка.
 * @returns {Promise<void>}
 * @throws {Error} `code: 'unavailable'`, если токена нет или amo отклонил запрос.
 * @sideEffect Создаёт сделку в amoCRM либо строку в stdout.
 */
async function deliver(config, lead) {
  const mode = integrationMode(config);
  const tail = String(lead.phone).slice(-4);
  if (mode === 'dry-run') {
    console.log(`[lead] dry-run ${lead.source} ****${tail}`);
    return;
  }
  if (mode === 'unconfigured') {
    const error = new Error('amo не настроен');
    error.code = 'unavailable';
    throw error;
  }
  const push = config.pushLead ?? amoPushLead;
  const result = await push(config, lead);
  console.log(`[lead] ${lead.source} ****${tail} → ${result?.id ?? '?'}`);
}

/**
 * Ловушка для ботов, которые заполняют все поля. Живая форма оставляет его пустым.
 * @param {unknown} body - JSON тела.
 * @returns {boolean} true, если скрытое поле `kuh_hp` непустое.
 */
function isHoneypot(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  return cleanText(body.kuh_hp, 200).length > 0;
}

/**
 * Скользящее окно заявок с одного IP.
 * @param {{ hits: Map<string, number[]>, rateLimit: number, rateWindowMs: number }} config - Счётчики живут в конфиге процесса.
 * @param {string} ip - Адрес клиента.
 * @returns {boolean} true, если лимит уже исчерпан и эту заявку надо отклонить.
 * @sideEffect Дописывает метку времени в `config.hits`.
 */
function hitLimit(config, ip) {
  const now = Date.now();
  const prev = (config.hits.get(ip) || []).filter((stamp) => now - stamp < config.rateWindowMs);
  if (prev.length >= config.rateLimit) {
    config.hits.set(ip, prev);
    return true;
  }
  prev.push(now);
  config.hits.set(ip, prev);
  if (config.hits.size > 10000) config.hits.clear();
  return false;
}

/**
 * IP клиента. Если прокси прислал `X-Forwarded-For`, берётся первый адрес.
 * Сервер слушает localhost, поэтому заголовок выставляет свой nginx.
 * @param {import('node:http').IncomingMessage} req - Запрос.
 * @returns {string} Адрес для лимита и примечания, не длиннее 64 символов.
 */
function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return cleanText(forwarded.split(',')[0], 64);
  }
  return cleanText(req.socket?.remoteAddress || '', 64);
}

/**
 * Пускает запрос без Origin, с тем же host, с localhost или из `LEAD_ALLOWED_ORIGINS`.
 * @param {import('node:http').IncomingMessage} req - Запрос.
 * @param {{ allowedOrigins: string[] }} config - Список дополнительных Origin.
 * @returns {boolean} true, если форму с этого Origin можно принять.
 */
function originAllowed(req, config) {
  const origin = req.headers.origin;
  if (!origin || typeof origin !== 'string') return true;
  let url;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  const host = req.headers.host;
  if (host && url.host === host) return true;
  if (config.allowedOrigins.includes(origin)) return true;
  return url.hostname === 'localhost' || url.hostname === '127.0.0.1';
}

/**
 * Для отдельного Origin из конфига отдаёт CORS-заголовки. Тот же сайт их не требует.
 * @param {import('node:http').IncomingMessage} req - Запрос.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {{ allowedOrigins: string[] }} config - Разрешённые Origin.
 * @returns {void}
 * @sideEffect Ставит заголовки ответа.
 */
function applyCors(req, res, config) {
  const origin = req.headers.origin;
  if (typeof origin !== 'string' || !config.allowedOrigins.includes(origin)) return;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
}

/**
 * Путь запроса без query.
 * @param {import('node:http').IncomingMessage} req - Запрос.
 * @returns {string} Например `/api/lead`.
 */
function pathname(req) {
  const raw = req.url || '/';
  const end = raw.indexOf('?');
  return end === -1 ? raw : raw.slice(0, end);
}

/**
 * Читает тело запроса с жёстким потолком размера.
 * @param {import('node:http').IncomingMessage} req - Запрос.
 * @param {number} limit - Максимум байт.
 * @returns {Promise<string>} Тело в UTF-8.
 * @throws {Error} `code: 'too-large'`, если тело больше лимита.
 */
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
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
        const error = new Error('too large');
        error.code = 'too-large';
        fail(error);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', (error) => fail(error));
  });
}

/**
 * Пишет JSON и закрывает ответ.
 * @param {import('node:http').ServerResponse} res - Ответ.
 * @param {number} status - HTTP-статус.
 * @param {object} payload - Тело. Без токена и id сделки.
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

/**
 * Булево из `.env`: `1`, `true`, `yes`, `on`.
 * @param {unknown} value - Строка окружения.
 * @returns {boolean} true только для перечисленных значений.
 */
function isFlag(value) {
  return ['1', 'true', 'yes', 'on'].includes(String(value ?? '').trim().toLowerCase());
}

/**
 * Положительное целое из `.env` (id воронки, порт).
 * @param {unknown} value - Строка окружения.
 * @returns {number|undefined} Число или `undefined`, если строка пустая или мусор.
 */
function positiveInt(value) {
  if (value == null || String(value).trim() === '') return undefined;
  const text = String(value).trim();
  if (!/^[1-9]\d{0,15}$/.test(text)) return undefined;
  const number = Number(text);
  if (!Number.isSafeInteger(number)) return undefined;
  return number;
}
