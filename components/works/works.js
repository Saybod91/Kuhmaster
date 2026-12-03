const EMPTY = {
  bath: 'В этом разделе пока нет проектов.',
  cabinets: 'В этом разделе пока нет проектов.',
};

/** Диалог галереи после `initWorks`. Нужен, чтобы блок «Проекты» открывал те же кадры. */
let galleryDialog = null;

/** Диалог паспорта проекта (параметры кухни / изделия). */
let dossierDialog = null;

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
 * Собирает окно паспорта из HTML статьи: заголовок, лид, dl параметров.
 * Клон без `itemprop`, чтобы микроразметка осталась только в документе.
 * @param {HTMLDialogElement} dialog - Диалог `[data-dossier]`.
 * @param {HTMLElement} article - Статья проекта.
 * @returns {void}
 */
function fillDossier(dialog, article) {
  /**
   * Пишет текст в узел диалога, если он есть.
   * @param {string} selector - Селектор поля.
   * @param {string} text - Текст.
   * @returns {void}
   */
  function setText(selector, text) {
    const node = dialog.querySelector(selector);
    if (node) node.textContent = text;
  }

  setText('[data-dossier-kicker]', `${article.dataset.num || ''} / ${article.dataset.type || ''}`.replace(/^ \/ /, ''));
  setText('[data-dossier-title]', article.querySelector('[data-project-title]')?.textContent?.trim() || article.id);
  setText('[data-dossier-place]', article.querySelector('[data-project-place]')?.textContent?.trim() || '');
  setText('[data-dossier-lead]', article.querySelector('.works__passport-lead')?.textContent?.replace(/\s+/g, ' ').trim() || '');
  setText('[data-dossier-label]', article.querySelector('[data-project-specs-label]')?.textContent?.trim() || 'Параметры');

  const target = dialog.querySelector('[data-dossier-specs]');
  const source = article.querySelector('[data-project-specs]');
  if (target && source) {
    const clone = source.cloneNode(true);
    if (clone instanceof HTMLElement) {
      clone.removeAttribute('data-project-specs');
      clone.querySelectorAll('[itemprop]').forEach((node) => node.removeAttribute('itemprop'));
    }
    target.replaceChildren(clone);
  }

  dialog.dataset.projectId = article.id;
}

/**
 * Открывает паспорт проекта отдельным окном. HTML статьи не трогает.
 * @param {HTMLDialogElement} dialog - Диалог `[data-dossier]`.
 * @param {string} projectId - Id статьи.
 * @returns {void}
 */
function openDossier(dialog, projectId) {
  const article = findArticle(projectId);
  if (!article) return;

  if (galleryDialog instanceof HTMLDialogElement && galleryDialog.open) {
    closeGallery(galleryDialog);
  }

  fillDossier(dialog, article);

  if (typeof dialog.showModal === 'function' && !dialog.open) {
    lockPageScroll();
    dialog.showModal();
  }
}

/**
 * Закрывает паспорт.
 * @param {HTMLDialogElement} dialog - Диалог паспорта.
 * @returns {void}
 */
function closeDossier(dialog) {
  if (dialog.open) dialog.close();
}

/**
 * Копирует паспорт (dl параметров) из статьи в боковую колонку галереи.
 * Исходный HTML в документе не удаляется — индексируется как есть.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @param {HTMLElement} article - Статья проекта.
 * @returns {void}
 */
function fillSpecs(dialog, article) {
  const target = dialog.querySelector('[data-gallery-specs]');
  const source = article.querySelector('[data-project-specs]');
  const titleEl = dialog.querySelector('[data-gallery-specs-title]');
  const label = article.querySelector('[data-project-specs-label]')?.textContent?.trim();
  if (titleEl && label) titleEl.textContent = label;
  if (!target || !source) return;
  const clone = source.cloneNode(true);
  if (clone instanceof HTMLElement) {
    clone.removeAttribute('data-project-specs');
    clone.querySelectorAll('[itemprop]').forEach((node) => node.removeAttribute('itemprop'));
  }
  target.replaceChildren(clone);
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

  if (dossierDialog instanceof HTMLDialogElement && dossierDialog.open) {
    closeDossier(dossierDialog);
  }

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
 * Навешивает фильтры, галерею и окно паспорта.
 * @param {HTMLElement} root - Секция `[data-works]`.
 * @param {HTMLDialogElement} dialog - Диалог галереи.
 * @param {HTMLDialogElement} dossier - Диалог паспорта.
 * @returns {void}
 */
function bindWorks(root, dialog, dossier) {
  root.querySelector('[data-filters]')?.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-filter]');
    if (!btn) return;
    applyFilter(root, btn.dataset.filter || 'all');
  });

  root.querySelector('[data-grid]')?.addEventListener('click', (event) => {
    const params = event.target.closest('[data-open-passport]');
    if (params) {
      openDossier(dossier, params.dataset.openPassport || '');
      return;
    }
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
    if (!dossier.open) unlockPageScroll();
  });
  bindSwipe(dialog);

  dossier.addEventListener('click', (event) => {
    if (event.target.closest('[data-dossier-close]') || event.target === dossier) {
      closeDossier(dossier);
      return;
    }
    if (event.target.closest('[data-dossier-photos]')) {
      const id = dossier.dataset.projectId || '';
      closeDossier(dossier);
      openGallery(dialog, id);
    }
  });

  dossier.addEventListener('keydown', (event) => {
    if (!dossier.open) return;
    if (event.key === 'Escape') closeDossier(dossier);
  });

  dossier.addEventListener('close', () => {
    if (!dialog.open) unlockPageScroll();
  });
}

/**
 * Инициализирует блок «Избранные работы»: фильтры и галерею. Паспорта уже в HTML.
 * @param {ParentNode} [scope=document] - Где искать секцию и диалог.
 * @returns {void}
 */
export function initWorks(scope = document) {
  const root = scope.querySelector('[data-works]');
  const dialog = scope.querySelector('[data-gallery]');
  const dossier = scope.querySelector('[data-dossier]');
  if (!root || !(dialog instanceof HTMLDialogElement) || !(dossier instanceof HTMLDialogElement)) return;

  galleryDialog = dialog;
  dossierDialog = dossier;
  applyFilter(root, 'all');
  bindWorks(root, dialog, dossier);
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

/**
 * Открывает паспорт проекта из другого блока (слайдер «Проекты»).
 * Вызывать после `initWorks`.
 * @param {string} projectId - Id статьи в документе.
 * @returns {boolean} `true`, если статья найдена и диалог открыт.
 */
export function openProjectDossier(projectId) {
  if (!(dossierDialog instanceof HTMLDialogElement)) return false;
  if (!findArticle(projectId)) return false;
  openDossier(dossierDialog, projectId);
  return true;
}
