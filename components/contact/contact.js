import { bindLeadSubmit, clearFormError } from '../../sourses/js/lead.js';

/**
 * Прячет поля секции «Обсудите проект» и оставляет текст благодарности.
 * Каналы связи под формой остаются.
 * @param {HTMLFormElement} form - `.contact__form`.
 * @returns {void}
 */
function showThanks(form) {
  clearFormError(form);
  form.querySelectorAll('.contact__field, .contact__agree, .contact__submit').forEach((el) => {
    el.hidden = true;
  });
  const lead = form.querySelector('.contact__lead');
  if (lead) {
    lead.hidden = false;
    lead.textContent = 'Спасибо за заявку. Свяжусь в рабочее время, обычно в течение 15 минут.';
  }
}

/**
 * Отправляет секцию `#contact` на `/api/lead`. Экран «спасибо» только после ответа сервера.
 * @param {ParentNode} [scope=document] - Где искать `.contact__form`.
 * @returns {void}
 */
export function initContact(scope = document) {
  scope.querySelectorAll('.contact__form').forEach((form) => {
    if (!(form instanceof HTMLFormElement)) return;
    bindLeadSubmit(form, 'contact', {
      onSuccess() {
        showThanks(form);
      },
    });
  });
}
