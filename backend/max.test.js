import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLeadServer } from './http.js';
import { parseMaxPage } from './max.js';

const PAGE = {
  type: 'data',
  nodes: [null, {
    type: 'data',
    data: [
      null,
      { channel: 2, posts: 3 },
      { title: 4 },
      [5],
      'Канал',
      { id: 6, link: 7, createdAt: 8, text: 9, attachment: 10, isForward: 11 },
      'post-1',
      'https://max.ru/id742200089131_biz/abc',
      '2026-12-14T11:56:07.044Z',
      'Кухня для Ольги\n\nКороткий текст поста',
      [12],
      false,
      { attachmentType: 13, url: 14, width: 15, height: 16 },
      'PHOTO',
      'https://i.oneme.ru/i?r=abc',
      721,
      1280,
    ],
  }],
};

/**
 * Поднимает API на свободном порту с подменённым ответом MAX.
 * @param {unknown} body - JSON, который вернёт `fetchImpl`.
 * @param {number} [status=200] - Статус ответа MAX.
 * @returns {Promise<{ server: import('node:http').Server, port: number }>}
 */
function listen(body, status = 200) {
  const server = createLeadServer({
    env: { AMO_DRY_RUN: '1', ADMIN_PASSWORD: '' },
    maxCache: { at: 0, posts: null },
    fetchImpl: async () => ({
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    }),
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

/**
 * Останавливает тестовый сервер.
 * @param {import('node:http').Server} server - Сервер.
 * @returns {Promise<void>}
 */
function close(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

test('пост из одних фото остаётся в ленте', () => {
  const page = structuredClone(PAGE);
  page.nodes[1].data[9] = '';
  const [post] = parseMaxPage(page);
  assert.equal(post.title, 'Фото');
  assert.equal(post.photos.length, 1);
});

test('parseMaxPage достаёт заголовок, лид и фото из плоского JSON', () => {
  const [post] = parseMaxPage(PAGE);
  assert.equal(post.title, 'Кухня для Ольги');
  assert.equal(post.excerpt, 'Короткий текст поста');
  assert.equal(post.url, 'https://max.ru/id742200089131_biz/abc');
  assert.equal(post.photos[0].width, 721);
  assert.equal(post.photos[0].url, 'https://i.oneme.ru/i?r=abc');
});

test('GET /api/max/posts отдаёт ленту и держит её в кеше', async () => {
  let calls = 0;
  const server = createLeadServer({
    env: { AMO_DRY_RUN: '1', ADMIN_PASSWORD: '' },
    maxCache: { at: 0, posts: null },
    fetchImpl: async () => {
      calls += 1;
      return { ok: true, status: 200, json: async () => PAGE };
    },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  try {
    const first = await fetch(`http://127.0.0.1:${port}/api/max/posts`);
    const body = await first.json();
    assert.equal(first.status, 200);
    assert.equal(body.posts.length, 1);
    assert.equal(body.posts[0].title, 'Кухня для Ольги');
    const second = await fetch(`http://127.0.0.1:${port}/api/max/posts`);
    assert.equal(second.status, 200);
    assert.equal(calls, 1);
  } finally {
    await close(server);
  }
});

test('пустой ответ MAX даёт 502', async () => {
  const { server, port } = await listen({ type: 'data', nodes: [] }, 200);
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/max/posts`);
    assert.equal(response.status, 502);
  } finally {
    await close(server);
  }
});
