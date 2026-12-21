/**
 * Форма статей в админке. Лента на сайте этой формой не подменяется.
 * @param {{ api: Function, uploadFile: Function }} deps - Общий fetch и загрузка файла.
 * @returns {{ prepare: () => Promise<void>, reset: () => void }} Открытие вкладки и сброс при выходе.
 */
export function bindArticles({ api, uploadFile }) {
  const listEl = document.querySelector('#article-list');
  const form = document.querySelector('#article-form');
  const formError = document.querySelector('#article-error');
  const formOk = document.querySelector('#article-ok');
  const saveButton = document.querySelector('#article-save');
  const removeButton = document.querySelector('#article-remove');
  const restoreButton = document.querySelector('#article-restore');
  const trashButton = document.querySelector('#article-show-deleted');
  const coverPreview = document.querySelector('#article-cover-preview');

  /** @type {string} Slug открытой статьи. Пустая строка — создание. */
  let editing = '';
  /** @type {string} Путь уже загруженной обложки. */
  let coverSrc = '';
  /** @type {boolean} Вкладку уже открывали в этой сессии страницы. */
  let opened = false;
  /** @type {boolean} Список показывает корзину. */
  let showingDeleted = false;

  /**
   * Текст ошибки статьи.
   * @param {string} code - Поле `error`.
   * @returns {string} Фраза.
   */
  function messageFor(code) {
    if (code === 'title') return 'Нужно название статьи.';
    if (code === 'date') return 'Дата должна быть в виде ГГГГ-ММ-ДД.';
    if (code === 'photos') return 'Обложка не сохранилась. Нужен jpg, png или webp.';
    if (code === 'slug') return 'Такой служебный адрес уже есть.';
    return 'Не получилось сохранить.';
  }

  /**
   * Показывает фразу или прячет абзац.
   * @param {HTMLElement} el - Абзац ошибки или успеха.
   * @param {string} text - Текст. Пустая строка прячет абзац.
   * @returns {void}
   */
  function setNote(el, text) {
    el.hidden = !text;
    el.textContent = text;
  }

  /**
   * Сегодняшняя локальная дата для поля карточки.
   * @returns {string} `ГГГГ-ММ-ДД`.
   */
  function todayLocal() {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
  }

  /**
   * Экранирует название для кнопки списка.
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
   * Очищает форму под новую статью.
   * @param {{ focus?: boolean }} [options] - `focus` ставит курсор в название.
   * @returns {void}
   */
  function blank(options = {}) {
    editing = '';
    coverSrc = '';
    form.reset();
    form.publishedOn.value = todayLocal();
    coverPreview.hidden = true;
    coverPreview.removeAttribute('src');
    removeButton.hidden = true;
    restoreButton.hidden = true;
    saveButton.textContent = 'Добавить статью';
    setNote(formError, '');
    setNote(formOk, '');
    if (options.focus) form.title.focus();
  }

  /**
   * Кладёт сохранённую статью в форму.
   * @param {object} article - Ответ `GET /api/admin/articles/:slug`.
   * @returns {void}
   */
  function fill(article) {
    editing = article.slug;
    coverSrc = article.cover || '';
    form.title.value = article.title;
    form.lead.value = article.lead || '';
    form.body.value = article.body || '';
    form.coverAlt.value = article.coverAlt || '';
    form.publishedOn.value = article.publishedOn || todayLocal();
    form.published.checked = Boolean(article.published);
    coverPreview.hidden = !coverSrc;
    if (coverSrc) {
      coverPreview.src = coverSrc;
      coverPreview.alt = article.coverAlt || '';
    }
    removeButton.hidden = Boolean(article.deletedAt);
    restoreButton.hidden = !article.deletedAt;
    saveButton.textContent = 'Сохранить';
    setNote(formError, '');
    setNote(formOk, '');
  }

  /**
   * Рисует список статей.
   * @param {object[]} articles - Краткие карточки.
   * @returns {void}
   */
  function renderList(articles) {
    listEl.replaceChildren();
    if (!articles.length) {
      const empty = document.createElement('li');
      empty.textContent = 'Пока пусто.';
      listEl.append(empty);
      return;
    }
    for (const article of articles) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      const mark = article.deletedAt ? ' · удалена' : '';
      button.innerHTML = `${escapeHtml(article.title)}<small>${escapeHtml(article.publishedOn || '')}${article.published ? ' · в базе отмечена' : ''}${mark}</small>`;
      button.addEventListener('click', () => open(article.slug));
      item.append(button);
      listEl.append(item);
    }
  }

  /**
   * Загружает список.
   * @returns {Promise<void>}
   */
  async function refresh() {
    const query = showingDeleted ? '?deleted=1' : '';
    const { data } = await api(`/api/admin/articles${query}`);
    renderList(data?.articles || []);
  }

  /**
   * Подпись кнопки корзины.
   * @returns {void}
   */
  function syncTrash() {
    trashButton.textContent = showingDeleted ? 'К рабочим' : 'Удалённые';
  }

  /**
   * Открывает статью на редактирование.
   * @param {string} slug - Служебный id.
   * @returns {Promise<void>}
   */
  async function open(slug) {
    const { status, data } = await api(`/api/admin/articles/${slug}`);
    if (status !== 200 || !data?.article) {
      setNote(formError, 'Статья не найдена.');
      return;
    }
    fill(data.article);
  }

  document.querySelector('#article-create').addEventListener('click', async () => {
    showingDeleted = false;
    syncTrash();
    blank({ focus: true });
    await refresh();
  });

  trashButton.addEventListener('click', async () => {
    showingDeleted = !showingDeleted;
    syncTrash();
    await refresh();
  });

  document.querySelector('#article-cover').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setNote(formError, '');
    try {
      coverSrc = await uploadFile(file, 'blog');
      coverPreview.src = coverSrc;
      coverPreview.hidden = false;
    } catch (error) {
      setNote(formError, error instanceof Error ? error.message : messageFor('photos'));
    }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setNote(formError, '');
    setNote(formOk, '');
    const payload = {
      title: form.title.value,
      lead: form.lead.value,
      body: form.body.value,
      cover: coverSrc,
      coverAlt: form.coverAlt.value,
      publishedOn: form.publishedOn.value,
      published: form.published.checked,
    };
    saveButton.disabled = true;
    const url = editing ? `/api/admin/articles/${editing}` : '/api/admin/articles';
    const method = editing ? 'PUT' : 'POST';
    const { status, data } = await api(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    saveButton.disabled = false;
    if (status !== 200 && status !== 201) {
      setNote(formError, messageFor(data?.error));
      return;
    }
    await refresh();
    if (data?.article) fill(data.article);
    setNote(formOk, 'Сохранено.');
  });

  removeButton.addEventListener('click', async () => {
    if (!editing || !window.confirm('Убрать статью в удалённые? Обложка останется.')) return;
    const { status, data } = await api(`/api/admin/articles/${editing}`, { method: 'DELETE' });
    if (status !== 200) {
      setNote(formError, messageFor(data?.error));
      return;
    }
    if (data?.article) fill(data.article);
    setNote(formOk, 'В удалённых.');
    await refresh();
  });

  restoreButton.addEventListener('click', async () => {
    if (!editing) return;
    const { status, data } = await api(`/api/admin/articles/${editing}/restore`, { method: 'POST' });
    if (status !== 200 || !data?.article) {
      setNote(formError, 'Не получилось восстановить.');
      return;
    }
    fill(data.article);
    setNote(formOk, 'Снова в списке.');
    await refresh();
  });

  return {
    /**
     * Первый заход открывает пустую форму, повторный только обновляет список.
     * @returns {Promise<void>}
     */
    async prepare() {
      if (!opened) {
        opened = true;
        blank({ focus: true });
      }
      await refresh();
    },
    /**
     * Сбрасывает черновик при выходе из админки.
     * @returns {void}
     */
    reset() {
      opened = false;
      showingDeleted = false;
      syncTrash();
      blank();
    },
  };
}
