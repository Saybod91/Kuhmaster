/** Подписи источников заявки в примечании сделки. */
const SOURCE_LABEL = {
  quiz: 'Квиз расчёта',
  feedback: 'Модалка «Обсудим ваш проект»',
  contact: 'Секция «Обсудите проект»',
};

/** Префикс названия сделки в amoCRM. */
const TITLE = {
  quiz: 'Квиз',
  feedback: 'Заявка с сайта',
  contact: 'Обсудить проект',
};

/** Ответы шага «форма кухни» — значения radio `shape`. */
const SHAPE_LABEL = {
  straight: 'Прямая',
  corner: 'Угловая',
  'u-shape': 'П-образная',
  island: 'С островом',
  advice: 'Нужен совет',
};

/** Ответы шага «длина» — значения radio `length`. */
const LENGTH_LABEL = {
  'to-3': 'До 3 метров',
  '3-4': '3–4 метра',
  '4-5': '4–5 метров',
  '5-6': '5–6 метров',
  'over-6': 'Более 6 метров',
};

/** Ответы шага «фасады» — значения radio `facade`. */
const FACADE_LABEL = {
  gloss: 'Глянцевые',
  matte: 'Матовые',
  wood: 'Под дерево',
  mix: 'Сочетание нескольких отделок',
  advice: 'Нужен совет',
};

/** Каналы шага 4 квиза — значения radio `channel`. */
const CHANNEL_LABEL = {
  telegram: 'Telegram',
  whatsapp: 'WhatsApp',
  max: 'MAX',
  vk: 'ВКонтакте',
  phone: 'Телефон',
  email: 'Электронная почта',
};

/** Каналы, которым хватает телефона: отдельный ник или почта не нужны. */
const CHANNELS_WITHOUT_HANDLE = new Set(['phone', 'whatsapp']);

/**
 * Убирает управляющие символы и обрезает строку.
 * @param {unknown} value - Сырое значение из JSON.
 * @param {number} max - Максимальная длина результата.
 * @returns {string} Очищенная строка или пустая строка.
 */
export function cleanText(value, max) {
  if (value == null) return '';
  return String(value)
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);
}

/**
 * Приводит телефон к виду `+7XXXXXXXXXX`.
 * Принимает 10 цифр, 11 цифр с 7 или 8, скобки и пробелы.
 * @param {unknown} value - Телефон как его ввели в форму.
 * @returns {string} Нормализованный номер или пустая строка, если это не РФ-номер.
 * @example
 * normalizePhone('8 (900) 006-80-90');
 * // '+79000068090'
 */
export function normalizePhone(value) {
  let digits = cleanText(value, 40).replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('8')) digits = `7${digits.slice(1)}`;
  if (digits.length === 10) digits = `7${digits}`;
  if (digits.length !== 11 || !digits.startsWith('7')) return '';
  return `+${digits}`;
}

/**
 * Оставляет в имени буквы и пробелы, требует минимум две буквы.
 * @param {unknown} value - Имя из формы.
 * @returns {string} Имя или пустая строка, если оно не проходит проверку.
 */
export function cleanName(value) {
  const text = cleanText(value, 80).replace(/\s+/g, ' ').trim();
  const letters = text.match(/[A-Za-zА-Яа-яЁё]/g);
  if (!letters || letters.length < 2) return '';
  return text;
}

/**
 * Оставляет только путь страницы сайта, без чужого URL.
 * @param {unknown} value - `pathname` + `search`, которые прислал браузер.
 * @returns {string} Путь, начинающийся с `/`, или пустая строка.
 */
export function cleanPage(value) {
  const text = cleanText(value, 300);
  if (!text.startsWith('/') || text.startsWith('//') || text.includes('\\') || text.includes('://')) return '';
  return text;
}

/**
 * Субдомен amoCRM: только латиница, цифры и дефис.
 * Отсекает URL и путь, чтобы запрос нельзя было увести на чужой хост.
 * @param {unknown} value - Значение `AMO_SUBDOMAIN`.
 * @returns {string} Субдомен в нижнем регистре или пустая строка.
 */
export function sanitizeSubdomain(value) {
  const text = cleanText(value, 64).toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(text)) return '';
  return text;
}

/**
 * Нужен ли ник или почта для канала квиза.
 * @param {string} channel - Значение radio `channel`.
 * @returns {boolean} true для Telegram, MAX, VK и почты.
 */
function channelNeedsHandle(channel) {
  return Boolean(channel) && !CHANNELS_WITHOUT_HANDLE.has(channel);
}

/**
 * Проверяет адрес почты без лишней строгости: есть `@` и точка в домене.
 * @param {string} value - Уже очищенная строка.
 * @returns {boolean} true, если строка похожа на email.
 */
function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * Проверяет тело заявки и собирает поля для amoCRM.
 * Ответы квиза берутся только из белого списка текущих radio.
 * @param {unknown} body - Разобранный JSON `POST /api/lead`.
 * @returns {{ ok: true, lead: object } | { ok: false, error: string }} Заявка или код ошибки для клиента.
 * @example
 * validateLead({ source: 'contact', name: 'Иван', phone: '89000068090', agree: true, page: '/' });
 */
export function validateLead(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'bad' };
  }

  const source = body.source;
  if (source !== 'quiz' && source !== 'feedback' && source !== 'contact') {
    return { ok: false, error: 'bad' };
  }
  if (body.agree !== true) return { ok: false, error: 'agree' };

  const name = cleanName(body.name);
  if (!name) return { ok: false, error: 'name' };

  const phone = normalizePhone(body.phone);
  if (!phone) return { ok: false, error: 'phone' };

  /** @type {Record<string, unknown>} */
  const lead = {
    source,
    sourceLabel: SOURCE_LABEL[source],
    name,
    phone,
    email: '',
    page: cleanPage(body.page),
    channel: '',
    channelLabel: '',
    handle: '',
    shape: '',
    shapeLabel: '',
    length: '',
    lengthLabel: '',
    facade: '',
    facadeLabel: '',
    ip: '',
    sentAt: new Date(),
  };

  if (source !== 'quiz') return { ok: true, lead };

  const channel = typeof body.channel === 'string' ? body.channel : '';
  const shape = typeof body.shape === 'string' ? body.shape : '';
  const length = typeof body.length === 'string' ? body.length : '';
  const facade = typeof body.facade === 'string' ? body.facade : '';
  if (!CHANNEL_LABEL[channel] || !SHAPE_LABEL[shape] || !LENGTH_LABEL[length] || !FACADE_LABEL[facade]) {
    return { ok: false, error: 'quiz' };
  }

  lead.channel = channel;
  lead.channelLabel = CHANNEL_LABEL[channel];
  lead.shape = shape;
  lead.shapeLabel = SHAPE_LABEL[shape];
  lead.length = length;
  lead.lengthLabel = LENGTH_LABEL[length];
  lead.facade = facade;
  lead.facadeLabel = FACADE_LABEL[facade];

  const handle = cleanText(body.handle, 120);
  if (channelNeedsHandle(channel)) {
    if (!handle) return { ok: false, error: 'quiz' };
    if (channel === 'email' && !isEmail(handle)) return { ok: false, error: 'quiz' };
    lead.handle = handle;
    if (channel === 'email') lead.email = handle;
  }

  return { ok: true, lead };
}

/**
 * Название сделки: источник и имя, не длиннее лимита amoCRM.
 * @param {{ source: string, name: string }} lead - Проверенная заявка.
 * @returns {string} Название для `leads/complex`.
 */
export function leadTitle(lead) {
  const prefix = TITLE[lead.source] || 'Заявка с сайта';
  return `${prefix} · ${lead.name}`.slice(0, 200);
}

/**
 * Текст примечания: менеджер видит ответы квиза без отдельных полей в amo.
 * @param {Record<string, unknown>} lead - Проверенная заявка, IP уже проставлен.
 * @returns {string} Многострочный текст примечания.
 */
export function buildNote(lead) {
  const lines = [
    `Источник: ${lead.sourceLabel}`,
    `Страница: ${lead.page || '—'}`,
    `Имя: ${lead.name}`,
    `Телефон: ${lead.phone}`,
  ];
  if (lead.channelLabel) lines.push(`Канал: ${lead.channelLabel}`);
  if (lead.handle) lines.push(`Контакт канала: ${lead.handle}`);
  if (lead.shapeLabel) lines.push(`Форма кухни: ${lead.shapeLabel}`);
  if (lead.lengthLabel) lines.push(`Длина: ${lead.lengthLabel}`);
  if (lead.facadeLabel) lines.push(`Фасады: ${lead.facadeLabel}`);
  if (lead.ip) lines.push(`IP: ${lead.ip}`);
  const sentAt = lead.sentAt instanceof Date ? lead.sentAt : new Date();
  lines.push(`Время: ${formatMoscow(sentAt)}`);
  return lines.join('\n');
}

/**
 * Форматирует время заявки в зоне Анапы.
 * @param {Date} date - Момент приёма заявки на сервере.
 * @returns {string} Дата и время для примечания.
 */
function formatMoscow(date) {
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/**
 * Тег сделки по источнику формы.
 * @param {string} source - `quiz`, `feedback` или `contact`.
 * @returns {string} Короткий тег amoCRM.
 */
function tagFor(source) {
  if (source === 'quiz') return 'квиз';
  if (source === 'feedback') return 'модалка';
  return 'заявка';
}

/**
 * Тело `POST /api/v4/leads/complex`: сделка и контакт одним запросом.
 * Телефон и почта идут в стандартные поля контакта по `field_code`.
 * @param {Record<string, unknown>} lead - Проверенная заявка.
 * @param {{ pipelineId?: number, statusId?: number, responsibleUserId?: number }} config - Необязательные id из `.env`.
 * @returns {object[]} Массив из одной сделки, как ждёт amoCRM.
 */
export function buildAmoBody(lead, config) {
  const fields = [
    {
      field_code: 'PHONE',
      values: [{ value: lead.phone, enum_code: 'MOB' }],
    },
  ];
  if (lead.email) {
    fields.push({
      field_code: 'EMAIL',
      values: [{ value: lead.email, enum_code: 'WORK' }],
    });
  }

  /** @type {Record<string, unknown>} */
  const item = {
    name: leadTitle(lead),
    _embedded: {
      contacts: [
        {
          name: lead.name,
          custom_fields_values: fields,
        },
      ],
      tags: [{ name: 'сайт' }, { name: tagFor(String(lead.source)) }],
    },
  };
  if (config.pipelineId) item.pipeline_id = config.pipelineId;
  if (config.statusId) item.status_id = config.statusId;
  if (config.responsibleUserId) item.responsible_user_id = config.responsibleUserId;
  return [item];
}
