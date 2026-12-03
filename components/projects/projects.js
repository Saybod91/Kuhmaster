import Swiper from 'swiper';
import 'swiper/css';
import { openProjectDossier, openProjectGallery } from '../works/works.js';

/**
 * Создаёт горизонтальный слайдер карточек проектов внутри панели.
 * На широком десктопе 4 карточки, от 1025 — 3, на планшете ~2.3, на мобилке 1.2–1.45 (край следующей подсказывает свайп).
 * @param {HTMLElement} el - Корневой элемент `.swiper` слайдера.
 * @returns {Swiper} Экземпляр Swiper.
 */
function createSlider(el) {
  return new Swiper(el, {
    slidesPerView: 1.2,
    spaceBetween: 12,
    grabCursor: true,
    breakpoints: {
      480: { slidesPerView: 1.45, spaceBetween: 12 },
      769: { slidesPerView: 2.3, spaceBetween: 16 },
      1025: { slidesPerView: 3, spaceBetween: 20 },
      1280: { slidesPerView: 4, spaceBetween: 24 },
    },
  });
}

/**
 * Переключает активный раздел проектов: подсвечивает таб, показывает его панель,
 * пересчитывает слайдер (Swiper не меряет размеры в скрытой панели).
 * @param {HTMLElement} root - Секция `[data-projects]`.
 * @param {string} name - Значение `data-tab` выбранного раздела.
 * @param {Map<string, Swiper>} sliders - Слайдеры панелей по имени раздела.
 * @returns {void}
 */
function activateTab(root, name, sliders) {
  root.querySelectorAll('[data-tab]').forEach((tab) => {
    const isActive = tab.dataset.tab === name;
    tab.classList.toggle('is-active', isActive);
    tab.setAttribute('aria-selected', String(isActive));
  });

  root.querySelectorAll('[data-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.panel !== name;
  });

  sliders.get(name)?.update();
}

/**
 * Клик по карточке: чип «Параметры» открывает паспорт, остальное — галерею.
 * Тот же диалог, что у блока «Избранные работы».
 * @param {MouseEvent} event - Клик внутри секции.
 * @returns {void}
 */
function onProjectClick(event) {
  const params = event.target.closest('[data-open-passport]');
  if (params instanceof HTMLElement) {
    const id = (params.dataset.openPassport || '').trim();
    if (id) {
      event.preventDefault();
      event.stopPropagation();
      openProjectDossier(id);
    }
    return;
  }

  const link = event.target.closest('[data-open-gallery], .project-card__link');
  if (!(link instanceof HTMLAnchorElement)) return;

  const projectId = (link.dataset.openGallery || '').trim();
  if (projectId) {
    event.preventDefault();
    openProjectGallery(projectId);
    return;
  }

  if (link.getAttribute('href') === '#') event.preventDefault();
}

/**
 * Инициализирует секцию «Проекты»: слайдеры во всех панелях и переключение табов.
 * @param {ParentNode} [scope=document] - Где искать секцию.
 * @returns {void}
 */
export function initProjects(scope = document) {
  const root = scope.querySelector('[data-projects]');
  if (!root) return;

  const sliders = new Map();
  root.querySelectorAll('[data-panel]').forEach((panel) => {
    const el = panel.querySelector('.swiper');
    if (el) sliders.set(panel.dataset.panel, createSlider(el));
  });

  root.querySelectorAll('[data-tab]').forEach((tab) => {
    tab.addEventListener('click', () => activateTab(root, tab.dataset.tab, sliders));
  });

  root.addEventListener('click', onProjectClick);
}
