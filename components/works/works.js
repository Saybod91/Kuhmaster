const KITCHEN = '/sourses/img/works/supsekh';
const KIDS = '/sourses/img/works/kids';
const WARDROBE = '/sourses/img/works/wardrobe';

/** Реальные проекты портфолио. Ванные и шкафы — пустые разделы. */
const PROJECTS = [
  {
    id: 'supsekh',
    cat: 'kitchen',
    num: '01',
    type: 'Кухня',
    title: 'Посёлок Супсех',
    place: 'Анапа',
    images: [
      { src: `${KITCHEN}/cover.webp`, alt: 'Общий план кухни с островом', caption: 'Готовая кухня' },
      { src: `${KITCHEN}/render.webp`, alt: '3D-проект той же кухни', caption: '3D-проект' },
      { src: `${KITCHEN}/materials.webp`, alt: 'Образцы фасадов, мойки и смесителя', caption: 'Материалы' },
      { src: `${KITCHEN}/sink.webp`, alt: 'Зона мойки и открытые полки', caption: 'Мойка' },
      { src: `${KITCHEN}/island.webp`, alt: 'Остров, ящики крупным планом', caption: 'Остров' },
      { src: `${KITCHEN}/appliances.webp`, alt: 'Пенал с техникой и холодильником', caption: 'Техника' },
      { src: `${KITCHEN}/corridor.webp`, alt: 'Проход вдоль кухни к пеналу', caption: 'Проход' },
    ],
  },
  {
    id: 'kids-wall',
    cat: 'kids',
    num: '02',
    type: 'Детская',
    title: 'ЖК «Анаполис»',
    place: 'с. Варваровка',
    images: [
      { src: `${KIDS}/cover.webp`, alt: 'Закрытая стена шкафов в детской', caption: 'Готовая стена' },
      { src: `${KIDS}/viz.webp`, alt: '3D-визуализация детской с мебелью', caption: '3D-визуализация' },
      { src: `${KIDS}/render.webp`, alt: '3D-проект стены шкафов', caption: '3D-проект' },
      { src: `${KIDS}/materials.webp`, alt: 'Образцы фасадов, шпона и текстиля', caption: 'Материалы' },
      { src: `${KIDS}/open.webp`, alt: 'Открытые шкафы и ниша с подсветкой', caption: 'Наполнение' },
      { src: `${KIDS}/cubes.webp`, alt: 'Открытые кубы и ящики крупным планом', caption: 'Кубы' },
      { src: `${KIDS}/drawers.webp`, alt: 'Выдвижные ящики в стене хранения', caption: 'Ящики' },
    ],
  },
  {
    id: 'wardrobe-walnut',
    cat: 'wardrobe',
    num: '03',
    type: 'Гардеробная',
    title: 'ЖК «Консул»',
    place: 'г. Анапа',
    images: [
      { src: `${WARDROBE}/cover.webp`, alt: 'Гардеробная из шпона ореха с подсветкой', caption: 'Готовая гардеробная' },
      { src: `${WARDROBE}/viz.webp`, alt: '3D-визуализация гардеробной с одеждой', caption: '3D-визуализация' },
      { src: `${WARDROBE}/materials.webp`, alt: 'Образцы шпона, стекла, ручки и подсветки', caption: 'Материалы' },
      { src: `${WARDROBE}/doorway.webp`, alt: 'Вход в гардеробную из коридора', caption: 'Вход' },
      { src: `${WARDROBE}/frame.webp`, alt: 'Проём гардеробной крупным планом', caption: 'Проём' },
      { src: `${WARDROBE}/interior.webp`, alt: 'Полки, штанга и ящики внутри', caption: 'Внутри' },
      { src: `${WARDROBE}/drawers.webp`, alt: 'Выдвижные ящики гардеробной', caption: 'Ящики' },
    ],
  },
];

const EMPTY = {
  bath: 'В этом разделе пока нет проектов.',
  cabinets: 'В этом разделе пока нет проектов.',
};

/** Диалог галереи после `initWorks`. Нужен, чтобы блок «Проекты» открывал те же кадры. */
let galleryDialog = null;

/** Позиция скролла страницы на момент открытия галереи. */
let lockedScrollY = 0;

/**
 * Фиксирует `body`, чтобы фон не уезжал под галереей.
 * @returns {void}
 */
function lockPageScroll() {
  lockedScrollY = window.scrollY;
  document.body.style.position = 'fixed';
  document.body.style.top = `-${lockedScrollY}px`;
  document.body.style.left = '0';
  document.body.style.right = '0';
  document.body.style.width = '100%';
}

/**
 * Снимает фиксацию `body` и возвращает страницу на прежний скролл.
 * @returns {void}
 */
function unlockPageScroll() {
  document.body.style.position = '';
  document.body.style.top = '';
  document.body.style.left = '';
  document.body.style.right = '';
  document.body.style.width = '';
  window.scrollTo(0, lockedScrollY);
}

/**
 * Экранирует текст для безопасной вставки в HTML.
 * @param {string} value - Сырая строка.
 * @returns {string} Строка с экранированными спецсимволами.
 */
function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/**
 * Возвращает проекты выбранного фильтра.
 * @param {string} filter - `all` или ключ категории.
 * @returns {typeof PROJECTS} Отфильтрованный список.
 */
function projectsFor(filter) {
  if (filter === 'all') return PROJECTS;
  return PROJECTS.filter((item) => item.cat === filter);
}

/**
 * Рисует сетку карточек и пустое состояние для текущего фильтра.
 * @param {HTMLElement} root - Секция `[data-works]`.
 * @param {string} filter - Активный фильтр.
 * @returns {void}
 */
function renderGrid(root, filter) {
  const grid = root.querySelector('[data-grid]');
  const empty = root.querySelector('[data-empty]');
  if (!grid || !empty) return;

  const items = projectsFor(filter);
  root.dataset.filter = filter;

  root.querySelectorAll('[data-filter]').forEach((btn) => {
    const on = btn.dataset.filter === filter;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', String(on));
  });

  if (!items.length) {
    grid.innerHTML = '';
    empty.hidden = false;
    empty.textContent = EMPTY[filter] ?? 'В этом разделе пока нет проектов.';
    return;
  }

  empty.hidden = true;
  grid.innerHTML = items
    .map((item) => {
      const cover = item.images[0];
      const wide = item.wide ? ' works__item--wide' : '';
      return `<button class="works__item${wide}" type="button" data-open="${escapeHtml(item.id)}">
        <img src="${escapeHtml(cover.src)}" alt="${escapeHtml(cover.alt)}" loading="lazy">
        <span class="works__go" aria-hidden="true">→</span>
        <span class="works__meta">
          <small>${escapeHtml(item.num)} / ${escapeHtml(item.type)}</small>
          ${escapeHtml(item.title)}
          <small>${escapeHtml(item.place)}</small>
        </span>
      </button>`;
    })
    .join('');
}

/**
 * Находит проект по id.
 * @param {string} id - Идентификатор проекта.
 * @returns {(typeof PROJECTS)[number]|undefined} Проект или undefined.
 */
function findProject(id) {
  return PROJECTS.find((item) => item.id === id);
}

/**
 * Предзагружает соседние кадры, чтобы листание не мигало.
 * @param {string[]} srcs - URL изображений.
 * @param {number} index - Текущий индекс.
 * @returns {void}
 */
function preloadAround(srcs, index) {
  [index - 1, index + 1].forEach((i) => {
    if (i < 0 || i >= srcs.length) return;
    const img = new Image();
    img.src = srcs[i];
  });
}

/**
 * Показывает кадр `index` открытого проекта в галерее.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @param {number} index - Индекс кадра.
 * @returns {void}
 */
function showFrame(dialog, index) {
  const project = findProject(dialog.dataset.projectId || '');
  if (!project) return;

  const total = project.images.length;
  const safe = ((index % total) + total) % total;
  const frame = project.images[safe];
  dialog.dataset.index = String(safe);

  const img = dialog.querySelector('[data-gallery-img]');
  const caption = dialog.querySelector('[data-gallery-caption]');
  const counter = dialog.querySelector('[data-gallery-counter]');
  if (img instanceof HTMLImageElement) {
    img.src = frame.src;
    img.alt = frame.alt;
  }
  if (caption) caption.textContent = frame.caption || '';
  if (counter) counter.textContent = `${safe + 1} / ${total}`;

  dialog.querySelectorAll('[data-thumb]').forEach((thumb) => {
    thumb.classList.toggle('is-active', Number(thumb.dataset.thumb) === safe);
  });

  const activeThumb = dialog.querySelector('.gallery__thumb.is-active');
  if (activeThumb instanceof HTMLElement) {
    activeThumb.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }

  preloadAround(project.images.map((item) => item.src), safe);
}

/**
 * Собирает ленту превью для текущего проекта.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @param {(typeof PROJECTS)[number]} project - Открытый проект.
 * @returns {void}
 */
function renderThumbs(dialog, project) {
  const wrap = dialog.querySelector('[data-gallery-thumbs]');
  if (!wrap) return;
  wrap.innerHTML = project.images
    .map((frame, index) => `<button class="gallery__thumb" type="button" data-thumb="${index}" aria-label="${escapeHtml(frame.caption || `Кадр ${index + 1}`)}">
      <img src="${escapeHtml(frame.src)}" alt="" draggable="false">
    </button>`)
    .join('');
}

/**
 * Открывает галерею проекта с выбранного кадра.
 * @param {HTMLDialogElement} dialog - Диалог `[data-gallery]`.
 * @param {string} projectId - Id проекта.
 * @param {number} [index=0] - Стартовый кадр.
 * @returns {void}
 */
function openGallery(dialog, projectId, index = 0) {
  const project = findProject(projectId);
  if (!project) return;

  dialog.dataset.projectId = projectId;
  const kicker = dialog.querySelector('[data-gallery-kicker]');
  const title = dialog.querySelector('[data-gallery-title]');
  const place = dialog.querySelector('[data-gallery-place]');
  if (kicker) kicker.textContent = `${project.num} / ${project.type}`;
  if (title) title.textContent = project.title;
  if (place) place.textContent = project.place;

  renderThumbs(dialog, project);
  showFrame(dialog, index);

  if (typeof dialog.showModal === 'function' && !dialog.open) {
    lockPageScroll();
    dialog.showModal();
  }
}

/**
 * Закрывает галерею.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @returns {void}
 */
function closeGallery(dialog) {
  if (dialog.open) dialog.close();
}

/**
 * Листает кадры открытой галереи.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @param {number} step - +1 вперёд, −1 назад.
 * @returns {void}
 */
function stepFrame(dialog, step) {
  const current = Number(dialog.dataset.index || 0);
  showFrame(dialog, current + step);
}

/**
 * Клики по оверлею `<dialog>` (вне панели сцены) закрывают галерею.
 * @param {HTMLDialogElement} dialog - Диалог.
 * @param {MouseEvent} event - Клик.
 * @returns {void}
 */
function onBackdropClick(dialog, event) {
  if (event.target !== dialog) return;
  closeGallery(dialog);
}

/**
 * Навешивает свайп влево/вправо по кадру.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @returns {void}
 */
function bindSwipe(dialog) {
  const stage = dialog.querySelector('[data-gallery-stage]');
  if (!stage) return;

  let startX = 0;
  let tracking = false;

  /**
   * Запоминает старт жеста, если палец/мышь на кадре.
   * @param {PointerEvent} event - pointerdown.
   * @returns {void}
   */
  function onDown(event) {
    if (event.target.closest('button')) return;
    tracking = true;
    startX = event.clientX;
  }

  /**
   * По отпусканию листает, если сдвиг больше 48px.
   * @param {PointerEvent} event - pointerup.
   * @returns {void}
   */
  function onUp(event) {
    if (!tracking) return;
    tracking = false;
    const dx = event.clientX - startX;
    if (Math.abs(dx) < 48) return;
    stepFrame(dialog, dx < 0 ? 1 : -1);
  }

  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', () => {
    tracking = false;
  });
}

/**
 * Навешивает фильтры, открытие карточек и управление галереей.
 * @param {HTMLElement} root - Секция `[data-works]`.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @returns {void}
 */
function bindWorks(root, dialog) {
  root.querySelector('[data-filters]')?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-filter]');
    if (!btn) return;
    renderGrid(root, btn.dataset.filter || 'all');
  });

  root.querySelector('[data-grid]')?.addEventListener('click', (event) => {
    const card = event.target.closest('[data-open]');
    if (!card) return;
    openGallery(dialog, card.dataset.open || '');
  });

  dialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-gallery-close]')) {
      closeGallery(dialog);
      return;
    }
    if (event.target.closest('[data-gallery-prev]')) {
      stepFrame(dialog, -1);
      return;
    }
    if (event.target.closest('[data-gallery-next]')) {
      stepFrame(dialog, 1);
      return;
    }
    const thumb = event.target.closest('[data-thumb]');
    if (thumb) {
      showFrame(dialog, Number(thumb.dataset.thumb));
      return;
    }
    onBackdropClick(dialog, event);
  });

  dialog.addEventListener('keydown', (event) => {
    if (!dialog.open) return;
    if (event.key === 'ArrowLeft') {
      stepFrame(dialog, -1);
      event.preventDefault();
    } else if (event.key === 'ArrowRight') {
      stepFrame(dialog, 1);
      event.preventDefault();
    } else if (event.key === 'Escape') {
      closeGallery(dialog);
    }
  });

  dialog.addEventListener('close', () => unlockPageScroll());
  bindSwipe(dialog);
}

/**
 * Инициализирует блок «Избранные работы»: фильтры и галерею по клику на проект.
 * @param {ParentNode} [scope=document] - Где искать секцию и диалог.
 * @returns {void}
 */
export function initWorks(scope = document) {
  const root = scope.querySelector('[data-works]');
  const dialog = scope.querySelector('[data-gallery]');
  if (!root || !(dialog instanceof HTMLDialogElement)) return;

  galleryDialog = dialog;
  renderGrid(root, 'all');
  bindWorks(root, dialog);
}

/**
 * Открывает галерею проекта из другого блока (слайдер «Проекты»).
 * Вызывать после `initWorks`.
 * @param {string} projectId - Id из `PROJECTS` (`supsekh`, `kids-wall`, `wardrobe-walnut`).
 * @param {number} [index=0] - Стартовый кадр.
 * @returns {boolean} `true`, если проект найден и диалог открыт.
 */
export function openProjectGallery(projectId, index = 0) {
  if (!(galleryDialog instanceof HTMLDialogElement)) return false;
  if (!findProject(projectId)) return false;
  openGallery(galleryDialog, projectId, index);
  return true;
}
