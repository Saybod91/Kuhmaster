import {
  clearFormError,
  collectLead,
  ensureHoneypot,
  sendLead,
  setFormBusy,
  showFormError,
} from '../../sourses/js/lead.js';

const TOTAL_STEPS = 5;

/** Подписи менеджера и прогресса для каждого шага квиза. */
const STEP_META = {
  1: {
    role: 'Руководитель проекта',
    hint: 'Начнём с формы кухни. Если пока не определились,<br>выберите «Нужен совет» — и мы поможем принять решение.',
  },
  2: {
    role: 'помогает с расчётом',
    hint: 'Длина кухни влияет на итоговую стоимость. Если точный размер неизвестен, выберите примерный вариант — его можно будет уточнить при замере.',
  },
  3: {
    role: 'поможет с выбором',
    hint: 'Фасады влияют на внешний вид и стоимость кухни. Можно выбрать отделку или оставить несколько вариантов.',
  },
  4: {
    role: 'поможет с расчётом',
    hint: 'Остался последний шаг — выберите, куда отправить предварительный расчёт. Звонить без спроса не будем.',
  },
  5: {
    role: 'поможет с расчётом',
    hint: 'Оставьте контакты — подготовлю расчёт по вашим параметрам.',
  },
};

/** Плейсхолдер третьего поля на шаге контактов в зависимости от канала. */
const HANDLE_PLACEHOLDER = {
  telegram: 'Ник пользователя в Telegram',
  max: 'Ник пользователя в MAX',
  vk: 'Ник или ссылка VK',
  email: 'Электронная почта',
};

/** Каналы, куда расчёт уходит по уже введённому телефону — отдельный ник не нужен. */
const CHANNELS_WITHOUT_HANDLE = new Set(['phone', 'whatsapp']);

/**
 * Нужно ли третье поле (ник или почта) для выбранного канала.
 * @param {string} [channel] - Значение radio `channel`.
 * @returns {boolean} true, если требуется ник или адрес электронной почты.
 */
function channelNeedsHandle(channel) {
  return Boolean(channel) && !CHANNELS_WITHOUT_HANDLE.has(channel);
}

/**
 * Возвращает активный fieldset шага.
 * @param {HTMLFormElement} form - Корневая форма квиза.
 * @param {number} step - Номер шага (1–5).
 * @returns {HTMLFieldSetElement|null} Fieldset шага или null.
 */
function getStep(form, step) {
  return form.querySelector(`[data-step="${step}"]`);
}

/**
 * Проверяет, выбран ли radio в текущем шаге.
 * @param {HTMLFieldSetElement} fieldset - Активный шаг.
 * @returns {boolean} true, если отмечен хотя бы один radio.
 */
function hasChoice(fieldset) {
  return Boolean(fieldset.querySelector('input[type="radio"]:checked'));
}

/**
 * Обновляет плейсхолдер и тип поля «ник / почта» под выбранный канал связи.
 * Для телефона и WhatsApp поле скрывается: достаточно номера с шага контактов.
 * @param {HTMLFormElement} form - Форма квиза.
 * @returns {void}
 */
function syncHandleField(form) {
  const channel = form.querySelector('input[name="channel"]:checked')?.value ?? 'telegram';
  const wrap = form.querySelector('[data-quiz-handle]');
  const input = wrap?.querySelector('input');
  if (!wrap || !input) return;

  const needsHandle = channelNeedsHandle(channel);
  wrap.hidden = !needsHandle;
  input.required = needsHandle;
  input.type = channel === 'email' ? 'email' : 'text';
  input.placeholder = HANDLE_PLACEHOLDER[channel] ?? HANDLE_PLACEHOLDER.telegram;
  input.autocomplete = channel === 'email' ? 'email' : 'nickname';
}

/**
 * Валидирует шаг 5: имя, телефон, согласие и контакт выбранного канала.
 * @param {HTMLFormElement} form - Форма квиза.
 * @returns {boolean} true, если поля заполнены.
 */
function validateContacts(form) {
  const name = form.querySelector('input[name="name"]')?.value.trim();
  const phone = form.querySelector('input[name="phone"]')?.value.trim();
  const agree = form.querySelector('input[name="agree"]')?.checked;
  const channel = form.querySelector('input[name="channel"]:checked')?.value;
  const handle = form.querySelector('input[name="handle"]')?.value.trim();

  if (!name || !phone || !agree) return false;
  if (channelNeedsHandle(channel) && !handle) return false;
  return true;
}

/**
 * Показывает нужный шаг, обновляет прогресс, подсказку Ивана и футер.
 * @param {HTMLFormElement} form - Форма квиза.
 * @param {number} step - Номер шага (1–5) или 6 для экрана благодарности.
 * @returns {void}
 */
function showStep(form, step) {
  clearFormError(form);
  const done = step > TOTAL_STEPS;
  form.dataset.quizStep = String(step);

  form.querySelectorAll('[data-step]').forEach((el) => {
    const active = Number(el.dataset.step) === step;
    el.classList.toggle('is-active', active);
    el.hidden = !active || done;
  });

  const progress = form.querySelector('[data-quiz-progress]');
  const manager = form.querySelector('[data-quiz-manager]');
  const footer = form.querySelector('[data-quiz-footer]');
  const legal = form.querySelector('[data-quiz-legal]');
  const doneEl = form.querySelector('[data-quiz-done]');
  const later = form.querySelector('[data-quiz-later]');
  const back = form.querySelector('[data-quiz-back]');
  const next = form.querySelector('[data-quiz-next]');
  const submit = form.querySelector('[data-quiz-submit]');

  if (progress) progress.hidden = done;
  if (manager) manager.hidden = done;
  if (footer) footer.hidden = done;
  if (legal) legal.hidden = done || step !== 5;
  if (doneEl) doneEl.hidden = !done;
  form.classList.toggle('quiz__card--contacts', !done && step === 5);

  if (done) return;

  const percent = Math.round((step / TOTAL_STEPS) * 100);
  const label = form.querySelector('[data-quiz-step-label]');
  const pct = form.querySelector('[data-quiz-step-percent]');
  const track = form.querySelector('[data-quiz-track]');
  const bar = form.querySelector('[data-quiz-bar]');
  const role = form.querySelector('.quiz-manager__role');
  const hint = form.querySelector('.quiz-manager__hint');
  const meta = STEP_META[step];

  if (label) label.textContent = `Шаг ${step} из ${TOTAL_STEPS}`;
  if (pct) pct.textContent = `${percent}%`;
  if (track) track.setAttribute('aria-valuenow', String(percent));
  if (bar) bar.style.width = `${percent}%`;
  if (role && meta) role.textContent = meta.role;
  if (hint && meta) hint.innerHTML = meta.hint;

  if (later) later.hidden = step !== 1;
  if (back) back.hidden = step === 1;
  if (next) next.hidden = step === 5;
  if (submit) submit.hidden = step !== 5;

  if (step === 5) syncHandleField(form);
}

/**
 * Переводит квиз на следующий шаг или блокирует переход без выбора.
 * @param {HTMLFormElement} form - Форма квиза.
 * @param {number} step - Текущий шаг.
 * @returns {number} Новый номер шага.
 */
function goNext(form, step) {
  const fieldset = getStep(form, step);
  if (!fieldset) return step;
  if (step < 5 && !hasChoice(fieldset)) {
    fieldset.classList.add('is-invalid');
    return step;
  }
  fieldset.classList.remove('is-invalid');
  const nextStep = step + 1;
  showStep(form, nextStep);
  return nextStep;
}

/**
 * Сбрасывает квиз на первый шаг, не трогая остальные формы на странице.
 * @param {HTMLFormElement} form - Форма квиза.
 * @returns {void}
 */
function resetQuiz(form) {
  form.reset();
  form.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
  showStep(form, 1);
  form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Навешивает шаги, валидацию и экран благодарности на одну карточку квиза.
 * Карточку можно вставить несколько раз: каждая форма живёт своей копией.
 * @param {HTMLFormElement} form - Элемент `[data-quiz]`.
 * @returns {void}
 */
function bindQuiz(form) {
  if (form.dataset.quizBound === '1') return;
  form.dataset.quizBound = '1';
  ensureHoneypot(form);
  let step = 1;
  let sending = false;
  showStep(form, step);

  form.addEventListener('click', (event) => {
    const next = event.target.closest('[data-quiz-next]');
    const back = event.target.closest('[data-quiz-back]');
    const reset = event.target.closest('[data-quiz-reset]');

    if (next) {
      event.preventDefault();
      step = goNext(form, step);
    } else if (back && step > 1) {
      event.preventDefault();
      step -= 1;
      showStep(form, step);
    } else if (reset) {
      event.preventDefault();
      step = 1;
      resetQuiz(form);
    }
  });

  form.addEventListener('change', (event) => {
    if (event.target.matches('input[type="radio"]')) {
      event.target.closest('[data-step]')?.classList.remove('is-invalid');
    }
    if (event.target.matches('input[name="channel"]')) {
      syncHandleField(form);
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (sending) return;
    if (step < 5) {
      step = goNext(form, step);
      return;
    }
    if (!validateContacts(form)) {
      getStep(form, 5)?.classList.add('is-invalid');
      return;
    }
    getStep(form, 5)?.classList.remove('is-invalid');
    clearFormError(form);
    sending = true;
    setFormBusy(form, true);
    try {
      await sendLead(collectLead(form, 'quiz'));
      step = 6;
      showStep(form, step);
    } catch (error) {
      showFormError(form, error instanceof Error ? error.message : 'Не получилось отправить. Позвоните +7 900 006-80-90');
    } finally {
      sending = false;
      setFormBusy(form, false);
    }
  });
}

/**
 * Инициализирует все квизы в области. Карточка подключается через
 * `<load src="components/quiz/quiz-card.html" />` в любую секцию или модалку.
 * @param {ParentNode} [scope=document] - Где искать `[data-quiz]`.
 * @returns {void}
 */
export function initQuiz(scope = document) {
  scope.querySelectorAll('[data-quiz]').forEach((form) => {
    if (form instanceof HTMLFormElement) bindQuiz(form);
  });
}
