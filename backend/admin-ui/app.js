import { bindArticles } from './articles.js';

const PLACEMENTS = {
  works: 'Работы',
  featured: 'Избранные',
};

const CATEGORIES = {
  kitchens: 'Кухни',
  kids: 'Детские',
  wardrobes: 'Гардеробные',
  bathrooms: 'Ванные',
  closets: 'Шкафы',
  furniture: 'Корпусная мебель',
};

const EXTRA = {
  kitchens: ['Форма', 'Столешница', 'Мойка и смеситель', 'Остров', 'Техника'],
  kids: ['Компоновка'],
  wardrobes: ['Проём'],
  bathrooms: ['Компоновка', 'Столешница', 'Раковина', 'Техника'],
  closets: ['Компоновка', 'Двери', 'Глубина'],
  furniture: ['Компоновка', 'Материал'],
};

const loginView = document.querySelector('#login');
const appView = document.querySelector('#app');
const loginForm = document.querySelector('#login-form');
const loginError = document.querySelector('#login-error');
const listEl = document.querySelector('#list');
const form = document.querySelector('#form');
const formError = document.querySelector('#form-error');
const formOk = document.querySelector('#form-ok');
const specsEl = document.querySelector('#specs');
const photosEl = document.querySelector('#photos');
const saveButton = document.querySelector('#save');
const removeButton = document.querySelector('#remove');
const restoreButton = document.querySelector('#restore');
const trashButton = document.querySelector('#show-deleted');
const coverPreview = document.querySelector('#cover-preview');
const removeCoverButton = document.querySelector('#remove-cover');

/** @type {string} Slug открытого проекта. Пустая строка — создание. */
let editing = '';
/** @type {boolean} Список показывает корзину. */
let showingDeleted = false;
/** @type {string} Путь уже загруженной обложки. */
let coverSrc = '';

/**
 * Имена параметров для категории: тип, особенности раздела, затем общие.
 * @param {string} category - Ключ категории.
 * @returns {string[]} Подписи строк паспорта.
 */
function hintsFor(category) {
  return ['Тип', ...(EXTRA[category] || []), 'Фасады', 'Наполнение', 'Освещение'];
}

/**
 * Текст ошибки API для экрана.
 * @param {string} code - Поле `error`.
 * @returns {string} Фраза.
 */
function messageFor(code) {
  if (code === 'auth') return 'Неверный пароль.';
  if (code === 'unconfigured') return 'В .env нет ADMIN_PASSWORD.';
  if (code === 'rate') return 'Слишком много попыток. Подождите.';
  if (code === 'title') return 'Нужно название изделия.';
  if (code === 'category') return 'Выберите категорию.';
  if (code === 'placement') return 'Выберите, где показать: Работы или Избранные работы.';
  if (code === 'specs') return 'У параметра заполните и имя, и значение.';
  if (code === 'photos') return 'Кадр не сохранился. Нужен jpg, png или webp.';
  if (code === 'slug') return 'Такой служебный адрес уже есть.';
  return 'Не получилось сохранить.';
}

/**
 * Показывает фразу в абзаце или прячет его.
 * @param {HTMLElement} el - Абзац ошибки или успеха.
 * @param {string} text - Текст. Пустая строка прячет абзац.
 * @returns {void}
 */
function setNote(el, text) {
  el.hidden = !text;
  el.textContent = text;
}

/**
 * Запрос к API админки с cookie сессии.
 * @param {string} url - Путь.
 * @param {RequestInit} [options] - Метод и тело.
 * @returns {Promise<{ status: number, data: any }>} Статус и JSON, если он есть.
 */
async function api(url, options = {}) {
  const response = await fetch(url, { credentials: 'same-origin', ...options });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { status: response.status, data };
}

/**
 * Загружает один файл и возвращает путь в каталоге работ.
 * @param {File} file - Картинка с диска.
 * @param {'works'|'blog'} [bucket='works'] - Куда класть файл до сохранения записи.
 * @returns {Promise<string>} Путь `/sourses/img/works/_incoming/...` или `/sourses/img/blog/_incoming/...`.
 * @throws {Error} Если сервер отклонил файл.
 */
async function uploadFile(file, bucket = 'works') {
  const body = new FormData();
  body.append('bucket', bucket);
  body.append('file', file);
  const { status, data } = await api('/api/admin/uploads', { method: 'POST', body });
  if (status !== 201 || !data?.src) throw new Error(messageFor(data?.error || 'photos'));
  return data.src;
}

/**
 * Добавляет пустую строку параметра.
 * @param {string} [name] - Имя параметра.
 * @param {string} [value] - Значение.
 * @returns {void}
 */
function addSpec(name = '', value = '') {
  const row = document.createElement('div');
  row.className = 'spec';
  row.innerHTML = `
    <input type="text" name="specName" placeholder="Введите параметр" maxlength="80">
    <input type="text" name="specValue" placeholder="Введите значение" maxlength="500">
    <button type="button" class="ghost">Убрать</button>
  `;
  row.querySelector('[name="specName"]').value = name;
  row.querySelector('[name="specValue"]').value = value;
  row.querySelector('button').addEventListener('click', () => row.remove());
  specsEl.append(row);
}

/**
 * Собирает заполненные параметры. Пара с одним пустым полем считается ошибкой на сервере.
 * @returns {{ name: string, value: string }[]} Пары.
 */
function readSpecs() {
  return [...specsEl.querySelectorAll('.spec')].map((row) => ({
    name: row.querySelector('[name="specName"]').value.trim(),
    value: row.querySelector('[name="specValue"]').value.trim(),
  })).filter((item) => item.value);
}

/**
 * Все значения параметров пустые: можно подменить набор под категорию.
 * @returns {boolean} true, если пользователь ещё не вписал значения.
 */
function specsUntouched() {
  const rows = [...specsEl.querySelectorAll('.spec')];
  return rows.every((row) => !row.querySelector('[name="specValue"]').value.trim());
}

/**
 * Ставит рекомендуемые параметры выбранной категории.
 * @returns {void}
 */
function fillSpecs() {
  const category = form.category.value;
  specsEl.replaceChildren();
  hintsFor(category).forEach((name) => addSpec(name, ''));
}

/**
 * Добавляет кадр в форму.
 * @param {{ src: string, alt?: string, caption?: string }} photo - Уже загруженный путь.
 * @returns {void}
 */
function addPhoto(photo) {
  const row = document.createElement('div');
  row.className = 'photo';
  row.dataset.src = photo.src;
  row.innerHTML = `
    <div class="photo-head">
      <img alt="">
      <button type="button" class="ghost">Убрать кадр</button>
    </div>
    <label>Подпись к кадру <input type="text" name="photoAlt" maxlength="200" placeholder="Введите подпись"></label>
    <label>Короткая подпись <input type="text" name="photoCaption" maxlength="200" placeholder="Введите подпись"></label>
  `;
  const img = row.querySelector('img');
  img.src = photo.src;
  img.alt = photo.alt || '';
  row.querySelector('[name="photoAlt"]').value = photo.alt || '';
  row.querySelector('[name="photoCaption"]').value = photo.caption || '';
  row.querySelector('button').addEventListener('click', () => {
    row.remove();
    persistPhotos();
  });
  photosEl.append(row);
}

/**
 * Показывает или прячет превью обложки и кнопку снятия.
 * @returns {void}
 */
function syncCover() {
  coverPreview.hidden = !coverSrc;
  removeCoverButton.hidden = !coverSrc;
  if (coverSrc) coverPreview.src = coverSrc;
  else coverPreview.removeAttribute('src');
}

/**
 * Сохраняет текущую форму проекта. Для новой записи создаёт slug.
 * @returns {Promise<boolean>} true, если сервер принял запись.
 * @sideEffect Пишет проект, перерисовывает форму и список.
 */
async function saveProject() {
  setNote(formError, '');
  setNote(formOk, '');
  const payload = {
    placement: form.placement.value,
    showOnHome: form.showOnHome.checked,
    showOnDirection: form.showOnDirection.checked,
    category: form.category.value,
    title: form.title.value,
    lead: form.lead.value,
    cover: coverSrc,
    coverAlt: form.coverAlt.value,
    sort: Number(form.sort.value || 0),
    published: form.published.checked,
    specs: readSpecs(),
    photos: readPhotos(),
  };
  saveButton.disabled = true;
  const url = editing ? `/api/admin/projects/${editing}` : '/api/admin/projects';
  const method = editing ? 'PUT' : 'POST';
  const { status, data } = await api(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  saveButton.disabled = false;
  if (status !== 200 && status !== 201) {
    setNote(formError, messageFor(data?.error));
    return false;
  }
  await refreshList();
  if (data?.project) fillForm(data.project);
  setNote(formOk, 'Сохранено.');
  return true;
}

/**
 * На уже сохранённом проекте сразу пишет добавленный или снятый кадр.
 * У новой записи кадры остаются в форме до первого сохранения.
 * @returns {Promise<void>}
 */
async function persistPhotos() {
  if (!editing) return;
  await saveProject();
}

/**
 * Кадры из формы.
 * @returns {{ src: string, alt: string, caption: string }[]} Список.
 */
function readPhotos() {
  return [...photosEl.querySelectorAll('.photo')].map((row) => ({
    src: row.dataset.src,
    alt: row.querySelector('[name="photoAlt"]').value.trim(),
    caption: row.querySelector('[name="photoCaption"]').value.trim(),
  }));
}

/**
 * Очищает форму под новый проект.
 * @returns {void}
 */
function blankForm() {
  editing = '';
  coverSrc = '';
  form.reset();
  specsEl.replaceChildren();
  photosEl.replaceChildren();
  syncCover();
  removeButton.hidden = true;
  restoreButton.hidden = true;
  saveButton.textContent = 'Добавить проект';
  setNote(formError, '');
  setNote(formOk, '');
  fillSpecs();
}

/**
 * Кладёт сохранённый проект в форму.
 * @param {object} project - Ответ `GET /api/admin/projects/:slug`.
 * @returns {void}
 */
function fillForm(project) {
  editing = project.slug;
  coverSrc = project.cover || '';
  form.placement.value = project.placement === 'featured' ? 'featured' : 'works';
  form.showOnHome.checked = Boolean(project.showOnHome);
  form.showOnDirection.checked = Boolean(project.showOnDirection);
  form.category.value = project.category;
  form.title.value = project.title;
  form.lead.value = project.lead || '';
  form.coverAlt.value = project.coverAlt || '';
  form.sort.value = String(project.sort ?? 0);
  form.published.checked = Boolean(project.published);
  specsEl.replaceChildren();
  (project.specs || []).forEach((item) => addSpec(item.name, item.value));
  if (!project.specs?.length) fillSpecs();
  photosEl.replaceChildren();
  (project.photos || []).forEach((photo) => addPhoto(photo));
  syncCover();
  coverPreview.alt = project.coverAlt || '';
  removeButton.hidden = Boolean(project.deletedAt);
  restoreButton.hidden = !project.deletedAt;
  saveButton.textContent = 'Сохранить';
  setNote(formError, '');
  setNote(formOk, '');
}

/**
 * Подпись мест показа для строки списка.
 * @param {{ showOnHome?: boolean, showOnDirection?: boolean }} project - Краткая карточка.
 * @returns {string} «главная», «направление» или оба через запятую. Пустая строка, если нигде.
 */
function placesLabel(project) {
  const places = [];
  if (project.showOnHome) places.push('главная');
  if (project.showOnDirection) places.push('направление');
  return places.join(', ');
}

/**
 * Рисует список проектов.
 * @param {object[]} projects - Краткие карточки.
 * @returns {void}
 */
function renderList(projects) {
  listEl.replaceChildren();
  if (!projects.length) {
    const empty = document.createElement('li');
    empty.textContent = 'Пока пусто.';
    listEl.append(empty);
    return;
  }
  for (const project of projects) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    const mark = project.deletedAt ? ' · удалён' : '';
    const place = PLACEMENTS[project.placement] || PLACEMENTS.works;
    const places = placesLabel(project);
    button.innerHTML = `${escapeHtml(project.title)}<small>${escapeHtml(place)} · ${CATEGORIES[project.category] || project.category}${places ? ` · ${escapeHtml(places)}` : ''}${project.published ? ' · в базе отмечен' : ''}${mark}</small>`;
    button.addEventListener('click', () => openProject(project.slug));
    item.append(button);
    listEl.append(item);
  }
}

/**
 * Экранирует текст для вставки в кнопку списка.
 * @param {string} value - Название.
 * @returns {string} Безопасная строка.
 */
function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/**
 * Загружает список.
 * @returns {Promise<void>}
 */
async function refreshList() {
  const query = showingDeleted ? '?deleted=1' : '';
  const { data } = await api(`/api/admin/projects${query}`);
  renderList(data?.projects || []);
}

/**
 * Подпись кнопки корзины.
 * @returns {void}
 */
function syncTrash() {
  trashButton.textContent = showingDeleted ? 'К рабочим' : 'Удалённые';
}

/**
 * Открывает проект на редактирование.
 * @param {string} slug - Служебный id.
 * @returns {Promise<void>}
 */
async function openProject(slug) {
  const { status, data } = await api(`/api/admin/projects/${slug}`);
  if (status !== 200 || !data?.project) {
    setNote(formError, 'Проект не найден.');
    return;
  }
  fillForm(data.project);
}

/**
 * Вход или форма, если сессия уже есть.
 * @returns {Promise<void>}
 */
async function boot() {
  const { status } = await api('/api/admin/session');
  if (status === 200) showApp();
  else showLogin();
}

/** @type {{ prepare: () => Promise<void>, reset: () => void }|null} */
let articleScreen = null;

const projectsView = document.querySelector('#projects-view');
const articlesView = document.querySelector('#articles-view');
const navProjects = document.querySelector('#nav-projects');
const navArticles = document.querySelector('#nav-articles');
const screenTitle = document.querySelector('#screen-title');

/**
 * Показывает форму входа.
 * @returns {void}
 */
function showLogin() {
  loginView.hidden = false;
  appView.hidden = true;
  articleScreen?.reset();
}

/**
 * Оставляет на экране проекты.
 * @returns {void}
 */
function showProjects() {
  projectsView.hidden = false;
  articlesView.hidden = true;
  navProjects.setAttribute('aria-current', 'page');
  navArticles.removeAttribute('aria-current');
  screenTitle.textContent = 'Проекты';
}

/**
 * Оставляет на экране статьи и подгружает список.
 * @returns {Promise<void>}
 */
async function showArticles() {
  projectsView.hidden = true;
  articlesView.hidden = false;
  navArticles.setAttribute('aria-current', 'page');
  navProjects.removeAttribute('aria-current');
  screenTitle.textContent = 'Статьи';
  await articleScreen.prepare();
}

/**
 * Прячет вход и открывает форму нового проекта.
 * @returns {Promise<void>}
 */
async function showApp() {
  loginView.hidden = true;
  appView.hidden = false;
  showProjects();
  blankForm();
  form.title.focus();
  await refreshList();
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  setNote(loginError, '');
  const password = new FormData(loginForm).get('password');
  const { status, data } = await api('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  if (status !== 200) {
    setNote(loginError, messageFor(data?.error || 'auth'));
    return;
  }
  await showApp();
});

document.querySelector('#logout').addEventListener('click', async () => {
  await api('/api/admin/logout', { method: 'POST' });
  showLogin();
});

navProjects.addEventListener('click', () => showProjects());
navArticles.addEventListener('click', () => showArticles());

document.querySelector('#create').addEventListener('click', async () => {
  showingDeleted = false;
  syncTrash();
  blankForm();
  await refreshList();
});

trashButton.addEventListener('click', async () => {
  showingDeleted = !showingDeleted;
  syncTrash();
  await refreshList();
});
document.querySelector('#fill-specs').addEventListener('click', () => {
  if (!specsUntouched() && !window.confirm('Подставить параметры заново? Заполненные значения сотрутся.')) return;
  fillSpecs();
});
document.querySelector('#add-spec').addEventListener('click', () => addSpec());

form.category.addEventListener('change', () => {
  if (specsUntouched()) fillSpecs();
});

document.querySelector('#cover-file').addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  setNote(formError, '');
  try {
    coverSrc = await uploadFile(file);
    syncCover();
    await persistPhotos();
  } catch (error) {
    setNote(formError, error instanceof Error ? error.message : messageFor('photos'));
  }
});

removeCoverButton.addEventListener('click', async () => {
  coverSrc = '';
  syncCover();
  await persistPhotos();
});

document.querySelector('#add-photo').addEventListener('click', () => {
  document.querySelector('#photo-file').click();
});

document.querySelector('#photo-file').addEventListener('change', async (event) => {
  const files = [...(event.target.files || [])];
  event.target.value = '';
  for (const file of files) {
    try {
      const src = await uploadFile(file);
      addPhoto({ src, alt: '', caption: '' });
    } catch (error) {
      setNote(formError, error instanceof Error ? error.message : messageFor('photos'));
      break;
    }
  }
  await persistPhotos();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  await saveProject();
});

removeButton.addEventListener('click', async () => {
  if (!editing || !window.confirm('Убрать проект в удалённые? Картинки останутся.')) return;
  const { status, data } = await api(`/api/admin/projects/${editing}`, { method: 'DELETE' });
  if (status !== 200) {
    setNote(formError, messageFor(data?.error));
    return;
  }
  if (data?.project) fillForm(data.project);
  setNote(formOk, 'В удалённых.');
  await refreshList();
});

restoreButton.addEventListener('click', async () => {
  if (!editing) return;
  const { status, data } = await api(`/api/admin/projects/${editing}/restore`, { method: 'POST' });
  if (status !== 200 || !data?.project) {
    setNote(formError, 'Не получилось восстановить.');
    return;
  }
  fillForm(data.project);
  setNote(formOk, 'Снова в списке.');
  await refreshList();
});

articleScreen = bindArticles({ api, uploadFile });
boot();
