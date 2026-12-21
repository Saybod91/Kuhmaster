const ARROW = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8h12M9 3l5 5-5 5"/></svg>';

/**
 * Подменяет список `[data-max-feed]` последними постами канала MAX.
 * Если `/api/max/posts` недоступен, оставляет карточку, которая уже стоит в вёрстке.
 * @returns {Promise<void>}
 * @sideEffect Меняет содержимое списка блога.
 */
export async function initMaxFeed() {
  const list = document.querySelector('[data-max-feed]');
  if (!list) return;
  let posts = [];
  try {
    const response = await fetch('/api/max/posts');
    if (!response.ok) return;
    const data = await response.json();
    posts = Array.isArray(data?.posts) ? data.posts : [];
  } catch {
    return;
  }
  if (!posts.length) return;
  list.replaceChildren(...posts.map(renderCard));
}

/**
 * Собирает карточку в разметке существующего `.blog-card`.
 * @param {object} post - Пост из `GET /api/max/posts`.
 * @returns {HTMLLIElement} Пункт списка.
 */
function renderCard(post) {
  const item = document.createElement('li');
  const link = document.createElement('a');
  link.className = 'blog-card';
  link.href = post.url;
  link.target = '_blank';
  link.rel = 'noopener';
  const title = document.createElement('h2');
  title.className = 'blog-card__title';
  title.textContent = post.title || '';
  const excerpt = document.createElement('p');
  excerpt.className = 'blog-card__excerpt';
  excerpt.textContent = post.excerpt || '';
  const foot = document.createElement('span');
  foot.className = 'blog-card__foot';
  const time = document.createElement('time');
  const date = formatDate(post.createdAt);
  if (post.createdAt) time.dateTime = post.createdAt.slice(0, 10);
  time.textContent = date;
  const rule = document.createElement('span');
  rule.className = 'blog-card__rule';
  rule.setAttribute('aria-hidden', 'true');
  const go = document.createElement('span');
  go.className = 'blog-card__go';
  go.setAttribute('aria-hidden', 'true');
  go.innerHTML = ARROW;
  foot.append(time, rule, go);
  link.append(title, excerpt, foot);
  item.append(link);
  return item;
}

/**
 * Дата карточки по Москве, как у зашитой статьи блога.
 * @param {string} iso - `createdAt` поста.
 * @returns {string} Например `14 декабря 2026`. Пустая строка, если дата битая.
 */
function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Moscow',
  }).format(date);
}
