const ENDPOINT = '/api/lead';
const FAIL = 'Не получилось отправить. Позвоните +7 900 006-80-90';
const CHECK = 'Проверьте имя, телефон и согласие на обработку данных.';
const RATE = 'Слишком много заявок подряд. Позвоните +7 900 006-80-90';

/**
 * Текст ошибки формы по коду ответа сервера.
 * @param {string} code - Поле `error` из JSON сервера.
 * @returns {string} Фраза для экрана.
 */
function messageFor(code) {
  if (code === 'rate') return RATE;
  if (code === 'name' || code === 'phone' || code === 'agree' || code === 'quiz' || code === 'bad') return CHECK;
  return FAIL;
}

/**
 * Собирает поля формы в тело `POST /api/lead`.
 * @param {HTMLFormElement} form - Форма квиза, модалки или секции контактов.
 * @param {'quiz'|'feedback'|'contact'} source - Какая форма отправила заявку.
 * @returns {object} JSON для сервера. Согласие — boolean.
 */
export function collectLead(form, source) {
  const data = new FormData(form);
  const str = (key) => String(data.get(key) ?? '').trim();
  const agree = data.get('agree');
  return {
    source,
    name: str('name'),
    phone: str('phone'),
    agree: agree === 'on' || agree === 'true' || agree === '1',
    page: `${location.pathname}${location.search}`.slice(0, 300),
    channel: str('channel'),
    handle: str('handle'),
    shape: str('shape'),
    length: str('length'),
    facade: str('facade'),
    kuh_hp: str('kuh_hp'),
  };
}

/**
 * Отправляет заявку на `/api/lead` и ждёт `{ ok: true }`.
 * @param {object} fields - Результат `collectLead`.
 * @returns {Promise<void>} Резолвится после ответа 2xx.
 * @throws {Error} С текстом для пользователя, если сеть или amo недоступны либо поля отклонены.
 * @sideEffect Ходит в сеть.
 */
export async function sendLead(fields) {
  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(fields),
    });
  } catch {
    throw new Error(FAIL);
  }
  if (!response.ok) {
    let code = '';
    try {
      const data = await response.json();
      code = typeof data.error === 'string' ? data.error : '';
    } catch {
      code = '';
    }
    throw new Error(messageFor(code));
  }
}

/**
 * Класс уже существующей типографики, чтобы текст ошибки не требовал новой вёрстки.
 * @param {HTMLFormElement} form - Форма.
 * @returns {string} Имя класса или пустая строка.
 */
function errorClass(form) {
  if (form.matches('[data-quiz]')) return 'quiz__hint';
  if (form.matches('[data-feedback-form]')) return 'feedback__lead';
  if (form.classList.contains('contact__form')) return 'contact__lead';
  return '';
}

/**
 * Куда вставить абзац ошибки: над кнопкой или над правовой строкой квиза.
 * @param {HTMLFormElement} form - Форма.
 * @returns {Element|null} Якорь для `before`.
 */
function errorAnchor(form) {
  if (form.matches('[data-quiz]')) return form.querySelector('[data-quiz-legal]');
  return form.querySelector('[type="submit"]');
}

/**
 * Показывает текст ошибки внутри формы.
 * @param {HTMLFormElement} form - Форма.
 * @param {string} message - Фраза для пользователя.
 * @returns {void}
 * @sideEffect Добавляет или обновляет `[data-lead-error]`.
 */
export function showFormError(form, message) {
  let el = form.querySelector('[data-lead-error]');
  if (!el) {
    el = document.createElement('p');
    el.dataset.leadError = '';
    el.setAttribute('role', 'alert');
    el.className = errorClass(form);
    const anchor = errorAnchor(form);
    if (anchor) anchor.before(el);
    else form.append(el);
  }
  el.hidden = false;
  el.textContent = message;
}

/**
 * Прячет текст ошибки, не удаляя узел.
 * @param {HTMLFormElement} form - Форма.
 * @returns {void}
 */
export function clearFormError(form) {
  const el = form.querySelector('[data-lead-error]');
  if (!el) return;
  el.hidden = true;
  el.textContent = '';
}

/**
 * Блокирует кнопку отправки на время запроса.
 * @param {HTMLFormElement} form - Форма.
 * @param {boolean} busy - true, пока ждём сервер.
 * @returns {void}
 */
export function setFormBusy(form, busy) {
  const button = form.querySelector('[type="submit"]');
  if (button instanceof HTMLButtonElement) button.disabled = busy;
  if (busy) form.setAttribute('aria-busy', 'true');
  else form.removeAttribute('aria-busy');
}

/**
 * Добавляет скрытое поле, которое человек не заполняет.
 * @param {HTMLFormElement} form - Форма.
 * @returns {void}
 * @sideEffect Дописывает `input[name=kuh_hp]`, если его ещё нет.
 */
export function ensureHoneypot(form) {
  if (form.querySelector('input[name="kuh_hp"]')) return;
  const input = document.createElement('input');
  input.type = 'text';
  input.name = 'kuh_hp';
  input.tabIndex = -1;
  input.autocomplete = 'off';
  input.className = 'visually-hidden';
  input.setAttribute('aria-hidden', 'true');
  form.append(input);
}

/**
 * Вешает отправку заявки на submit формы модалки или секции контактов.
 * Повторный вызов на той же форме ничего не делает.
 * @param {HTMLFormElement} form - Форма.
 * @param {'feedback'|'contact'} source - Источник для amoCRM.
 * @param {{ onSuccess?: () => void, validate?: () => boolean }} [hooks] - `onSuccess` после ответа 2xx. `validate` вместо `checkValidity`, если вернёт false — запрос не уходит.
 * @returns {void}
 * @sideEffect Слушатель submit, сеть, экран ошибки.
 */
export function bindLeadSubmit(form, source, hooks = {}) {
  if (form.dataset.leadBound === '1') return;
  form.dataset.leadBound = '1';
  ensureHoneypot(form);
  let sending = false;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (sending) return;
    if (typeof hooks.validate === 'function') {
      if (!hooks.validate()) return;
    } else if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    clearFormError(form);
    sending = true;
    setFormBusy(form, true);
    try {
      await sendLead(collectLead(form, source));
      if (typeof hooks.onSuccess === 'function') hooks.onSuccess();
    } catch (error) {
      showFormError(form, error instanceof Error ? error.message : FAIL);
    } finally {
      sending = false;
      setFormBusy(form, false);
    }
  });
}
