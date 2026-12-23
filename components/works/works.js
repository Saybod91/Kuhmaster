const EMPTY = {
  bath: 'В этом разделе пока нет проектов.',
  cabinets: 'В этом разделе пока нет проектов.',
  furniture: 'В этом разделе пока нет проектов.',
  staging: 'В этом разделе пока нет проектов.',
  kids: 'В этом разделе пока нет проектов.',
  wardrobe: 'В этом разделе пока нет проектов.',
  kitchen: 'В этом разделе пока нет проектов.',
};

/** Диалог галереи после `initWorks`. Нужен, чтобы блок «Проекты» открывал те же кадры. */
let galleryDialog = null;

/** Позиция скролла страницы на момент открытия галереи. */
let lockedScrollY = 0;

/** Длительность доводки слайда на мобилке, мс. */
const SLIDE_MS = 280;

/** Минимальный сдвиг, после которого жест считается горизонтальным, px. */
const SLIDE_AXIS_LOCK = 10;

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
 * Находит статью проекта в документе по id.
 * @param {string} id - `supsekh` / `kids-wall` / `wardrobe-walnut`.
 * @param {ParentNode} [scope=document] - Где искать.
 * @returns {HTMLElement|null} Статья `[data-project]` или null.
 */
function findArticle(id, scope = document) {
  if (!id) return null;
  const byId = scope.getElementById?.(id) || document.getElementById(id);
  if (byId instanceof HTMLElement && byId.hasAttribute('data-project')) return byId;
  const match = scope.querySelector?.(`[data-project][id="${CSS.escape(id)}"]`);
  return match instanceof HTMLElement ? match : null;
}

/**
 * Собирает кадры галереи из HTML-паспорта (не из JS-массива).
 * @param {HTMLElement} article - Статья проекта.
 * @returns {{src: string, alt: string, caption: string}[]} Кадры по порядку в документе.
 */
function photosFromArticle(article) {
  return [...article.querySelectorAll('[data-project-photo]')].map((img) => {
    const caption = img.closest('figure')?.querySelector('figcaption')?.textContent?.trim() || '';
    return {
      src: img.getAttribute('src') || '',
      alt: img.getAttribute('alt') || '',
      caption,
    };
  });
}

/**
 * Категория блока: `all` на главной, иначе ключ направления без фильтра.
 * @param {HTMLElement} root - Секция `[data-works]`.
 * @returns {string} `all` или `kitchen` / `wardrobe` / `bath` / `cabinets` / …
 */
function lockedCat(root) {
  const cat = (root.dataset.cat || '').trim();
  if (!cat || cat === 'all') return 'all';
  return cat;
}

/**
 * Прячет чипы фильтра и ссылку в каталог кухонь на страницах направления.
 * @param {HTMLElement} root - Секция `[data-works]`.
 * @param {string} cat - Результат `lockedCat`.
 * @returns {void}
 */
function syncLockedChrome(root, cat) {
  const locked = cat !== 'all';
  root.classList.toggle('works--locked', locked);
  const filters = root.querySelector('[data-filters]');
  if (filters) {
    filters.hidden = locked;
    filters.setAttribute('aria-hidden', String(locked));
  }
  const allLink = root.querySelector('[data-works-all]');
  if (allLink) allLink.hidden = locked;
}

/**
 * Фильтрует статьи в сетке, не перерисовывая HTML (паспорта остаются в документе).
 * @param {HTMLElement} root - Секция `[data-works]`.
 * @param {string} filter - `all` или ключ категории.
 * @returns {void}
 */
function applyFilter(root, filter) {
  const empty = root.querySelector('[data-empty]');
  let shown = 0;

  root.querySelectorAll('[data-project]').forEach((article) => {
    const on = filter === 'all' || article.dataset.cat === filter;
    article.hidden = !on;
    if (on) shown += 1;
  });

  root.dataset.filter = filter;
  root.querySelectorAll('[data-filter]').forEach((btn) => {
    const on = btn.dataset.filter === filter;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-pressed', String(on));
  });

  if (empty) {
    empty.hidden = shown > 0;
    if (!shown) empty.textContent = EMPTY[filter] ?? 'В этом разделе пока нет проектов.';
  }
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
 * После смены `src` сбрасывает слой слайда, чтобы мобильный свайп не оставлял transform.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @param {number} index - Индекс кадра.
 * @returns {void}
 */
function showFrame(dialog, index) {
  const article = findArticle(dialog.dataset.projectId || '');
  if (!article) return;
  const photos = photosFromArticle(article);
  if (!photos.length) return;

  const total = photos.length;
  const safe = ((index % total) + total) % total;
  const frame = photos[safe];
  dialog.dataset.index = String(safe);

  const img = dialog.querySelector('[data-gallery-img]');
  const caption = dialog.querySelector('[data-gallery-caption]');
  const counter = dialog.querySelector('[data-gallery-counter]');
  if (img instanceof HTMLImageElement) {
    img.src = frame.src;
    img.alt = frame.alt;
  }
  resetGallerySlide(dialog);
  if (caption) caption.textContent = frame.caption || '';
  if (counter) counter.textContent = `${safe + 1} / ${total}`;

  dialog.querySelectorAll('[data-thumb]').forEach((thumb) => {
    thumb.classList.toggle('is-active', Number(thumb.dataset.thumb) === safe);
  });

  const activeThumb = dialog.querySelector('.gallery__thumb.is-active');
  if (activeThumb instanceof HTMLElement) {
    activeThumb.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }

  preloadAround(photos.map((item) => item.src), safe);
}

/**
 * Мобильный брейкпоинт галереи: fullscreen и свайп вместо стрелок.
 * @returns {boolean} `true`, если ширина окна ≤ 768px.
 */
function isMobileGallery() {
  return window.matchMedia('(max-width: 768px)').matches;
}

/**
 * Системная настройка «уменьшить движение».
 * @returns {boolean} `true`, если анимации нужно отключить.
 */
function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Кадры текущего проекта в открытой галерее.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @returns {{src: string, alt: string, caption: string}[]} Кадры или пустой массив.
 */
function galleryPhotos(dialog) {
  const article = findArticle(dialog.dataset.projectId || '');
  return article ? photosFromArticle(article) : [];
}

/**
 * Сбрасывает слой входящего кадра и transform после свайпа.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @returns {void}
 */
function resetGallerySlide(dialog) {
  const figure = dialog.querySelector('.gallery__figure');
  const current = dialog.querySelector('[data-gallery-img]');
  const incoming = dialog.querySelector('[data-gallery-img-next]');
  figure?.classList.remove('is-sliding', 'is-sliding-anim');
  if (current instanceof HTMLElement) current.style.transform = '';
  if (incoming instanceof HTMLImageElement) {
    incoming.style.transform = '';
    incoming.hidden = true;
    incoming.removeAttribute('src');
  }
  delete dialog.dataset.slideBusy;
}

/**
 * Готовит соседний кадр для слайда: +1 следующий, −1 предыдущий.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @param {number} step - Направление листания.
 * @returns {boolean} `true`, если входящий кадр подготовлен.
 */
function prepareIncomingSlide(dialog, step) {
  const photos = galleryPhotos(dialog);
  const incoming = dialog.querySelector('[data-gallery-img-next]');
  const figure = dialog.querySelector('.gallery__figure');
  if (!photos.length || !(incoming instanceof HTMLImageElement) || !(figure instanceof HTMLElement)) {
    return false;
  }

  const current = Number(dialog.dataset.index || 0);
  const next = ((current + step) % photos.length + photos.length) % photos.length;
  const frame = photos[next];
  incoming.src = frame.src;
  incoming.alt = frame.alt;
  incoming.hidden = false;
  figure.classList.add('is-sliding');
  return true;
}

/**
 * Сдвигает текущий и входящий кадры на `dx` пикселей.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @param {number} dx - Смещение пальца по X.
 * @param {number} step - −1 или 1: с какой стороны стоит входящий кадр.
 * @returns {void}
 */
function setSlideOffset(dialog, dx, step) {
  const figure = dialog.querySelector('.gallery__figure');
  const current = dialog.querySelector('[data-gallery-img]');
  const incoming = dialog.querySelector('[data-gallery-img-next]');
  if (!(figure instanceof HTMLElement) || !(current instanceof HTMLElement) || !(incoming instanceof HTMLElement)) {
    return;
  }

  const width = figure.clientWidth || 1;
  const incomingBase = step > 0 ? width : -width;
  current.style.transform = `translate3d(${dx}px, 0, 0)`;
  incoming.style.transform = `translate3d(${incomingBase + dx}px, 0, 0)`;
}

/**
 * Доводит слайд до конца или возвращает кадр на место.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @param {number} dx - Целевое смещение текущего кадра.
 * @param {number} step - Направление входящего кадра.
 * @param {() => void} onDone - Колбэк после transition.
 * @returns {void}
 */
function animateSlide(dialog, dx, step, onDone) {
  const figure = dialog.querySelector('.gallery__figure');
  if (!(figure instanceof HTMLElement)) {
    onDone();
    return;
  }

  dialog.dataset.slideBusy = '1';
  figure.classList.add('is-sliding-anim');
  setSlideOffset(dialog, dx, step);

  window.setTimeout(() => {
    figure.classList.remove('is-sliding-anim');
    onDone();
  }, prefersReducedMotion() ? 0 : SLIDE_MS);
}

/**
 * Собирает ленту превью из фото паспорта.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @param {{src: string, alt: string, caption: string}[]} photos - Кадры.
 * @returns {void}
 */
function renderThumbs(dialog, photos) {
  const wrap = dialog.querySelector('[data-gallery-thumbs]');
  if (!wrap) return;
  wrap.innerHTML = photos
    .map((frame, index) => `<button class="gallery__thumb" type="button" data-thumb="${index}" aria-label="${escapeHtml(frame.caption || `Кадр ${index + 1}`)}">
      <img src="${escapeHtml(frame.src)}" alt="" draggable="false">
    </button>`)
    .join('');
}

/**
 * Копирует паспорт (dl параметров) в галерею: строки с `dt` — в блок параметров,
 * продающие абзацы (только `dd`) — отдельно ниже.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @param {HTMLElement} article - Статья проекта.
 * @returns {void}
 */
function fillSpecs(dialog, article) {
  const target = dialog.querySelector('[data-gallery-specs]');
  const pitchTarget = dialog.querySelector('[data-gallery-pitch]');
  const source = article.querySelector('[data-project-specs]');
  const titleEl = dialog.querySelector('[data-gallery-specs-title]');
  const label = article.querySelector('[data-project-specs-label]')?.textContent?.trim();
  if (titleEl && label) titleEl.textContent = label;
  if (!target || !source) return;

  const clone = source.cloneNode(true);
  if (!(clone instanceof HTMLElement)) return;
  clone.removeAttribute('data-project-specs');
  clone.querySelectorAll('[itemprop]').forEach((node) => node.removeAttribute('itemprop'));

  const pitchRows = [];
  clone.querySelectorAll(':scope > div').forEach((row) => {
    if (!(row instanceof HTMLElement)) return;
    if (!row.querySelector('dt')) pitchRows.push(row);
  });
  pitchRows.forEach((row) => row.remove());

  const specsDl = document.createElement('dl');
  specsDl.className = 'works__specs';
  while (clone.firstChild) specsDl.append(clone.firstChild);

  if (specsDl.childElementCount > 0) {
    target.hidden = false;
    target.replaceChildren(specsDl);
  } else {
    target.replaceChildren();
    target.hidden = true;
  }

  if (!(pitchTarget instanceof HTMLElement)) return;
  if (!pitchRows.length) {
    pitchTarget.replaceChildren();
    pitchTarget.hidden = true;
    return;
  }

  const pitchDl = document.createElement('dl');
  pitchDl.className = 'works__specs works__specs--pitch';
  pitchRows.forEach((row) => {
    row.classList.add('works__specs-pitch');
    pitchDl.append(row);
  });
  pitchTarget.replaceChildren(pitchDl);
  pitchTarget.hidden = false;
}

/**
 * Открывает галерею проекта с выбранного кадра. Тексты и параметры читаются из HTML.
 * @param {HTMLDialogElement} dialog - Диалог `[data-gallery]`.
 * @param {string} projectId - Id статьи.
 * @param {number} [index=0] - Стартовый кадр.
 * @returns {void}
 */
function openGallery(dialog, projectId, index = 0) {
  const article = findArticle(projectId);
  if (!article) return;

  const photos = photosFromArticle(article);
  if (!photos.length) return;

  dialog.dataset.projectId = projectId;
  const kicker = dialog.querySelector('[data-gallery-kicker]');
  const title = dialog.querySelector('[data-gallery-title]');
  const place = dialog.querySelector('[data-gallery-place]');
  const titleText = article.querySelector('[data-project-title]')?.textContent?.trim() || article.id;
  const placeText = article.querySelector('[data-project-place]')?.textContent?.trim() || '';
  if (kicker) kicker.textContent = `${article.dataset.num || ''} / ${article.dataset.type || ''}`.replace(/^ \/ /, '');
  if (title) title.textContent = titleText;
  if (place) place.textContent = placeText;

  fillSpecs(dialog, article);
  renderThumbs(dialog, photos);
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
  resetGallerySlide(dialog);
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
 * На мобилке кадр едет за пальцем и доводится слайдом; на десктопе листает сразу.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @returns {void}
 */
function bindSwipe(dialog) {
  const stage = dialog.querySelector('[data-gallery-stage]');
  if (!(stage instanceof HTMLElement)) return;

  let startX = 0;
  let startY = 0;
  let lastDx = 0;
  let tracking = false;
  let activePointer = null;
  let axis = null;
  let slideStep = 0;

  /**
   * Сбрасывает отслеживание жеста и отпускает pointer capture.
   * @param {number|null} pointerId - Id указателя.
   * @returns {void}
   */
  function resetGesture(pointerId = activePointer) {
    tracking = false;
    axis = null;
    slideStep = 0;
    lastDx = 0;
    if (pointerId != null && stage.hasPointerCapture?.(pointerId)) {
      try {
        stage.releasePointerCapture(pointerId);
      } catch {
        // release может бросить, если capture уже снят
      }
    }
    activePointer = null;
  }

  /**
   * Запоминает старт жеста, если палец/мышь на кадре (не по кнопке навигации).
   * @param {PointerEvent} event - pointerdown.
   * @returns {void}
   */
  function onDown(event) {
    if (dialog.dataset.slideBusy) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target.closest('button')) return;
    tracking = true;
    axis = null;
    slideStep = 0;
    lastDx = 0;
    activePointer = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
      // setPointerCapture не обязателен для свайпа
    }
  }

  /**
   * На мобилке ведёт кадр за пальцем, когда жест горизонтальный.
   * @param {PointerEvent} event - pointermove.
   * @returns {void}
   */
  function onMove(event) {
    if (!tracking) return;
    if (activePointer != null && event.pointerId !== activePointer) return;
    if (!isMobileGallery() || prefersReducedMotion()) return;

    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    if (!axis) {
      if (Math.abs(dx) < SLIDE_AXIS_LOCK && Math.abs(dy) < SLIDE_AXIS_LOCK) return;
      axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (axis !== 'x') return;

    event.preventDefault();
    lastDx = dx;
    const step = dx < 0 ? 1 : -1;
    if (slideStep !== step) {
      slideStep = step;
      prepareIncomingSlide(dialog, step);
    }
    setSlideOffset(dialog, dx, slideStep);
  }

  /**
   * Завершает жест: на мобилке доводит слайд, иначе мгновенно листает кадр.
   * @param {PointerEvent} event - pointerup / pointercancel.
   * @returns {void}
   */
  function onEnd(event) {
    if (!tracking) return;
    if (activePointer != null && event.pointerId !== activePointer) return;
    const dx = lastDx || (event.clientX - startX);
    const dy = event.clientY - startY;
    const mobileSlide = isMobileGallery() && !prefersReducedMotion() && axis === 'x';
    const figure = dialog.querySelector('.gallery__figure');
    const width = figure instanceof HTMLElement ? figure.clientWidth : 320;
    resetGesture(event.pointerId);

    if (!mobileSlide) {
      if (Math.abs(dx) < 48) return;
      if (Math.abs(dx) < Math.abs(dy)) return;
      stepFrame(dialog, dx < 0 ? 1 : -1);
      return;
    }

    const step = dx < 0 ? 1 : -1;
    const passed = Math.abs(dx) > Math.max(48, width * 0.18);
    if (!passed) {
      if (!dialog.querySelector('.gallery__figure.is-sliding')) return;
      prepareIncomingSlide(dialog, step);
      animateSlide(dialog, 0, step, () => resetGallerySlide(dialog));
      return;
    }

    prepareIncomingSlide(dialog, step);
    const target = step > 0 ? -width : width;
    animateSlide(dialog, target, step, () => {
      const current = Number(dialog.dataset.index || 0);
      showFrame(dialog, current + step);
    });
  }

  /**
   * Отменяет слайд, если браузер забрал жест.
   * @param {PointerEvent} event - pointercancel.
   * @returns {void}
   */
  function onCancel(event) {
    if (!tracking) return;
    if (activePointer != null && event.pointerId !== activePointer) return;
    const step = slideStep;
    const dragged = axis === 'x';
    resetGesture(event.pointerId);
    if (dragged && step) {
      animateSlide(dialog, 0, step, () => resetGallerySlide(dialog));
    }
  }

  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove, { passive: false });
  stage.addEventListener('pointerup', onEnd);
  stage.addEventListener('pointercancel', onCancel);
}

/**
 * Навешивает фильтры и галерею. Чип «Параметры» и карточка открывают одно окно.
 * @param {HTMLElement} root - Секция `[data-works]`.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @returns {void}
 */
function bindWorks(root, dialog) {
  root.querySelector('[data-filters]')?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-filter]');
    if (!btn) return;
    applyFilter(root, btn.dataset.filter || 'all');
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

  dialog.addEventListener('close', () => {
    unlockPageScroll();
  });
  bindSwipe(dialog);
}

/**
 * Инициализирует блок «Избранные работы»: фильтры и галерею. Паспорта уже в HTML.
 * На главной в сетке кухни; детские, шкафы, гардеробные и ванные — ссылки на свои страницы.
 * На страницах направления (`data-cat` ≠ `all`) фильтр скрыт, в сетке только эта категория.
 * @param {ParentNode} [scope=document] - Где искать секцию и диалог.
 * @returns {void}
 */
export function initWorks(scope = document) {
  const root = scope.querySelector('[data-works]');
  const dialog = scope.querySelector('[data-gallery]');
  if (!root || !(dialog instanceof HTMLDialogElement)) return;

  galleryDialog = dialog;
  const cat = lockedCat(root);
  syncLockedChrome(root, cat);
  applyFilter(root, 'all');
  bindWorks(root, dialog);
}

/**
 * Открывает галерею проекта из другого блока (слайдер «Проекты»).
 * Вызывать после `initWorks`.
 * @param {string} projectId - Id статьи в документе.
 * @param {number} [index=0] - Стартовый кадр.
 * @returns {boolean} `true`, если статья найдена и диалог открыт.
 */
export function openProjectGallery(projectId, index = 0) {
  if (!(galleryDialog instanceof HTMLDialogElement)) return false;
  if (!findArticle(projectId)) return false;
  openGallery(galleryDialog, projectId, index);
  return true;
}
