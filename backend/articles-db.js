import { cleanText } from './lead.js';
import { slugFromTitle } from './projects-db.js';

const BLOG_PREFIX = '/sourses/img/blog/';

/**
 * Проверяет статью перед записью. Тело хранится как текст: пустая строка делит абзацы, строка с `## ` — заголовок раздела.
 * @param {unknown} body - JSON из админки.
 * @param {{ requireSlug?: boolean }} [options] - `requireSlug` для обновления, когда slug уже в URL.
 * @returns {{ ok: true, value: object } | { ok: false, error: string }} Поля или код ошибки.
 * @example
 * validateArticle({ title: 'Глубина полки', body: '## Полка\n\n250–300 мм.', publishedOn: '2026-11-17' });
 */
export function validateArticle(body, options = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'bad' };
  const title = cleanLine(body.title, 180);
  if (!/[A-Za-zА-Яа-яЁё0-9]/.test(title) || title.length < 2) return { ok: false, error: 'title' };
  const publishedOn = cleanDate(body.publishedOn);
  if (publishedOn === null) return { ok: false, error: 'date' };
  const cover = cleanCover(body.cover);
  if (cover === null) return { ok: false, error: 'photos' };
  const slug = cleanSlug(body.slug);
  if (options.requireSlug && !slug) return { ok: false, error: 'slug' };
  return {
    ok: true,
    value: {
      slug,
      title,
      lead: cleanLine(body.lead, 2000),
      body: cleanBody(body.body, 40000),
      cover,
      coverAlt: cleanLine(body.coverAlt, 200),
      publishedOn: publishedOn || todayUtc(),
      published: body.published === true,
    },
  };
}

/**
 * Список статей без текста. Обычный список без удалённых, корзина — только они.
 * @param {import('node:sqlite').DatabaseSync} db - База `openDatabase`.
 * @param {{ deleted?: boolean }} [options] - `deleted: true` показывает корзину.
 * @returns {object[]} Карточки для списка админки.
 */
export function listArticles(db, options = {}) {
  const where = options.deleted ? 'deleted_at IS NOT NULL' : 'deleted_at IS NULL';
  const order = options.deleted ? 'deleted_at DESC' : 'published_on DESC, title COLLATE NOCASE ASC';
  return db.prepare(`
    SELECT slug, title, published_on AS publishedOn, published, deleted_at AS deletedAt, updated_at AS updatedAt
    FROM articles
    WHERE ${where}
    ORDER BY ${order}
  `).all().map(publicRow);
}

/**
 * Одна статья целиком.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {string} slug - Служебный id.
 * @returns {object|null} Статья или null.
 */
export function getArticle(db, slug) {
  const row = db.prepare(`
    SELECT id, slug, title, lead, body, cover, cover_alt AS coverAlt, published_on AS publishedOn,
           published, deleted_at AS deletedAt, created_at AS createdAt, updated_at AS updatedAt
    FROM articles WHERE slug = ?
  `).get(slug);
  if (!row) return null;
  return publicRow(row);
}

/**
 * Создаёт статью. Пустой slug собирается из названия, повтор получает суффикс `-2`.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {object} value - Результат `validateArticle`.
 * @returns {object} Сохранённая статья.
 * @sideEffect Пишет в базу.
 */
export function createArticle(db, value) {
  const slug = uniqueSlug(db, value.slug || slugFromTitle(value.title));
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO articles (slug, title, lead, body, cover, cover_alt, published_on, published, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    slug,
    value.title,
    value.lead,
    value.body,
    value.cover,
    value.coverAlt,
    value.publishedOn,
    value.published ? 1 : 0,
    now,
    now,
  );
  return getArticle(db, slug);
}

/**
 * Заменяет поля существующей статьи. Slug не меняется.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {string} slug - Текущий id.
 * @param {object} value - Результат `validateArticle`.
 * @returns {object|null} Статья или null, если slug не найден.
 * @sideEffect Пишет в базу.
 */
export function updateArticle(db, slug, value) {
  const current = db.prepare('SELECT id FROM articles WHERE slug = ?').get(slug);
  if (!current) return null;
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE articles
    SET title = ?, lead = ?, body = ?, cover = ?, cover_alt = ?, published_on = ?, published = ?, updated_at = ?
    WHERE id = ?
  `).run(
    value.title,
    value.lead,
    value.body,
    value.cover,
    value.coverAlt,
    value.publishedOn,
    value.published ? 1 : 0,
    now,
    current.id,
  );
  return getArticle(db, slug);
}

/**
 * Прячет статью в корзину. Текст и обложка остаются.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {string} slug - Служебный id.
 * @returns {boolean} true, если статья была в рабочем списке.
 * @sideEffect Пишет `deleted_at`.
 */
export function deleteArticle(db, slug) {
  const now = new Date().toISOString();
  const result = db.prepare(`
    UPDATE articles SET deleted_at = ?, updated_at = ? WHERE slug = ? AND deleted_at IS NULL
  `).run(now, now, slug);
  return result.changes > 0;
}

/**
 * Возвращает статью из корзины в рабочий список.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {string} slug - Служебный id.
 * @returns {object|null} Статья или null, если в корзине её нет.
 * @sideEffect Снимает `deleted_at`.
 */
export function restoreArticle(db, slug) {
  const now = new Date().toISOString();
  const result = db.prepare(`
    UPDATE articles SET deleted_at = NULL, updated_at = ? WHERE slug = ? AND deleted_at IS NOT NULL
  `).run(now, slug);
  if (!result.changes) return null;
  return getArticle(db, slug);
}

/**
 * Подбирает свободный slug статьи.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {string} base - Желаемый slug.
 * @returns {string} Свободный slug.
 */
export function availableArticleSlug(db, base) {
  return uniqueSlug(db, base);
}

/**
 * Подбирает свободный slug среди статей.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {string} base - Желаемый slug.
 * @returns {string} Свободный slug.
 */
function uniqueSlug(db, base) {
  const taken = db.prepare('SELECT 1 FROM articles WHERE slug = ?');
  if (!taken.get(base)) return base;
  for (let n = 2; n < 1000; n += 1) {
    const next = `${base}-${n}`.slice(0, 70);
    if (!taken.get(next)) return next;
  }
  return `${base}-${Date.now()}`;
}

/**
 * Отдаёт статью наружу без внутреннего id.
 * @param {object} row - Строка базы.
 * @returns {object} JSON-статья. `published` становится boolean.
 */
function publicRow(row) {
  const { id, ...rest } = row;
  return { ...rest, published: Boolean(rest.published) };
}

/**
 * Оставляет одну строку без переводов и управляющих символов.
 * @param {unknown} value - Поле формы.
 * @param {number} max - Максимальная длина.
 * @returns {string} Очищенная строка.
 */
function cleanLine(value, max) {
  return cleanText(value, max).replace(/\s+/g, ' ').trim();
}

/**
 * Оставляет текст статьи с переводами строк. Остальные управляющие символы вырезает.
 * @param {unknown} value - Поле `body`.
 * @param {number} max - Максимальная длина.
 * @returns {string} Текст.
 */
function cleanBody(value, max) {
  if (value == null) return '';
  return String(value)
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);
}

/**
 * Дата карточки `ГГГГ-ММ-ДД` либо пустая строка. Мусор — null.
 * @param {unknown} value - Поле даты.
 * @returns {string|null} Дата, пустая строка или null.
 */
function cleanDate(value) {
  const text = cleanLine(value, 10);
  if (!text) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const [year, month, day] = text.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return text;
}

/**
 * Сегодняшняя дата UTC для карточки, если поле даты пустое.
 * @returns {string} `ГГГГ-ММ-ДД`.
 */
function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Путь обложки только внутри каталога блога.
 * @param {unknown} value - Поле `cover`.
 * @returns {string|null} Путь, пустая строка или null, если путь чужой.
 */
function cleanCover(value) {
  const text = cleanLine(value, 300);
  if (!text) return '';
  if (!text.startsWith(BLOG_PREFIX)) return null;
  if (text.includes('..') || text.includes('\\') || text.includes('://')) return null;
  return text;
}

/**
 * Оставляет slug из латиницы, цифр и дефиса.
 * @param {unknown} value - Поле slug.
 * @returns {string} Slug или пустая строка.
 */
function cleanSlug(value) {
  const text = cleanLine(value, 70).toLowerCase();
  if (!text) return '';
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(text)) return '';
  return text;
}
