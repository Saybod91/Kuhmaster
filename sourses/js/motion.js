/**
 * Корневой контейнер секции, внутри которого лежит контент.
 * @param {Element} root - Узел `[data-reveal]`.
 * @returns {Element} Контейнер или сам корень, если `.container` нет.
 */
function contentBox(root) {
  return root.querySelector(':scope > .container') || root.querySelector('.container') || root;
}

/**
 * Добавляет элемент в очередь появления, если он ещё не скрыт и не добавлен.
 * @param {HTMLElement[]} items - Очередь.
 * @param {Element|null} el - Кандидат.
 * @returns {void}
 */
function pushItem(items, el) {
  if (!(el instanceof HTMLElement)) return;
  if (el.hasAttribute('hidden') || el.closest('[hidden]')) return;
  if (items.includes(el)) return;
  items.push(el);
}

/**
 * Раскладывает узел: сетка со staggerom — по детям, иначе целиком.
 * @param {HTMLElement[]} items - Очередь.
 * @param {Element} el - Прямой ребёнок контейнера.
 * @returns {void}
 */
function explode(items, el) {
  if (!(el instanceof HTMLElement)) return;
  if (el.hasAttribute('hidden') || el.closest('[hidden]')) return;

  if (el.hasAttribute('data-reveal-stagger')) {
    [...el.children].forEach((child) => {
      // `display: contents` у `.works__project` — анимируем карточки и паспорта, не обёртку.
      if (child instanceof HTMLElement && child.matches('[data-project]')) {
        [...child.children].forEach((inner) => pushItem(items, inner));
        return;
      }
      pushItem(items, child);
    });
    return;
  }

  if (el.querySelector('[data-reveal-stagger]')) {
    [...el.children].forEach((child) => explode(items, child));
    return;
  }

  pushItem(items, el);
}

/**
 * Собирает блоки секции в порядке DOM: заголовок → сетка → хвост.
 * @param {Element} root - Узел `[data-reveal]`.
 * @returns {HTMLElement[]} Элементы для появления.
 */
function collectItems(root) {
  const items = [];
  const box = contentBox(root);
  [...box.children].forEach((child) => explode(items, child));
  return items;
}

/**
 * Помечает узел как шаг появления и ставит задержку.
 * @param {HTMLElement} el - Элемент контента.
 * @param {number} index - Порядковый номер в секции.
 * @returns {void}
 */
function tagItem(el, index) {
  el.classList.add('reveal-item');
  el.style.setProperty('--reveal-i', String(index));
  if (el.matches('.works__item, .realization__compare, .reviews__widget, .project-card, .swiper-slide')) {
    el.classList.add('reveal-item--media');
  }
}

/**
 * Готовит секцию: раскладывает шаги до показа, чтобы не мигало.
 * @param {Element} root - Узел `[data-reveal]`.
 * @returns {HTMLElement[]} Помеченные элементы.
 */
function prepare(root) {
  const items = collectItems(root);
  items.forEach((item, index) => tagItem(item, index));
  return items;
}

/**
 * Показывает секцию: оболочка сразу, шаги — с задержкой `--reveal-i`.
 * @param {Element} root - Узел `[data-reveal]`.
 * @returns {void}
 */
function reveal(root) {
  root.classList.add('is-in');
}

/**
 * Вешает появление секций при входе в кадр.
 * Без JS блоки видны: класс `js` на `html` ставит только инлайн в `<head>`.
 * @param {ParentNode} [scope=document] - Где искать `[data-reveal]`.
 * @returns {void}
 */
export function initMotion(scope = document) {
  const nodes = [...scope.querySelectorAll('[data-reveal]')];
  if (!nodes.length) return;

  nodes.forEach(prepare);

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    nodes.forEach(reveal);
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        reveal(entry.target);
        io.unobserve(entry.target);
      });
    },
    { threshold: 0.08, rootMargin: '0px 0px -8% 0px' },
  );

  nodes.forEach((node) => io.observe(node));
}
