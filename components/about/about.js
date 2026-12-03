/**
 * Возвращает статью к заголовку после сворачивания «Читать далее».
 * Без этого при сжатии fold страница остаётся на старом scrollY — уже в процессе/подвале.
 * @param {HTMLInputElement} toggle - Чекбокс `#about-story-more`.
 * @param {HTMLElement} story - Секция `.about-story`.
 * @returns {void}
 */
function onToggle(toggle, story) {
  if (toggle.checked) return;
  story.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Навешивает скролл к статье при сворачивании хвоста.
 * @param {ParentNode} [scope=document] - Где искать `.about-story`.
 * @returns {void}
 */
export function initAboutStory(scope = document) {
  const story = scope.querySelector('.about-story');
  const toggle = scope.querySelector('#about-story-more');
  if (!(story instanceof HTMLElement) || !(toggle instanceof HTMLInputElement)) return;
  toggle.addEventListener('change', () => onToggle(toggle, story));
}
