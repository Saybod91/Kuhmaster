const SHOW_AFTER = 480;

/**
 * Показывает кнопку «наверх» после прокрутки и скроллит к началу страницы.
 * @param {ParentNode} [scope=document] - Где искать `[data-scroll-top]`.
 * @returns {void}
 */
export function initScrollTop(scope = document) {
  const btn = scope.querySelector('[data-scroll-top]');
  if (!(btn instanceof HTMLButtonElement)) return;

  /**
   * Прячет или показывает кнопку по текущей прокрутке.
   * @returns {void}
   */
  const sync = () => {
    btn.hidden = window.scrollY < SHOW_AFTER;
  };

  window.addEventListener('scroll', sync, { passive: true });
  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  sync();
}
