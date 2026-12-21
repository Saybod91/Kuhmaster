import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { cleanText } from './lead.js';

/** Категории каталога. `furniture` — страница направления «Корпусная мебель». */
export const CATEGORIES = ['kitchens', 'kids', 'wardrobes', 'bathrooms', 'closets', 'furniture'];

/** Куда выгружать карточку: слайдер «Работы» или сетка «Избранные работы». */
export const PLACEMENTS = ['works', 'featured'];

const SCHEMA = `
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  lead TEXT NOT NULL DEFAULT '',
  cover TEXT NOT NULL DEFAULT '',
  cover_alt TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 0,
  placement TEXT NOT NULL DEFAULT 'works',
  show_on_home INTEGER NOT NULL DEFAULT 0,
  show_on_direction INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS project_specs (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  value TEXT NOT NULL,
  sort INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS project_photos (
  id INTEGER PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  src TEXT NOT NULL,
  alt TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  sort INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS articles (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  lead TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  cover TEXT NOT NULL DEFAULT '',
  cover_alt TEXT NOT NULL DEFAULT '',
  published_on TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;

/**
 * Открывает файл SQLite и создаёт таблицы, если их ещё нет. Старой базе добавляет недостающие колонки.
 * Уже лежащие проекты получают `show_on_home = 1`: раньше карточка предназначалась блокам главной.
 * @param {string} filePath - Путь к файлу базы.
 * @returns {import('node:sqlite').DatabaseSync} Подключение с включёнными foreign keys.
 * @sideEffect Создаёт каталог, файл базы и недостающие колонки.
 */
export function openDatabase(filePath) {
  mkdirSync(dirname(filePath), { recursive: true });
  const db = new DatabaseSync(filePath);
  db.exec(SCHEMA);
  ensureColumn(db, 'projects', 'deleted_at', 'TEXT');
  ensureColumn(db, 'projects', 'placement', "TEXT NOT NULL DEFAULT 'works'");
  ensureColumn(db, 'projects', 'show_on_home', 'INTEGER NOT NULL DEFAULT 1');
  ensureColumn(db, 'projects', 'show_on_direction', 'INTEGER NOT NULL DEFAULT 0');
  ensureColumn(db, 'articles', 'deleted_at', 'TEXT');
  return db;
}

/**
 * Добавляет колонку, если таблица создана старой схемой без неё.
 * @param {import('node:sqlite').DatabaseSync} db - Уже открытая база.
 * @param {'projects'|'articles'} table - Имя таблицы из схемы.
 * @param {string} column - Имя колонки.
 * @param {string} type - SQL-тип, например `TEXT`.
 * @returns {void}
 * @sideEffect ALTER TABLE, если колонки нет.
 */
function ensureColumn(db, table, column, type) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (cols.some((col) => col.name === column)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}

/**
 * Проверяет тело проекта перед записью. Локации нет: название и параметры описывают изделие.
 * @param {unknown} body - JSON из админки.
 * @param {{ requireSlug?: boolean }} [options] - `requireSlug` для обновления, когда slug уже в URL.
 * @returns {{ ok: true, value: object } | { ok: false, error: string }} Поля или код ошибки.
 */
export function validateProject(body, options = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, error: 'bad' };
  const category = CATEGORIES.includes(body.category) ? body.category : '';
  if (!category) return { ok: false, error: 'category' };
  const title = cleanLine(body.title, 160);
  if (!/[A-Za-zА-Яа-яЁё0-9]/.test(title) || title.length < 2) return { ok: false, error: 'title' };

  const specs = normalizeSpecs(body.specs);
  if (!specs) return { ok: false, error: 'specs' };
  const photos = normalizePhotos(body.photos);
  if (!photos) return { ok: false, error: 'photos' };

  const slug = cleanSlug(body.slug);
  if (options.requireSlug && !slug) return { ok: false, error: 'slug' };
  const placement = cleanPlacement(body.placement);
  if (!placement) return { ok: false, error: 'placement' };

  return {
    ok: true,
    value: {
      slug,
      category,
      title,
      lead: cleanText(body.lead, 4000),
      cover: cleanSrc(body.cover),
      coverAlt: cleanLine(body.coverAlt, 200),
      sort: clampSort(body.sort),
      published: body.published === true,
      placement,
      showOnHome: body.showOnHome === true,
      showOnDirection: body.showOnDirection === true,
      specs,
      photos,
    },
  };
}

/**
 * Делает slug из названия: транслит, дефисы, без пробелов.
 * @param {string} title - Уже очищенное название изделия.
 * @returns {string} Slug или `project`, если букв не осталось.
 */
export function slugFromTitle(title) {
  const map = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'i',
    к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
    х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
  };
  const lower = String(title).toLowerCase();
  let out = '';
  for (const char of lower) out += map[char] ?? char;
  const slug = out.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  return slug || 'project';
}

/**
 * Список проектов без кадров. Обычный список без удалённых, корзина — только они, свежие сверху.
 * @param {import('node:sqlite').DatabaseSync} db - База `openDatabase`.
 * @param {{ deleted?: boolean }} [options] - `deleted: true` показывает корзину.
 * @returns {object[]} Краткие карточки для списка админки.
 */
export function listProjects(db, options = {}) {
  const where = options.deleted ? 'deleted_at IS NOT NULL' : 'deleted_at IS NULL';
  const order = options.deleted ? 'deleted_at DESC' : 'sort ASC, title COLLATE NOCASE ASC';
  return db.prepare(`
    SELECT slug, category, title, cover, cover_alt AS coverAlt, sort, published, placement,
           show_on_home AS showOnHome, show_on_direction AS showOnDirection,
           deleted_at AS deletedAt, updated_at AS updatedAt
    FROM projects
    WHERE ${where}
    ORDER BY ${order}
  `).all().map(publicRow);
}

/**
 * Один проект со всеми параметрами и кадрами.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {string} slug - Служебный id.
 * @returns {object|null} Проект или null.
 */
export function getProject(db, slug) {
  const row = db.prepare(`
    SELECT id, slug, category, title, lead, cover, cover_alt AS coverAlt, sort, published, placement,
           show_on_home AS showOnHome, show_on_direction AS showOnDirection,
           deleted_at AS deletedAt, created_at AS createdAt, updated_at AS updatedAt
    FROM projects WHERE slug = ?
  `).get(slug);
  if (!row) return null;
  return hydrate(db, row);
}

/**
 * Создаёт проект. Пустой slug собирается из названия, повтор получает суффикс `-2`.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {object} value - Результат `validateProject`.
 * @returns {object} Сохранённый проект.
 * @sideEffect Пишет в базу.
 */
export function createProject(db, value) {
  const slug = uniqueSlug(db, value.slug || slugFromTitle(value.title));
  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    const inserted = db.prepare(`
      INSERT INTO projects (slug, category, title, lead, cover, cover_alt, sort, published, placement, show_on_home, show_on_direction, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(slug, value.category, value.title, value.lead, value.cover, value.coverAlt, value.sort, value.published ? 1 : 0, value.placement, value.showOnHome ? 1 : 0, value.showOnDirection ? 1 : 0, now, now);
    writeChildren(db, Number(inserted.lastInsertRowid), value);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return getProject(db, slug);
}

/**
 * Заменяет поля, параметры и кадры существующего проекта. Slug не меняется.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {string} slug - Текущий id.
 * @param {object} value - Результат `validateProject`.
 * @returns {object|null} Проект или null, если slug не найден.
 * @sideEffect Пишет в базу.
 */
export function updateProject(db, slug, value) {
  const current = db.prepare('SELECT id FROM projects WHERE slug = ?').get(slug);
  if (!current) return null;
  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE projects
      SET category = ?, title = ?, lead = ?, cover = ?, cover_alt = ?, sort = ?, published = ?, placement = ?,
          show_on_home = ?, show_on_direction = ?, updated_at = ?
      WHERE id = ?
    `).run(value.category, value.title, value.lead, value.cover, value.coverAlt, value.sort, value.published ? 1 : 0, value.placement, value.showOnHome ? 1 : 0, value.showOnDirection ? 1 : 0, now, current.id);
    db.prepare('DELETE FROM project_specs WHERE project_id = ?').run(current.id);
    db.prepare('DELETE FROM project_photos WHERE project_id = ?').run(current.id);
    writeChildren(db, current.id, value);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return getProject(db, slug);
}

/**
 * Прячет проект в корзину. Параметры, кадры и файлы остаются.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {string} slug - Служебный id.
 * @returns {boolean} true, если проект был в рабочем списке.
 * @sideEffect Пишет `deleted_at`.
 */
export function deleteProject(db, slug) {
  const now = new Date().toISOString();
  const result = db.prepare(`
    UPDATE projects SET deleted_at = ?, updated_at = ? WHERE slug = ? AND deleted_at IS NULL
  `).run(now, now, slug);
  return result.changes > 0;
}

/**
 * Возвращает проект из корзины в рабочий список.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {string} slug - Служебный id.
 * @returns {object|null} Проект или null, если в корзине его нет.
 * @sideEffect Снимает `deleted_at`.
 */
export function restoreProject(db, slug) {
  const now = new Date().toISOString();
  const result = db.prepare(`
    UPDATE projects SET deleted_at = NULL, updated_at = ? WHERE slug = ? AND deleted_at IS NOT NULL
  `).run(now, slug);
  if (!result.changes) return null;
  return getProject(db, slug);
}

/**
 * Пишет параметры и кадры проекта в порядке массива.
 * @param {import('node:sqlite').DatabaseSync} db - База внутри транзакции.
 * @param {number} projectId - Id строки `projects`.
 * @param {{ specs: object[], photos: object[] }} value - Уже проверенные списки.
 * @returns {void}
 * @sideEffect INSERT в дочерние таблицы.
 */
function writeChildren(db, projectId, value) {
  const spec = db.prepare('INSERT INTO project_specs (project_id, name, value, sort) VALUES (?, ?, ?, ?)');
  value.specs.forEach((item, index) => spec.run(projectId, item.name, item.value, index));
  const photo = db.prepare('INSERT INTO project_photos (project_id, src, alt, caption, sort) VALUES (?, ?, ?, ?, ?)');
  value.photos.forEach((item, index) => photo.run(projectId, item.src, item.alt, item.caption, index));
}

/**
 * Подбирает свободный slug. Если база уже заняла базовый, добавляет `-2`, `-3`.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {string} base - Желаемый slug.
 * @returns {string} Свободный slug.
 */
export function availableSlug(db, base) {
  return uniqueSlug(db, base);
}

/**
 * Подбирает свободный slug.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {string} base - Желаемый slug.
 * @returns {string} Свободный slug.
 */
function uniqueSlug(db, base) {
  const taken = db.prepare('SELECT 1 FROM projects WHERE slug = ?');
  if (!taken.get(base)) return base;
  for (let n = 2; n < 1000; n += 1) {
    const next = `${base}-${n}`.slice(0, 70);
    if (!taken.get(next)) return next;
  }
  return `${base}-${Date.now()}`;
}

/**
 * Добавляет к строке параметры и кадры.
 * @param {import('node:sqlite').DatabaseSync} db - База.
 * @param {object} row - Строка `projects`.
 * @returns {object} Проект для JSON.
 */
function hydrate(db, row) {
  const specs = db.prepare(`
    SELECT name, value FROM project_specs WHERE project_id = ? ORDER BY sort ASC, id ASC
  `).all(row.id);
  const photos = db.prepare(`
    SELECT src, alt, caption FROM project_photos WHERE project_id = ? ORDER BY sort ASC, id ASC
  `).all(row.id);
  return publicRow({ ...row, specs, photos });
}

/**
 * Отдаёт проект наружу без внутреннего id.
 * @param {object} row - Строка базы.
 * @returns {object} JSON-проект. Флаги показа становятся boolean.
 */
function publicRow(row) {
  const { id, ...rest } = row;
  return {
    ...rest,
    published: Boolean(rest.published),
    showOnHome: Boolean(rest.showOnHome),
    showOnDirection: Boolean(rest.showOnDirection),
  };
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
 * Путь картинки только внутри каталога работ.
 * @param {unknown} value - Поле `src` или `cover`.
 * @returns {string} Путь `/sourses/img/works/...` или пустая строка.
 */
function cleanSrc(value) {
  const text = cleanLine(value, 300);
  if (!text.startsWith('/sourses/img/works/')) return '';
  if (text.includes('..') || text.includes('\\') || text.includes('://')) return '';
  return text;
}

/**
 * Нормализует параметры. Пустые строки выбрасывает. Мусор в элементе — ошибка.
 * @param {unknown} value - Массив пар.
 * @returns {{name: string, value: string}[]|null} Список или null.
 */
function normalizeSpecs(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 40) return null;
  const specs = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') return null;
    const name = cleanLine(item.name, 80);
    const specValue = cleanLine(item.value, 500);
    if (!name && !specValue) continue;
    if (!name || !specValue) return null;
    specs.push({ name, value: specValue });
  }
  return specs;
}

/**
 * Нормализует кадры. У кадра обязан быть путь картинки.
 * @param {unknown} value - Массив кадров.
 * @returns {{src: string, alt: string, caption: string}[]|null} Список или null.
 */
function normalizePhotos(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 24) return null;
  const photos = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') return null;
    const src = cleanSrc(item.src);
    const alt = cleanLine(item.alt, 200);
    const caption = cleanLine(item.caption, 200);
    if (!src && !alt && !caption) continue;
    if (!src) return null;
    photos.push({ src, alt, caption });
  }
  return photos;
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

/**
 * Блок карточки. Пустое поле значит «Работы». Чужое значение отклоняется.
 * @param {unknown} value - Поле `placement`.
 * @returns {'works'|'featured'|null} Ключ блока или null.
 */
function cleanPlacement(value) {
  if (value == null || value === '') return 'works';
  return PLACEMENTS.includes(value) ? value : null;
}

/**
 * Порядок в категории, целое в разумных пределах.
 * @param {unknown} value - Поле sort.
 * @returns {number} Число от -9999 до 9999.
 */
function clampSort(value) {
  const number = Number(value);
  if (!Number.isInteger(number)) return 0;
  return Math.min(9999, Math.max(-9999, number));
}
