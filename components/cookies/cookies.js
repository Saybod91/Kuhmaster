const STORAGE_KEY = 'kuhmaster-cookie-consent';

/**
 * Читает сохранённый выбор cookie: `all` или `necessary`.
 * @returns {'all'|'necessary'|null} Выбор или `null`, если ещё не спрашивали.
 */
function readChoice() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data.choice === 'all' || data.choice === 'necessary' ? data.choice : null;
  } catch {
    return null;
  }
}

/**
 * Пишет выбор в `localStorage`.
 * @param {'all'|'necessary'} choice - Полное согласие или только необходимые cookie.
 * @returns {void}
 */
function writeChoice(choice) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ choice, at: Date.now() }));
}

/**
 * Подключает или отключает iframe Яндекса по согласию.
 * @param {'all'|'necessary'|null} choice - Текущий выбор. `null` — ничего не грузить.
 * @returns {void}
 */
function applyEmbeds(choice) {
  document.querySelectorAll('[data-cookie-embed]').forEach((wrap) => {
    const frame = wrap.querySelector('iframe[data-cookie-src]');
    const fallback = wrap.querySelector('.cookie-embed');
    const allow = choice === 'all';
    if (frame instanceof HTMLIFrameElement) {
      const src = frame.dataset.cookieSrc || '';
      if (allow && src && frame.getAttribute('src') !== src) frame.src = src;
      if (!allow && frame.getAttribute('src')) frame.removeAttribute('src');
    }
    if (fallback instanceof HTMLElement) fallback.hidden = allow;
  });
}

/**
 * Прячет или показывает нижний баннер.
 * @param {HTMLElement} banner - Корневой `[data-cookie-banner]`.
 * @param {boolean} visible - Показать баннер.
 * @returns {void}
 */
function setBanner(banner, visible) {
  banner.hidden = !visible;
}

/**
 * Сохраняет выбор, обновляет виджеты и закрывает баннер.
 * @param {HTMLElement} banner - Баннер.
 * @param {'all'|'necessary'} choice - Выбор посетителя.
 * @returns {void}
 */
function choose(banner, choice) {
  writeChoice(choice);
  applyEmbeds(choice);
  setBanner(banner, false);
}

/**
 * Вешает баннер cookie, заглушки Яндекса и кнопку «Настройки cookie» в подвале.
 * @param {ParentNode} [scope=document] - Где искать баннер.
 * @returns {void}
 */
export function initCookies(scope = document) {
  const banner = scope.querySelector('[data-cookie-banner]');
  if (!(banner instanceof HTMLElement)) return;

  const saved = readChoice();
  applyEmbeds(saved);
  setBanner(banner, saved === null);

  banner.querySelector('[data-cookie-all]')?.addEventListener('click', () => choose(banner, 'all'));
  banner.querySelector('[data-cookie-necessary]')?.addEventListener('click', () => choose(banner, 'necessary'));

  scope.querySelectorAll('[data-cookie-open]').forEach((btn) => {
    btn.addEventListener('click', () => setBanner(banner, true));
  });

  scope.querySelectorAll('[data-cookie-allow]').forEach((btn) => {
    btn.addEventListener('click', () => choose(banner, 'all'));
  });
}
