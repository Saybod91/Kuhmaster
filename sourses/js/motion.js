/**
 * Показывает блок появления и вложенную сетку со staggerom.
 * @param {Element} el - Узел `[data-reveal]` или `[data-reveal-stagger]`.
 * @returns {void}
 */
function reveal(el) {
  el.classList.add('is-in');
  el.querySelectorAll('[data-reveal-stagger]').forEach((group) => {
    group.classList.add('is-in');
  });
}

/**
 * Вешает появление секций и сеток при входе в кадр.
 * Без JS блоки остаются видимыми (класс `js` на `html` не ставится).
 * @param {ParentNode} [scope=document] - Где искать маркеры.
 * @returns {void}
 */
export function initMotion(scope = document) {
  const nodes = [...scope.querySelectorAll('[data-reveal], [data-reveal-stagger]')];
  if (!nodes.length) return;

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
    { threshold: 0.14, rootMargin: '0px 0px -8% 0px' },
  );

  nodes.forEach((node) => io.observe(node));
}
