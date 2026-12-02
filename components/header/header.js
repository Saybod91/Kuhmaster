const COMPACT_AFTER = 8;

/**
 * Собирает пункты меню с живыми якорями.
 * @param {HTMLElement} header - Корневой `.header`.
 * @returns {{link: HTMLAnchorElement, section: HTMLElement}[]} Пары ссылка/секция.
 */
function spyEntries(header) {
  return [...header.querySelectorAll('.header__nav a[href^="#"]')]
    .map((link) => {
      const href = link.getAttribute('href');
      if (!href || href === '#') return null;
      const section = document.getElementById(href.slice(1));
      return section instanceof HTMLElement && link instanceof HTMLAnchorElement
        ? { link, section }
        : null;
    })
    .filter(Boolean);
}

/**
 * Подсвечивает пункт, чья секция пересекла линию под шапкой.
 * @param {{link: HTMLAnchorElement, section: HTMLElement}[]} entries - Пары ссылка/секция.
 * @returns {void}
 */
function updateSpy(entries) {
  if (!entries.length) return;
  const line = window.innerHeight * 0.32;
  const ordered = [...entries].sort((a, b) => a.section.offsetTop - b.section.offsetTop);
  let current = ordered[0];
  ordered.forEach((item) => {
    if (item.section.getBoundingClientRect().top <= line) current = item;
  });
  entries.forEach((item) => {
    item.link.classList.toggle('is-active', item === current);
  });
}

/**
 * Сжимает шапку, двигает прогресс и обновляет активный пункт.
 * @param {HTMLElement} header - Корневой `.header`.
 * @param {{link: HTMLAnchorElement, section: HTMLElement}[]} entries - Пары для spy.
 * @returns {void}
 */
function onScroll(header, entries) {
  const y = window.scrollY;
  header.classList.toggle('is-compact', y > COMPACT_AFTER);

  const progress = header.querySelector('[data-header-progress]');
  if (progress instanceof HTMLElement) {
    const doc = document.documentElement;
    const max = Math.max(1, doc.scrollHeight - window.innerHeight);
    progress.style.transform = `scaleX(${Math.min(1, y / max)})`;
  }

  updateSpy(entries);
}

/**
 * Синхронизирует `aria-expanded` бургера с чекбоксом меню.
 * @param {HTMLInputElement} toggle - Скрытый чекбокс `#nav-toggle`.
 * @param {HTMLElement} burger - Лейбл-бургер.
 * @returns {void}
 */
function syncBurger(toggle, burger) {
  burger.setAttribute('aria-expanded', String(toggle.checked));
  document.body.classList.toggle('is-nav-open', toggle.checked);
}

/**
 * Закрывает мобильное меню.
 * @param {HTMLInputElement} toggle - Скрытый чекбокс `#nav-toggle`.
 * @returns {void}
 */
function closeMenu(toggle) {
  if (toggle.checked) toggle.checked = false;
  toggle.dispatchEvent(new Event('change', { bubbles: true }));
}

/**
 * Навешивает закрытие меню по ссылке, Escape и клику снаружи.
 * @param {HTMLElement} header - Корневой `.header`.
 * @param {HTMLInputElement} toggle - Чекбокс меню.
 * @returns {void}
 */
function bindMenu(header, toggle) {
  header.querySelector('.header__menu')?.addEventListener('click', (event) => {
    const link = event.target.closest('a');
    if (link) closeMenu(toggle);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenu(toggle);
  });

  document.addEventListener('click', (event) => {
    if (!toggle.checked) return;
    const target = event.target;
    if (!(target instanceof Node)) return;
    if (header.contains(target)) return;
    closeMenu(toggle);
  });
}

/**
 * Инициализирует шапку: компакт на скролле, прогресс, spy, бургер.
 * @param {ParentNode} [scope=document] - Где искать `[data-header]`.
 * @returns {void}
 */
export function initHeader(scope = document) {
  const header = scope.querySelector('[data-header]');
  if (!(header instanceof HTMLElement)) return;

  const toggle = header.querySelector('.header__toggle');
  const burger = header.querySelector('.header__burger');
  const entries = spyEntries(header);

  let ticking = false;
  /**
   * Схлопывает обработчик скролла в один кадр.
   * @returns {void}
   */
  function requestTick() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      onScroll(header, entries);
      ticking = false;
    });
  }

  onScroll(header, entries);
  window.addEventListener('scroll', requestTick, { passive: true });
  window.addEventListener('resize', requestTick);

  if (toggle instanceof HTMLInputElement && burger instanceof HTMLElement) {
    syncBurger(toggle, burger);
    toggle.addEventListener('change', () => syncBurger(toggle, burger));
    bindMenu(header, toggle);
  }
}
