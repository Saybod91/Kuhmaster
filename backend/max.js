const FEED_URL = 'https://max.ru/id742200089131_biz/__data.json';
const CACHE_MS = 5 * 60 * 1000;

/**
 * Достаёт до 10 последних постов из JSON публичной страницы канала MAX.
 * Формат — плоский массив SvelteKit: числа в объектах являются индексами этого массива.
 * @param {unknown} payload - Тело `https://max.ru/<канал>/__data.json`.
 * @returns {object[]} Посты с текстом, ссылкой и фото. Пустой массив, если формат чужой.
 */
export function parseMaxPage(payload) {
  const data = payload?.nodes?.find((node) => node && node.type === 'data' && Array.isArray(node.data))?.data;
  if (!data) return [];
  const root = data.find((item) => item && typeof item === 'object' && !Array.isArray(item) && 'posts' in item);
  if (!root) return [];
  const posts = resolve(data, root.posts);
  if (!Array.isArray(posts)) return [];
  return posts.map(toPost).filter(Boolean).slice(0, 10);
}

/**
 * Забирает ленту канала. Удачный ответ держит в `config.maxCache` пять минут.
 * @param {object} config - Конфиг сервера: `fetchImpl`, `maxFeedUrl`, `maxCache`.
 * @returns {Promise<object[]>} Текущие посты.
 * @throws {Error} Если MAX не ответил и живого кеша нет.
 * @sideEffect Пишет `config.maxCache` и ходит в сеть, когда кеш протух.
 */
export async function loadMaxPosts(config) {
  const cache = config.maxCache || (config.maxCache = { at: 0, posts: null });
  if (cache.posts && Date.now() - cache.at < CACHE_MS) return cache.posts;
  const fetchImpl = config.fetchImpl || fetch;
  const response = await fetchImpl(config.maxFeedUrl || FEED_URL, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`max ${response.status}`);
  const posts = parseMaxPage(await response.json());
  if (!posts.length) throw new Error('max empty');
  cache.at = Date.now();
  cache.posts = posts;
  return posts;
}

/**
 * Раскрывает индекс SvelteKit в значение. Число внутри объекта или массива — ссылка на элемент `data`.
 * @param {unknown[]} data - Плоский массив страницы.
 * @param {unknown} value - Индекс или уже готовое значение.
 * @param {number} [depth=0] - Глубина, чтобы оборвать цикл.
 * @returns {unknown} Строка, число, массив или объект.
 */
function resolve(data, value, depth = 0) {
  if (depth > 12 || typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value >= data.length) {
    return value;
  }
  const next = data[value];
  if (next == null || typeof next !== 'object') return next;
  if (Array.isArray(next)) return next.map((item) => resolve(data, item, depth + 1));
  const out = {};
  for (const [key, item] of Object.entries(next)) out[key] = resolve(data, item, depth + 1);
  return out;
}

/**
 * Собирает пост для API. Без текста или ссылки на max.ru пост выбрасывается.
 * @param {object} raw - Уже раскрытый объект поста.
 * @returns {object|null} Карточка ленты или null.
 */
function toPost(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const text = cleanPost(raw.text);
  const url = typeof raw.link === 'string' && raw.link.startsWith('https://max.ru/') ? raw.link : '';
  const photos = (Array.isArray(raw.attachment) ? raw.attachment : [])
    .filter((item) => item && item.attachmentType === 'PHOTO' && typeof item.url === 'string' && item.url.startsWith('https://'))
    .map((item) => ({
      url: item.url,
      width: Number.isFinite(item.width) ? item.width : 0,
      height: Number.isFinite(item.height) ? item.height : 0,
    }));
  if (!url || (!text && !photos.length)) return null;
  const parts = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  return {
    id: String(raw.id ?? ''),
    url,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
    text,
    title: (parts[0] || 'Фото').slice(0, 180),
    excerpt: parts.slice(1).join(' ').slice(0, 280),
    photos,
  };
}

/**
 * Оставляет текст поста: переводы строк живы, прочие управляющие символы вырезаны.
 * @param {unknown} value - Поле `text`.
 * @returns {string} Текст не длиннее 8000 символов.
 */
function cleanPost(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B\uFEFF]/g, '').trim().slice(0, 8000);
}
