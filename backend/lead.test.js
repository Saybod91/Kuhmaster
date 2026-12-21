import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pushLead } from './amocrm.js';
import { createLeadServer, integrationMode, resolveConfig } from './http.js';
import { buildAmoBody, buildNote, normalizePhone, validateLead } from './lead.js';

/**
 * Поднимает сервер на свободном порту.
 * @param {object} [options] - Опции `createLeadServer`.
 * @returns {Promise<{ server: import('node:http').Server, port: number }>}
 */
function listen(options) {
  const server = createLeadServer(options);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

/**
 * Останавливает тестовый сервер.
 * @param {import('node:http').Server} server - Сервер `listen`.
 * @returns {Promise<void>}
 */
function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

/**
 * Шлёт JSON на локальный сервер заявок.
 * @param {number} port - Порт теста.
 * @param {object} body - Тело заявки.
 * @param {string} [origin] - Заголовок Origin.
 * @returns {Promise<Response>}
 */
function postLead(port, body, origin) {
  return fetch(`http://127.0.0.1:${port}/api/lead`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(origin ? { Origin: origin } : {}),
    },
    body: JSON.stringify(body),
  });
}

/** Заявка секции контактов с живым телефоном. */
const contactBody = {
  source: 'contact',
  name: 'Иван',
  phone: '8 (900) 006-80-90',
  agree: true,
  page: '/',
};

/** Заявка квиза со всеми ответами шагов. */
const quizBody = {
  source: 'quiz',
  name: 'Анна',
  phone: '9000068090',
  agree: true,
  page: '/calc.html',
  channel: 'telegram',
  handle: '@anna',
  shape: 'corner',
  length: '3-4',
  facade: 'matte',
};

test('normalizePhone приводит РФ-номера к +7', () => {
  assert.equal(normalizePhone('8 (900) 006-80-90'), '+79000068090');
  assert.equal(normalizePhone('+7 900 006 80 90'), '+79000068090');
  assert.equal(normalizePhone('9000068090'), '+79000068090');
  assert.equal(normalizePhone('123'), '');
  assert.equal(normalizePhone('+1 202 555 0123'), '');
});

test('validateLead отклоняет пустое согласие и мусор квиза', () => {
  assert.equal(validateLead({ ...contactBody, agree: false }).error, 'agree');
  assert.equal(validateLead({ ...contactBody, name: 'Я' }).error, 'name');
  assert.equal(validateLead({ ...quizBody, shape: 'hack' }).error, 'quiz');
  const ok = validateLead(quizBody);
  assert.equal(ok.ok, true);
  assert.equal(ok.lead.phone, '+79000068090');
  assert.equal(ok.lead.shapeLabel, 'Угловая');
  assert.equal(ok.lead.page, '/calc.html');
});

test('validateLead выкидывает чужой URL из страницы', () => {
  const ok = validateLead({ ...contactBody, page: 'https://evil.example/phish' });
  assert.equal(ok.ok, true);
  assert.equal(ok.lead.page, '');
});

test('buildNote и buildAmoBody несут телефон и ответы квиза', () => {
  const { lead } = validateLead(quizBody);
  lead.ip = '127.0.0.1';
  const note = buildNote(lead);
  assert.match(note, /Квиз расчёта/);
  assert.match(note, /Угловая/);
  assert.match(note, /3–4 метра/);
  assert.match(note, /Матовые/);
  assert.match(note, /@anna/);
  const [deal] = buildAmoBody(lead, { pipelineId: 5 });
  assert.equal(deal.name, 'Квиз · Анна');
  assert.equal(deal.pipeline_id, 5);
  assert.equal(deal._embedded.contacts[0].custom_fields_values[0].values[0].value, '+79000068090');
});

test('resolveConfig режет субдомен с путём и не светит токен в mode', () => {
  const config = resolveConfig({
    env: {
      AMO_SUBDOMAIN: 'https://evil.com/x',
      AMO_ACCESS_TOKEN: '',
      AMO_DRY_RUN: '0',
    },
  });
  assert.equal(config.subdomain, '');
  assert.equal(integrationMode(config), 'unconfigured');
  const live = resolveConfig({
    env: { AMO_SUBDOMAIN: 'Kuh-Master', AMO_ACCESS_TOKEN: 'tok', AMO_DRY_RUN: '0' },
  });
  assert.equal(live.subdomain, 'kuh-master');
  assert.equal(integrationMode(live), 'live');
});

test('dry-run принимает заявку и не зовёт amo', async () => {
  let pushed = 0;
  const { server, port } = await listen({
    env: { AMO_DRY_RUN: '1', AMO_SUBDOMAIN: '', AMO_ACCESS_TOKEN: '' },
    pushLead: async () => {
      pushed += 1;
      return { id: 1 };
    },
  });
  try {
    const health = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.deepEqual(await health.json(), { ok: true, mode: 'dry-run' });
    const response = await postLead(port, contactBody);
    assert.equal(response.status, 200);
    assert.equal(pushed, 0);
  } finally {
    await close(server);
  }
});

test('без токена сервер отвечает 503', async () => {
  const { server, port } = await listen({
    env: { AMO_DRY_RUN: '0', AMO_SUBDOMAIN: '', AMO_ACCESS_TOKEN: '' },
  });
  try {
    const response = await postLead(port, contactBody);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error, 'unavailable');
  } finally {
    await close(server);
  }
});

test('живой режим передаёт нормализованный телефон в pushLead', async () => {
  let got;
  const { server, port } = await listen({
    env: { AMO_DRY_RUN: '0', AMO_SUBDOMAIN: 'demo', AMO_ACCESS_TOKEN: 'tok' },
    pushLead: async (_config, lead) => {
      got = lead;
      return { id: 3 };
    },
  });
  try {
    const response = await postLead(port, quizBody);
    assert.equal(response.status, 200);
    assert.equal(got.phone, '+79000068090');
    assert.equal(got.shapeLabel, 'Угловая');
    assert.equal(got.channelLabel, 'Telegram');
  } finally {
    await close(server);
  }
});

test('ловушка отвечает 200 и в amo не ходит', async () => {
  let pushed = 0;
  const { server, port } = await listen({
    env: { AMO_DRY_RUN: '0', AMO_SUBDOMAIN: 'demo', AMO_ACCESS_TOKEN: 'tok' },
    pushLead: async () => {
      pushed += 1;
      return { id: 1 };
    },
  });
  try {
    const response = await postLead(port, { ...contactBody, kuh_hp: 'spam' });
    assert.equal(response.status, 200);
    assert.equal(pushed, 0);
  } finally {
    await close(server);
  }
});

test('чужой Origin получает 403', async () => {
  const { server, port } = await listen({
    env: { AMO_DRY_RUN: '1', AMO_SUBDOMAIN: '', AMO_ACCESS_TOKEN: '' },
  });
  try {
    const response = await postLead(port, contactBody, 'https://evil.example');
    assert.equal(response.status, 403);
  } finally {
    await close(server);
  }
});

test('лимит с одного IP отвечает 429', async () => {
  const { server, port } = await listen({
    env: { AMO_DRY_RUN: '1', AMO_SUBDOMAIN: '', AMO_ACCESS_TOKEN: '' },
    rateLimit: 2,
  });
  try {
    assert.equal((await postLead(port, contactBody)).status, 200);
    assert.equal((await postLead(port, contactBody)).status, 200);
    assert.equal((await postLead(port, contactBody)).status, 429);
  } finally {
    await close(server);
  }
});

test('pushLead создаёт сделку, сам берёт главную воронку и пишет примечание', async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : null, auth: init.headers.Authorization });
    if (url.endsWith('/api/v4/leads/pipelines')) {
      return new Response(JSON.stringify({ _embedded: { pipelines: [{ id: 9, is_main: true }] } }), { status: 200 });
    }
    if (url.endsWith('/api/v4/leads/complex')) {
      return new Response(JSON.stringify([{ id: 77, contact_id: 8 }]), { status: 200 });
    }
    if (url.endsWith('/api/v4/leads/77/notes')) {
      return new Response(JSON.stringify([{ id: 1 }]), { status: 200 });
    }
    throw new Error(url);
  };
  const { lead } = validateLead(quizBody);
  const config = { subdomain: 'demo', token: 'secret-token', fetchImpl };
  const first = await pushLead(config, lead);
  const second = await pushLead(config, lead);
  assert.equal(first.id, 77);
  assert.equal(second.id, 77);
  const pipelines = calls.filter((call) => call.url.endsWith('/pipelines'));
  assert.equal(pipelines.length, 1);
  assert.equal(calls[1].url, 'https://demo.amocrm.ru/api/v4/leads/complex');
  assert.equal(calls[1].auth, 'Bearer secret-token');
  assert.equal(calls[1].body[0].pipeline_id, 9);
  assert.match(calls[2].body[0].params.text, /Угловая/);
  assert.equal(calls[2].body[0].params.text.includes('secret-token'), false);
});

test('pushLead на 401 не пишет токен в сообщение', async () => {
  const fetchImpl = async () => new Response('{"title":"Unauthorized"}', { status: 401 });
  const { lead } = validateLead(contactBody);
  await assert.rejects(
    () => pushLead({ subdomain: 'demo', token: 'secret-token', pipelineId: 1, fetchImpl }, lead),
    (error) => error.code === 'unavailable' && error.status === 401 && !String(error.message).includes('secret-token'),
  );
});
