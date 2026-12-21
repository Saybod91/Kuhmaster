import { buildAmoBody, buildNote } from './lead.js';

/**
 * Создаёт сделку с контактом и дописывает примечание с ответами формы.
 * Воронку берёт из `AMO_PIPELINE_ID` или главную воронку аккаунта.
 * Ошибка примечания не отменяет уже созданную сделку.
 * @param {object} config - Субдомен, токен, необязательные id и `fetchImpl` для тестов.
 * @param {Record<string, unknown>} lead - Заявка после `validateLead`.
 * @returns {Promise<{ id: number }>} Id сделки в amoCRM.
 * @throws {Error} Если amo ответил ошибкой или не вернул id. У ошибки есть `code: 'unavailable'`.
 */
export async function pushLead(config, lead) {
  const pipelineId = await ensurePipeline(config);
  const created = await amoFetch(config, '/api/v4/leads/complex', buildAmoBody(lead, { ...config, pipelineId }));
  const row = Array.isArray(created) ? created[0] : created;
  const id = row?.id;
  if (!id) {
    const error = new Error('amo: пустой ответ');
    error.code = 'unavailable';
    throw error;
  }

  try {
    await amoFetch(config, `/api/v4/leads/${id}/notes`, [
      {
        note_type: 'common',
        params: { text: buildNote(lead) },
      },
    ]);
  } catch (error) {
    console.error('[lead] примечание не записалось', id, error.detail || error.message);
  }

  return { id };
}

/**
 * Возвращает id воронки и запоминает его на объекте конфига до рестарта процесса.
 * @param {object} config - Конфиг интеграции. Поле `pipelineId` дописывается при успехе.
 * @returns {Promise<number>} Id воронки.
 * @throws {Error} Если список воронок пуст или amo недоступен.
 */
async function ensurePipeline(config) {
  if (config.pipelineId) return config.pipelineId;
  const data = await amoFetch(config, '/api/v4/leads/pipelines', null, 'GET');
  const pipelines = data?._embedded?.pipelines ?? [];
  const main = pipelines.find((item) => item.is_main) || pipelines[0];
  if (!main?.id) {
    const error = new Error('amo: нет воронки');
    error.code = 'unavailable';
    throw error;
  }
  config.pipelineId = main.id;
  return main.id;
}

/**
 * Вызывает JSON-метод amoCRM v4. Токен уходит только в заголовке и в лог не пишется.
 * @param {object} config - `subdomain`, `token`, необязательный `fetchImpl`.
 * @param {string} path - Путь, начиная с `/api/v4`.
 * @param {object|object[]|null} body - Тело запроса. Для GET передаётся `null`.
 * @param {string} [method='POST'] - HTTP-метод.
 * @returns {Promise<object|array|null>} Разобранный JSON или `null` при пустом теле.
 * @throws {Error} На статусе не 2xx, пустом субдомене или не-JSON. `code` равен `unavailable`.
 */
async function amoFetch(config, path, body, method = 'POST') {
  if (!config.subdomain) {
    const error = new Error('amo: нет субдомена');
    error.code = 'unavailable';
    throw error;
  }

  const fetchImpl = config.fetchImpl || fetch;
  const response = await fetchImpl(`https://${config.subdomain}.amocrm.ru${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${config.token}`,
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });

  const text = await response.text();
  if (!response.ok) {
    const error = new Error(`amo ${response.status}`);
    error.code = 'unavailable';
    error.status = response.status;
    error.detail = text.slice(0, 500);
    throw error;
  }
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    const error = new Error('amo: не json');
    error.code = 'unavailable';
    throw error;
  }
}
