import assert from 'node:assert/strict';
import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createLeadServer } from './http.js';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

/**
 * Поднимает админку на временных базе и папке картинок.
 * @param {string} [password] - Пароль входа. Пустая строка — админка не настроена.
 * @returns {Promise<{ server: import('node:http').Server, port: number, dir: string }>}
 */
function listen(password = 'secret') {
  const dir = mkdtempSync(join(tmpdir(), 'kuh-admin-'));
  const server = createLeadServer({
    env: {
      ADMIN_PASSWORD: password,
      AMO_DRY_RUN: '0',
      AMO_SUBDOMAIN: '',
      AMO_ACCESS_TOKEN: '',
    },
    dbPath: join(dir, 't.sqlite'),
    mediaRoot: join(dir, 'works'),
    blogRoot: join(dir, 'blog'),
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port, dir });
    });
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

/**
 * Достаёт cookie сессии из ответа входа.
 * @param {Response} response - Ответ login.
 * @returns {string} Заголовок Cookie.
 */
function sessionCookie(response) {
  const raw = response.headers.getSetCookie?.() || [];
  const pair = raw.map((item) => item.split(';')[0]).find((item) => item.startsWith('kuh_admin='));
  return pair || '';
}

test('без пароля вход закрыт', async () => {
  const { server, port } = await listen('');
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'secret' }),
    });
    assert.equal(response.status, 503);
  } finally {
    await close(server);
  }
});

test('страница /admin отдаёт форму входа', async () => {
  const { server, port } = await listen();
  try {
    const response = await fetch(`http://127.0.0.1:${port}/admin`);
    const html = await response.text();
    assert.equal(response.status, 200);
    assert.match(html, /Админка/);
    assert.match(html, /bathrooms/);
    assert.match(html, /closets/);
    assert.match(html, /furniture/);
    assert.match(html, /Корпусная мебель/);
    assert.match(html, /Избранные работы/);
    assert.match(html, /Где показать/);
    assert.match(html, /показывать на сайте/);
    assert.match(html, /На главной/);
    assert.match(html, /На странице направления/);
    assert.match(html, /Убрать обложку/);
    assert.match(html, /Добавить фото/);
    assert.match(html, /Статьи/);
    assert.match(html, /Введите название/);
    assert.match(html, /Введите описание/);
    assert.match(html, /Введите текст/);
    assert.doesNotMatch(html, /Светлая кухня/);
  } finally {
    await close(server);
  }
});

test('после входа проект сохраняется с параметрами ванной', async () => {
  const { server, port, dir } = await listen();
  try {
    const denied = await fetch(`http://127.0.0.1:${port}/api/admin/projects`);
    assert.equal(denied.status, 401);

    const login = await fetch(`http://127.0.0.1:${port}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'secret' }),
    });
    assert.equal(login.status, 200);
    const cookie = sessionCookie(login);

    const boundary = '----kuh';
    const body = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      PNG,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const uploaded = await fetch(`http://127.0.0.1:${port}/api/admin/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}`, Cookie: cookie },
      body,
    });
    assert.equal(uploaded.status, 201);
    const { src } = await uploaded.json();
    assert.match(src, /\/sourses\/img\/works\/_incoming\//);

    const created = await fetch(`http://127.0.0.1:${port}/api/admin/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        category: 'bathrooms',
        title: 'Тумба с раковиной',
        lead: 'Влагостойкий корпус',
        cover: src,
        coverAlt: 'Тумба',
        specs: [{ name: 'Раковина', value: 'Накладная' }],
        photos: [],
        placement: 'featured',
        showOnHome: true,
        showOnDirection: true,
      }),
    });
    assert.equal(created.status, 201);
    const { project } = await created.json();
    assert.equal(project.slug, 'tumba-s-rakovinoi');
    assert.equal(project.placement, 'featured');
    assert.equal(project.showOnHome, true);
    assert.equal(project.showOnDirection, true);
    assert.equal(project.specs[0].name, 'Раковина');
    assert.match(project.cover, /\/sourses\/img\/works\/tumba-s-rakovinoi\//);
    assert.equal(project.cover.includes('посёлок') || project.title.includes('Анапа'), false);

    const frameUpload = await fetch(`http://127.0.0.1:${port}/api/admin/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}`, Cookie: cookie },
      body,
    });
    assert.equal(frameUpload.status, 201);
    const frame = await frameUpload.json();
    const withPhoto = await fetch(`http://127.0.0.1:${port}/api/admin/projects/${project.slug}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        category: 'bathrooms',
        title: 'Тумба с раковиной',
        lead: 'Влагостойкий корпус',
        cover: project.cover,
        coverAlt: 'Тумба',
        specs: [{ name: 'Раковина', value: 'Накладная' }],
        photos: [{ src: frame.src, alt: 'Фасад', caption: '' }],
        placement: 'featured',
        showOnHome: true,
        showOnDirection: true,
      }),
    });
    assert.equal(withPhoto.status, 200);
    const savedPhoto = (await withPhoto.json()).project;
    assert.equal(savedPhoto.photos.length, 1);
    assert.match(savedPhoto.photos[0].src, /\/sourses\/img\/works\/tumba-s-rakovinoi\//);

    const withoutPhoto = await fetch(`http://127.0.0.1:${port}/api/admin/projects/${project.slug}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        category: 'bathrooms',
        title: 'Тумба с раковиной',
        cover: project.cover,
        specs: [{ name: 'Раковина', value: 'Накладная' }],
        photos: [],
        placement: 'featured',
        showOnHome: true,
        showOnDirection: true,
      }),
    });
    assert.equal(withoutPhoto.status, 200);
    assert.equal((await withoutPhoto.json()).project.photos.length, 0);

    const furniture = await fetch(`http://127.0.0.1:${port}/api/admin/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        category: 'furniture',
        title: 'Комод в спальню',
        specs: [{ name: 'Материал', value: 'ЛДСП' }],
        photos: [],
      }),
    });
    assert.equal(furniture.status, 201);
    assert.equal((await furniture.json()).project.category, 'furniture');

    const page = await fetch(`http://127.0.0.1:${port}/admin`, { headers: { Cookie: cookie } });
    assert.match(await page.text(), /Новый проект/);
    assert.ok(dir);
  } finally {
    await close(server);
  }
});

test('статья сохраняет текст, дату и обложку в каталоге блога', async () => {
  const { server, port } = await listen();
  try {
    const denied = await fetch(`http://127.0.0.1:${port}/api/admin/articles`);
    assert.equal(denied.status, 401);

    const login = await fetch(`http://127.0.0.1:${port}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'secret' }),
    });
    const cookie = sessionCookie(login);
    const boundary = '----kuhblog';
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="bucket"\r\n\r\nblog\r\n`),
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      PNG,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const uploaded = await fetch(`http://127.0.0.1:${port}/api/admin/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}`, Cookie: cookie },
      body,
    });
    assert.equal(uploaded.status, 201);
    const { src } = await uploaded.json();
    assert.match(src, /\/sourses\/img\/blog\/_incoming\//);

    const created = await fetch(`http://127.0.0.1:${port}/api/admin/articles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        title: 'Глубина полки',
        lead: 'Для книг хватает 250–300 мм.',
        body: '## Полка\n\nОбычная книга стоит на полке 250–300 мм.',
        cover: src,
        coverAlt: 'Полка',
        publishedOn: '2026-11-17',
        published: false,
      }),
    });
    assert.equal(created.status, 201);
    const { article } = await created.json();
    assert.equal(article.slug, 'glubina-polki');
    assert.equal(article.publishedOn, '2026-11-17');
    assert.match(article.body, /## Полка\n\nОбычная книга/);
    assert.match(article.cover, /\/sourses\/img\/blog\/glubina-polki\//);

    const list = await fetch(`http://127.0.0.1:${port}/api/admin/articles`, { headers: { Cookie: cookie } });
    const listed = await list.json();
    assert.equal(listed.articles[0].slug, 'glubina-polki');

    const bad = await fetch(`http://127.0.0.1:${port}/api/admin/articles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ title: ' ', publishedOn: 'вчера' }),
    });
    assert.equal(bad.status, 400);
  } finally {
    await close(server);
  }
});

test('удаление прячет запись и оставляет файл, восстановление возвращает её', async () => {
  const { server, port, dir } = await listen();
  try {
    const login = await fetch(`http://127.0.0.1:${port}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'secret' }),
    });
    const cookie = sessionCookie(login);
    const boundary = '----kuhbin';
    const body = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      PNG,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const uploaded = await fetch(`http://127.0.0.1:${port}/api/admin/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}`, Cookie: cookie },
      body,
    });
    const { src } = await uploaded.json();
    const created = await fetch(`http://127.0.0.1:${port}/api/admin/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({
        category: 'closets',
        title: 'Пенал',
        cover: src,
        specs: [{ name: 'Тип', value: 'Пенал' }],
      }),
    });
    const { project } = await created.json();
    const fileName = project.cover.split('/').pop();
    const filePath = join(dir, 'works', project.slug, fileName);

    const removed = await fetch(`http://127.0.0.1:${port}/api/admin/projects/${project.slug}`, {
      method: 'DELETE',
      headers: { Cookie: cookie },
    });
    assert.equal(removed.status, 200);
    const hidden = await removed.json();
    assert.ok(hidden.project.deletedAt);
    assert.equal(existsSync(filePath), true);

    const live = await fetch(`http://127.0.0.1:${port}/api/admin/projects`, { headers: { Cookie: cookie } });
    assert.equal((await live.json()).projects.some((item) => item.slug === project.slug), false);
    const bin = await fetch(`http://127.0.0.1:${port}/api/admin/projects?deleted=1`, { headers: { Cookie: cookie } });
    assert.equal((await bin.json()).projects.some((item) => item.slug === project.slug), true);

    const restored = await fetch(`http://127.0.0.1:${port}/api/admin/projects/${project.slug}/restore`, {
      method: 'POST',
      headers: { Cookie: cookie },
    });
    assert.equal(restored.status, 200);
    assert.equal((await restored.json()).project.deletedAt, null);
    const again = await fetch(`http://127.0.0.1:${port}/api/admin/projects`, { headers: { Cookie: cookie } });
    assert.equal((await again.json()).projects.some((item) => item.slug === project.slug), true);

    const article = await fetch(`http://127.0.0.1:${port}/api/admin/articles`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ title: 'Черновик полки', publishedOn: '2026-12-18' }),
    });
    const { article: saved } = await article.json();
    const drop = await fetch(`http://127.0.0.1:${port}/api/admin/articles/${saved.slug}`, {
      method: 'DELETE',
      headers: { Cookie: cookie },
    });
    assert.equal(drop.status, 200);
    const articleLive = await fetch(`http://127.0.0.1:${port}/api/admin/articles`, { headers: { Cookie: cookie } });
    assert.equal((await articleLive.json()).articles.some((item) => item.slug === saved.slug), false);
    const back = await fetch(`http://127.0.0.1:${port}/api/admin/articles/${saved.slug}/restore`, {
      method: 'POST',
      headers: { Cookie: cookie },
    });
    assert.equal(back.status, 200);
  } finally {
    await close(server);
  }
});
