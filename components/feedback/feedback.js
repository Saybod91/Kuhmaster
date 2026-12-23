import { bindLeadSubmit, clearFormError } from '../../sourses/js/lead.js';

/**
 * Открывает диалог заявки. Можно вызвать из любой кнопки или скрипта.
 * @param {HTMLDialogElement} dialog - Корневой `<dialog data-feedback>`.
 * @returns {void}
 */
export function openFeedback(dialog) {
  showForm(dialog);
  if (typeof dialog.showModal === 'function' && !dialog.open) {
    lockPageScroll();
    dialog.showModal();
  }
}

/**
 * Закрывает диалог заявки.
 * @param {HTMLDialogElement} dialog - Корневой `<dialog data-feedback>`.
 * @returns {void}
 */
export function closeFeedback(dialog) {
  if (dialog.open) dialog.close();
}

/** Позиция скролла страницы на момент открытия модалки. */
let lockedScrollY = 0;

/**
 * Фиксирует `body`, чтобы фон не уезжал под модалкой.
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
 * Блокирует прокрутку фона. Внутри диалога скролл оставляем — на мобилке форма длиннее экрана.
 * @param {HTMLDialogElement} dialog - Открытый диалог.
 * @param {Event} event - wheel или touchmove.
 * @returns {void}
 */
function stopBackgroundScroll(dialog, event) {
  if (!dialog.open) return;
  if (event.target instanceof Node && dialog.contains(event.target)) return;
  event.preventDefault();
}

/**
 * Показывает форму и прячет экран «спасибо».
 * @param {HTMLDialogElement} dialog - Корневой диалог.
 * @returns {void}
 */
function showForm(dialog) {
  dialog.dataset.state = 'form';
  const form = dialog.querySelector('[data-feedback-form]');
  const success = dialog.querySelector('[data-feedback-success]');
  if (form) form.hidden = false;
  if (success) success.hidden = true;
}

/**
 * Показывает экран благодарности после ответа сервера.
 * @param {HTMLDialogElement} dialog - Корневой диалог.
 * @returns {void}
 */
function showSuccess(dialog) {
  dialog.dataset.state = 'success';
  const form = dialog.querySelector('[data-feedback-form]');
  const success = dialog.querySelector('[data-feedback-success]');
  if (form) form.hidden = true;
  if (success) success.hidden = false;
}

/**
 * Клики по оверлею `<dialog>` (вне панели) закрывают модалку.
 * @param {HTMLDialogElement} dialog - Корневой диалог.
 * @param {MouseEvent} event - Клик.
 * @returns {void}
 */
function onBackdropClick(dialog, event) {
  const rect = dialog.getBoundingClientRect();
  const inside =
    event.clientX >= rect.left &&
    event.clientX <= rect.right &&
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom;
  if (!inside) closeFeedback(dialog);
}

/**
 * Навешивает открытие, закрытие и клиентский submit на одну модалку.
 * Подключение: один `<load src="components/feedback/feedback.html" />` в конце страницы;
 * любые кнопки с `data-feedback-open` открывают её.
 * @param {HTMLDialogElement} dialog - Элемент `[data-feedback]`.
 * @returns {void}
 */
function bindFeedback(dialog) {
  if (dialog.dataset.feedbackBound === '1') return;
  dialog.dataset.feedbackBound = '1';

  document.addEventListener('click', (event) => {
    const opener = event.target.closest('[data-feedback-open]');
    if (!opener) return;
    event.preventDefault();
    const gallery = document.querySelector('dialog[data-gallery][open]');
    if (gallery instanceof HTMLDialogElement) gallery.close();
    openFeedback(dialog);
  });

  dialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-feedback-close]')) {
      event.preventDefault();
      closeFeedback(dialog);
      return;
    }
    onBackdropClick(dialog, event);
  });

  dialog.addEventListener('close', () => {
    unlockPageScroll();
    const form = dialog.querySelector('[data-feedback-form]');
    if (form instanceof HTMLFormElement) {
      clearFormError(form);
      form.reset();
    }
    showForm(dialog);
  });

  const scrollOpts = { passive: false };
  document.addEventListener('wheel', (event) => stopBackgroundScroll(dialog, event), scrollOpts);
  document.addEventListener('touchmove', (event) => stopBackgroundScroll(dialog, event), scrollOpts);

  const form = dialog.querySelector('[data-feedback-form]');
  if (form instanceof HTMLFormElement) {
    bindLeadSubmit(form, 'feedback', {
      onSuccess() {
        showSuccess(dialog);
      },
    });
  }
}

/**
 * Инициализирует модалку обратной связи. На странице ожидается один диалог.
 * @param {ParentNode} [scope=document] - Где искать `[data-feedback]`.
 * @returns {void}
 */
export function initFeedback(scope = document) {
  const dialog = scope.querySelector('[data-feedback]');
  if (dialog instanceof HTMLDialogElement) bindFeedback(dialog);
}
