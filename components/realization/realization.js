/** Пары «3D-проект / готовая кухня». Шторка как у Awasero: before — окно по ширине. */
const ITEMS = [
  {
    before: '/sourses/img/realization/3d.webp',
    after: '/sourses/img/realization/ready.webp',
    beforeAlt: '3D-проект: образцы фасадов, мойки и смесителя',
    afterAlt: 'Готовая кухня в посёлке Супсех',
    caption: 'Кухня · Посёлок Супсех',
  },
];

const POS_MIN = 2;
const POS_MAX = 98;

/**
 * Ограничивает процент шторки, чтобы полоса не уезжала за край кадра.
 * @param {number} value - Сырое значение 0–100.
 * @returns {number} Значение в диапазоне 2–98.
 */
function clampPos(value) {
  return Math.min(POS_MAX, Math.max(POS_MIN, value));
}

/**
 * Пишет ширину кадра в CSS-переменную, чтобы before-фото не сжималось вместе со шторкой.
 * @param {HTMLElement} compare - Элемент `[data-compare]`.
 * @returns {void}
 */
function syncFrameWidth(compare) {
  compare.style.setProperty('--frame-w', `${compare.offsetWidth}px`);
}

/**
 * Считает процент шторки по clientX относительно ширины сцены.
 * @param {HTMLElement} compare - Элемент `[data-compare]`.
 * @param {number} clientX - Горизонталь указателя.
 * @returns {number} Процент 2–98.
 */
function posFromClientX(compare, clientX) {
  const rect = compare.getBoundingClientRect();
  if (rect.width <= 0) return 50;
  return clampPos(((clientX - rect.left) / rect.width) * 100);
}

/**
 * Ставит шторку: CSS `--pos`, aria на полосе, прячет крайние лейблы.
 * @param {HTMLElement} compare - Сцена сравнения.
 * @param {number} percent - Доля видимого 3D-кадра слева.
 * @returns {void}
 */
function setPos(compare, percent) {
  const pos = clampPos(percent);
  compare.style.setProperty('--pos', `${pos}%`);
  const handle = compare.querySelector('[data-handle]');
  handle?.setAttribute('aria-valuenow', String(Math.round(pos)));
  compare.classList.toggle('is-before-hidden', pos <= POS_MIN + 1);
  compare.classList.toggle('is-after-hidden', pos >= POS_MAX - 1);
}

/**
 * Подставляет источники и подпись текущего объекта, шторка на 50%.
 * @param {HTMLElement} root - Секция `[data-realization]`.
 * @param {number} index - Индекс в `ITEMS`.
 * @returns {void}
 */
function showItem(root, index) {
  const item = ITEMS[index];
  const beforeImg = root.querySelector('[data-before-img]');
  const afterImg = root.querySelector('[data-after-img]');
  const caption = root.querySelector('[data-caption]');
  const counter = root.querySelector('[data-counter]');
  const compare = root.querySelector('[data-compare]');
  if (!item || !beforeImg || !afterImg || !compare) return;

  beforeImg.src = item.before;
  beforeImg.alt = item.beforeAlt;
  afterImg.src = item.after;
  afterImg.alt = item.afterAlt;
  if (caption) caption.textContent = item.caption;
  if (counter) counter.textContent = `${index + 1} / ${ITEMS.length}`;
  root.dataset.index = String(index);
  setPos(compare, 50);
  syncFrameWidth(compare);
}

/**
 * Листает объекты по кругу.
 * @param {HTMLElement} root - Секция реализации.
 * @param {number} step - +1 вперёд, −1 назад.
 * @returns {void}
 */
function stepItem(root, step) {
  const current = Number(root.dataset.index || 0);
  const next = (current + step + ITEMS.length) % ITEMS.length;
  showItem(root, next);
}

/**
 * Возвращает clientX из mouse или touch события.
 * @param {MouseEvent|TouchEvent} event - Событие указателя.
 * @returns {number|null} clientX или null.
 */
function eventClientX(event) {
  if (event.touches?.[0]) return event.touches[0].clientX;
  if (event.changedTouches?.[0]) return event.changedTouches[0].clientX;
  if (typeof event.clientX === 'number') return event.clientX;
  return null;
}

/**
 * Вешает drag только на полосу (как в виджете Awasero): mousedown/touchstart на handle, move/up на document.
 * @param {HTMLElement} compare - Сцена сравнения.
 * @returns {void}
 */
function bindCompare(compare) {
  const handle = compare.querySelector('[data-handle]');
  if (!handle) return;

  let dragging = false;

  /**
   * Начинает перетаскивание полосы.
   * @param {MouseEvent|TouchEvent} event - mousedown или touchstart на `[data-handle]`.
   * @returns {void}
   */
  function startDragging(event) {
    if ('button' in event && event.button !== 0) return;
    dragging = true;
    compare.classList.add('is-dragging');
    const x = eventClientX(event);
    if (x != null) setPos(compare, posFromClientX(compare, x));
    event.preventDefault();
  }

  /**
   * Двигает шторку, пока зажат указатель.
   * @param {MouseEvent|TouchEvent} event - mousemove или touchmove на document.
   * @returns {void}
   */
  function drag(event) {
    if (!dragging) return;
    const x = eventClientX(event);
    if (x == null) return;
    setPos(compare, posFromClientX(compare, x));
    event.preventDefault();
  }

  /**
   * Отпускает полосу.
   * @returns {void}
   */
  function stopDragging() {
    dragging = false;
    compare.classList.remove('is-dragging');
  }

  /**
   * Сдвигает шторку стрелками, когда полоса в фокусе.
   * @param {KeyboardEvent} event - keydown на `[data-handle]`.
   * @returns {void}
   */
  function onHandleKey(event) {
    const now = Number(handle.getAttribute('aria-valuenow') || 50);
    if (event.key === 'ArrowLeft') {
      setPos(compare, now - 5);
      event.preventDefault();
    } else if (event.key === 'ArrowRight') {
      setPos(compare, now + 5);
      event.preventDefault();
    } else if (event.key === 'Home') {
      setPos(compare, POS_MIN);
      event.preventDefault();
    } else if (event.key === 'End') {
      setPos(compare, POS_MAX);
      event.preventDefault();
    }
  }

  handle.addEventListener('mousedown', startDragging);
  handle.addEventListener('touchstart', startDragging, { passive: false });
  document.addEventListener('mousemove', drag);
  document.addEventListener('touchmove', drag, { passive: false });
  document.addEventListener('mouseup', stopDragging);
  document.addEventListener('touchend', stopDragging);
  handle.addEventListener('keydown', onHandleKey);
}

/**
 * Предзагружает кадры остальных объектов, чтобы листание не мигало пустым.
 * @returns {void}
 */
function preloadItems() {
  ITEMS.forEach((item) => {
    const before = new Image();
    const after = new Image();
    before.src = item.before;
    after.src = item.after;
  });
}

/**
 * Инициализирует блок 3D: шторка before/after в логике Awasero и слайдер объектов.
 * @param {ParentNode} [scope=document] - Где искать секцию.
 * @returns {void}
 */
export function initRealization(scope = document) {
  const root = scope.querySelector('[data-realization]');
  if (!root) return;

  const compare = root.querySelector('[data-compare]');
  const nav = root.querySelector('[data-nav]');
  if (!compare) return;

  syncFrameWidth(compare);
  bindCompare(compare);
  showItem(root, 0);

  const resize = new ResizeObserver(() => syncFrameWidth(compare));
  resize.observe(compare);

  if (ITEMS.length > 1 && nav) {
    nav.hidden = false;
    root.querySelector('[data-prev]')?.addEventListener('click', () => stepItem(root, -1));
    root.querySelector('[data-next]')?.addEventListener('click', () => stepItem(root, 1));
  }

  preloadItems();
}
