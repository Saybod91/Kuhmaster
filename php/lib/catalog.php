<?php
/**
 * Проекты и статьи в MySQL. Поля те же, что у админки на Node.
 */

/**
 * Slug из названия.
 *
 * @param string $title Название.
 * @return string
 */
function kuh_slug_from_title($title)
{
    $map = array(
        'а' => 'a', 'б' => 'b', 'в' => 'v', 'г' => 'g', 'д' => 'd', 'е' => 'e', 'ё' => 'e',
        'ж' => 'zh', 'з' => 'z', 'и' => 'i', 'й' => 'i', 'к' => 'k', 'л' => 'l', 'м' => 'm',
        'н' => 'n', 'о' => 'o', 'п' => 'p', 'р' => 'r', 'с' => 's', 'т' => 't', 'у' => 'u',
        'ф' => 'f', 'х' => 'h', 'ц' => 'c', 'ч' => 'ch', 'ш' => 'sh', 'щ' => 'sch', 'ъ' => '',
        'ы' => 'y', 'ь' => '', 'э' => 'e', 'ю' => 'yu', 'я' => 'ya',
    );
    $lower = function_exists('mb_strtolower') ? mb_strtolower($title, 'UTF-8') : strtolower($title);
    $chars = preg_split('//u', $lower, -1, PREG_SPLIT_NO_EMPTY);
    $out = '';
    foreach ($chars as $char) {
        $out .= isset($map[$char]) ? $map[$char] : $char;
    }
    $slug = trim(preg_replace('/[^a-z0-9]+/', '-', $out), '-');
    $slug = substr($slug, 0, 60);
    return $slug !== '' ? $slug : 'project';
}

/**
 * Свободный slug в таблице.
 *
 * @param PDO    $pdo   База.
 * @param string $table projects или articles.
 * @param string $base  Желаемый slug.
 * @return string
 */
function kuh_unique_slug($pdo, $table, $base)
{
    $sql = $table === 'articles'
        ? 'SELECT 1 FROM articles WHERE slug = ?'
        : 'SELECT 1 FROM projects WHERE slug = ?';
    $stmt = $pdo->prepare($sql);
    $stmt->execute(array($base));
    if (!$stmt->fetch()) {
        return $base;
    }
    for ($n = 2; $n < 1000; $n++) {
        $next = substr($base . '-' . $n, 0, 70);
        $stmt->execute(array($next));
        if (!$stmt->fetch()) {
            return $next;
        }
    }
    return substr($base . '-' . time(), 0, 70);
}

/**
 * Путь картинки только внутри заданного префикса.
 *
 * @param mixed  $value  Поле.
 * @param string $prefix /sourses/img/works/ или /sourses/img/blog/.
 * @return string|null Путь, пустая строка или null, если путь чужой.
 */
function kuh_src($value, $prefix)
{
    $text = kuh_strip_src(kuh_line($value, 300));
    if ($text === '') {
        return '';
    }
    if (!kuh_starts($text, $prefix) || strpos($text, '..') !== false || strpos($text, '\\') !== false || strpos($text, '://') !== false) {
        return null;
    }
    return $text;
}

/**
 * Проверяет проект.
 *
 * @param mixed $body JSON.
 * @param bool  $needSlug Требовать slug.
 * @return array
 */
function kuh_validate_project($body, $needSlug)
{
    if (!is_array($body)) {
        return array('ok' => false, 'error' => 'bad');
    }
    $categories = array('kitchens', 'kids', 'wardrobes', 'bathrooms', 'closets', 'furniture');
    $category = isset($body['category']) ? $body['category'] : '';
    if (!in_array($category, $categories, true)) {
        return array('ok' => false, 'error' => 'category');
    }
    $title = kuh_line(isset($body['title']) ? $body['title'] : '', 160);
    if (!preg_match('/[A-Za-zА-Яа-яЁё0-9]/u', $title) || (function_exists('mb_strlen') ? mb_strlen($title, 'UTF-8') : strlen($title)) < 2) {
        return array('ok' => false, 'error' => 'title');
    }
    $placement = isset($body['placement']) ? $body['placement'] : '';
    if ($placement === '' || $placement === null) {
        $placement = 'works';
    }
    if ($placement !== 'works' && $placement !== 'featured') {
        return array('ok' => false, 'error' => 'placement');
    }
    $specs = kuh_specs(isset($body['specs']) ? $body['specs'] : array());
    if ($specs === null) {
        return array('ok' => false, 'error' => 'specs');
    }
    $photos = kuh_photos(isset($body['photos']) ? $body['photos'] : array(), '/sourses/img/works/');
    if ($photos === null) {
        return array('ok' => false, 'error' => 'photos');
    }
    $cover = kuh_src(isset($body['cover']) ? $body['cover'] : '', '/sourses/img/works/');
    if ($cover === null) {
        $cover = '';
    }
    $slug = kuh_clean_slug(isset($body['slug']) ? $body['slug'] : '');
    if ($needSlug && $slug === '') {
        return array('ok' => false, 'error' => 'slug');
    }
    $sort = isset($body['sort']) ? (int) $body['sort'] : 0;
    if ($sort > 9999) {
        $sort = 9999;
    }
    if ($sort < -9999) {
        $sort = -9999;
    }
    return array('ok' => true, 'value' => array(
        'slug' => $slug,
        'category' => $category,
        'title' => $title,
        'lead' => kuh_text(isset($body['lead']) ? $body['lead'] : '', 4000),
        'cover' => $cover,
        'coverAlt' => kuh_line(isset($body['coverAlt']) ? $body['coverAlt'] : '', 200),
        'sort' => $sort,
        'published' => isset($body['published']) && $body['published'] === true,
        'placement' => $placement,
        'showOnHome' => isset($body['showOnHome']) && $body['showOnHome'] === true,
        'showOnDirection' => isset($body['showOnDirection']) && $body['showOnDirection'] === true,
        'specs' => $specs,
        'photos' => $photos,
    ));
}

/**
 * Параметры проекта.
 *
 * @param mixed $value Массив пар.
 * @return array|null
 */
function kuh_specs($value)
{
    if ($value === null) {
        return array();
    }
    if (!is_array($value) || count($value) > 40) {
        return null;
    }
    $specs = array();
    foreach ($value as $item) {
        if (!is_array($item)) {
            return null;
        }
        $name = kuh_line(isset($item['name']) ? $item['name'] : '', 80);
        $specValue = kuh_line(isset($item['value']) ? $item['value'] : '', 500);
        if ($name === '' && $specValue === '') {
            continue;
        }
        if ($name === '' || $specValue === '') {
            return null;
        }
        $specs[] = array('name' => $name, 'value' => $specValue);
    }
    return $specs;
}

/**
 * Кадры.
 *
 * @param mixed  $value  Массив.
 * @param string $prefix Префикс пути.
 * @return array|null
 */
function kuh_photos($value, $prefix)
{
    if ($value === null) {
        return array();
    }
    if (!is_array($value) || count($value) > 24) {
        return null;
    }
    $photos = array();
    foreach ($value as $item) {
        if (!is_array($item)) {
            return null;
        }
        $src = kuh_src(isset($item['src']) ? $item['src'] : '', $prefix);
        if ($src === null) {
            $src = '';
        }
        $alt = kuh_line(isset($item['alt']) ? $item['alt'] : '', 200);
        $caption = kuh_line(isset($item['caption']) ? $item['caption'] : '', 200);
        if ($src === '' && $alt === '' && $caption === '') {
            continue;
        }
        if ($src === '') {
            return null;
        }
        $photos[] = array('src' => $src, 'alt' => $alt, 'caption' => $caption);
    }
    return $photos;
}

/**
 * Slug из латиницы и дефиса.
 *
 * @param mixed $value Поле.
 * @return string
 */
function kuh_clean_slug($value)
{
    $text = strtolower(kuh_line($value, 70));
    if ($text === '' || !preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $text)) {
        return '';
    }
    return $text;
}

/**
 * Список проектов.
 *
 * @param PDO  $pdo     База.
 * @param bool $deleted Корзина.
 * @return array
 */
function kuh_list_projects($pdo, $deleted)
{
    $where = $deleted ? 'deleted_at IS NOT NULL' : 'deleted_at IS NULL';
    $order = $deleted ? 'deleted_at DESC' : 'sort ASC, title ASC';
    $rows = $pdo->query(
        'SELECT slug, category, title, cover, cover_alt AS coverAlt, sort, published, placement,
                show_on_home AS showOnHome, show_on_direction AS showOnDirection,
                deleted_at AS deletedAt, updated_at AS updatedAt
         FROM projects WHERE ' . $where . ' ORDER BY ' . $order
    )->fetchAll();
    $out = array();
    foreach ($rows as $row) {
        $row['sort'] = (int) $row['sort'];
        $out[] = kuh_flags($row);
    }
    return $out;
}

/**
 * Один проект с параметрами и кадрами.
 *
 * @param PDO    $pdo  База.
 * @param string $slug Slug.
 * @return array|null
 */
function kuh_get_project($pdo, $slug)
{
    $stmt = $pdo->prepare(
        'SELECT id, slug, category, title, `lead`, cover, cover_alt AS coverAlt, sort, published, placement,
                show_on_home AS showOnHome, show_on_direction AS showOnDirection,
                deleted_at AS deletedAt, created_at AS createdAt, updated_at AS updatedAt
         FROM projects WHERE slug = ?'
    );
    $stmt->execute(array($slug));
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    $id = (int) $row['id'];
    unset($row['id']);
    $row['sort'] = (int) $row['sort'];
    $specs = $pdo->prepare('SELECT name, value FROM project_specs WHERE project_id = ? ORDER BY sort ASC, id ASC');
    $specs->execute(array($id));
    $photos = $pdo->prepare('SELECT src, alt, caption FROM project_photos WHERE project_id = ? ORDER BY sort ASC, id ASC');
    $photos->execute(array($id));
    $row['specs'] = $specs->fetchAll();
    $row['photos'] = $photos->fetchAll();
    return kuh_flags($row);
}

/**
 * Создаёт проект.
 *
 * @param PDO   $pdo   База.
 * @param array $value Проверенные поля.
 * @return array
 */
function kuh_create_project($pdo, $value)
{
    $slug = kuh_unique_slug($pdo, 'projects', $value['slug'] !== '' ? $value['slug'] : kuh_slug_from_title($value['title']));
    $now = kuh_now();
    $pdo->beginTransaction();
    $stmt = $pdo->prepare(
        'INSERT INTO projects (slug, category, title, `lead`, cover, cover_alt, sort, published, placement, show_on_home, show_on_direction, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute(array(
        $slug, $value['category'], $value['title'], $value['lead'], $value['cover'], $value['coverAlt'],
        $value['sort'], $value['published'] ? 1 : 0, $value['placement'],
        $value['showOnHome'] ? 1 : 0, $value['showOnDirection'] ? 1 : 0, $now, $now,
    ));
    kuh_write_children($pdo, (int) $pdo->lastInsertId(), $value);
    $pdo->commit();
    return kuh_get_project($pdo, $slug);
}

/**
 * Обновляет проект. Slug не меняется.
 *
 * @param PDO    $pdo   База.
 * @param string $slug  Текущий slug.
 * @param array  $value Поля.
 * @return array|null
 */
function kuh_update_project($pdo, $slug, $value)
{
    $current = $pdo->prepare('SELECT id FROM projects WHERE slug = ?');
    $current->execute(array($slug));
    $row = $current->fetch();
    if (!$row) {
        return null;
    }
    $id = (int) $row['id'];
    $pdo->beginTransaction();
    $stmt = $pdo->prepare(
        'UPDATE projects SET category = ?, title = ?, `lead` = ?, cover = ?, cover_alt = ?, sort = ?, published = ?,
         placement = ?, show_on_home = ?, show_on_direction = ?, updated_at = ? WHERE id = ?'
    );
    $stmt->execute(array(
        $value['category'], $value['title'], $value['lead'], $value['cover'], $value['coverAlt'], $value['sort'],
        $value['published'] ? 1 : 0, $value['placement'], $value['showOnHome'] ? 1 : 0,
        $value['showOnDirection'] ? 1 : 0, kuh_now(), $id,
    ));
    $pdo->prepare('DELETE FROM project_specs WHERE project_id = ?')->execute(array($id));
    $pdo->prepare('DELETE FROM project_photos WHERE project_id = ?')->execute(array($id));
    kuh_write_children($pdo, $id, $value);
    $pdo->commit();
    return kuh_get_project($pdo, $slug);
}

/**
 * Пишет параметры и кадры.
 *
 * @param PDO   $pdo       База внутри транзакции.
 * @param int   $projectId Id проекта.
 * @param array $value     Списки specs и photos.
 * @return void
 */
function kuh_write_children($pdo, $projectId, $value)
{
    $spec = $pdo->prepare('INSERT INTO project_specs (project_id, name, value, sort) VALUES (?, ?, ?, ?)');
    foreach ($value['specs'] as $index => $item) {
        $spec->execute(array($projectId, $item['name'], $item['value'], $index));
    }
    $photo = $pdo->prepare('INSERT INTO project_photos (project_id, src, alt, caption, sort) VALUES (?, ?, ?, ?, ?)');
    foreach ($value['photos'] as $index => $item) {
        $photo->execute(array($projectId, $item['src'], $item['alt'], $item['caption'], $index));
    }
}

/**
 * Прячет проект. Повторное удаление уже скрытой записи не считается успехом.
 *
 * @param PDO    $pdo  База.
 * @param string $slug Slug.
 * @return bool
 */
function kuh_delete_project($pdo, $slug)
{
    $stmt = $pdo->prepare('UPDATE projects SET deleted_at = ?, updated_at = ? WHERE slug = ? AND deleted_at IS NULL');
    $now = kuh_now();
    $stmt->execute(array($now, $now, $slug));
    return $stmt->rowCount() === 1;
}

/**
 * Возвращает проект из корзины.
 *
 * @param PDO    $pdo  База.
 * @param string $slug Slug.
 * @return array|null
 */
function kuh_restore_project($pdo, $slug)
{
    $stmt = $pdo->prepare('UPDATE projects SET deleted_at = NULL, updated_at = ? WHERE slug = ? AND deleted_at IS NOT NULL');
    $stmt->execute(array(kuh_now(), $slug));
    if ($stmt->rowCount() !== 1) {
        return null;
    }
    return kuh_get_project($pdo, $slug);
}

/**
 * Проверяет статью.
 *
 * @param mixed $body JSON.
 * @param bool  $needSlug Требовать slug.
 * @return array
 */
function kuh_validate_article($body, $needSlug)
{
    if (!is_array($body)) {
        return array('ok' => false, 'error' => 'bad');
    }
    $title = kuh_line(isset($body['title']) ? $body['title'] : '', 180);
    if (!preg_match('/[A-Za-zА-Яа-яЁё0-9]/u', $title) || (function_exists('mb_strlen') ? mb_strlen($title, 'UTF-8') : strlen($title)) < 2) {
        return array('ok' => false, 'error' => 'title');
    }
    $publishedOn = kuh_date(isset($body['publishedOn']) ? $body['publishedOn'] : '');
    if ($publishedOn === null) {
        return array('ok' => false, 'error' => 'date');
    }
    $cover = kuh_src(isset($body['cover']) ? $body['cover'] : '', '/sourses/img/blog/');
    if ($cover === null) {
        return array('ok' => false, 'error' => 'photos');
    }
    $slug = kuh_clean_slug(isset($body['slug']) ? $body['slug'] : '');
    if ($needSlug && $slug === '') {
        return array('ok' => false, 'error' => 'slug');
    }
    return array('ok' => true, 'value' => array(
        'slug' => $slug,
        'title' => $title,
        'lead' => kuh_line(isset($body['lead']) ? $body['lead'] : '', 2000),
        'body' => kuh_article_body(isset($body['body']) ? $body['body'] : '', 40000),
        'cover' => $cover,
        'coverAlt' => kuh_line(isset($body['coverAlt']) ? $body['coverAlt'] : '', 200),
        'publishedOn' => $publishedOn !== '' ? $publishedOn : gmdate('Y-m-d'),
        'published' => isset($body['published']) && $body['published'] === true,
    ));
}

/**
 * Дата ГГГГ-ММ-ДД. Пустое поле — пустая строка. Мусор — null.
 *
 * @param mixed $value Поле даты.
 * @return string|null
 */
function kuh_date($value)
{
    $text = kuh_line($value, 10);
    if ($text === '') {
        return '';
    }
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $text)) {
        return null;
    }
    $parts = explode('-', $text);
    if (!checkdate((int) $parts[1], (int) $parts[2], (int) $parts[0])) {
        return null;
    }
    return $text;
}

/**
 * Текст статьи с переводами строк.
 *
 * @param mixed $value Поле body.
 * @param int   $max   Длина.
 * @return string
 */
function kuh_article_body($value, $max)
{
    $text = str_replace("\r\n", "\n", (string) $value);
    $text = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $text);
    return substr(trim($text), 0, $max);
}

/**
 * Список статей.
 *
 * @param PDO  $pdo     База.
 * @param bool $deleted Корзина.
 * @return array
 */
function kuh_list_articles($pdo, $deleted)
{
    $where = $deleted ? 'deleted_at IS NOT NULL' : 'deleted_at IS NULL';
    $order = $deleted ? 'deleted_at DESC' : 'published_on DESC, title ASC';
    $rows = $pdo->query(
        'SELECT slug, title, published_on AS publishedOn, published, deleted_at AS deletedAt, updated_at AS updatedAt
         FROM articles WHERE ' . $where . ' ORDER BY ' . $order
    )->fetchAll();
    $out = array();
    foreach ($rows as $row) {
        $out[] = kuh_flags($row);
    }
    return $out;
}

/**
 * Одна статья.
 *
 * @param PDO    $pdo  База.
 * @param string $slug Slug.
 * @return array|null
 */
function kuh_get_article($pdo, $slug)
{
    $stmt = $pdo->prepare(
        'SELECT slug, title, `lead`, body, cover, cover_alt AS coverAlt, published_on AS publishedOn,
                published, deleted_at AS deletedAt, created_at AS createdAt, updated_at AS updatedAt
         FROM articles WHERE slug = ?'
    );
    $stmt->execute(array($slug));
    $row = $stmt->fetch();
    return $row ? kuh_flags($row) : null;
}

/**
 * Создаёт статью.
 *
 * @param PDO   $pdo   База.
 * @param array $value Поля.
 * @return array
 */
function kuh_create_article($pdo, $value)
{
    $slug = kuh_unique_slug($pdo, 'articles', $value['slug'] !== '' ? $value['slug'] : kuh_slug_from_title($value['title']));
    $now = kuh_now();
    $stmt = $pdo->prepare(
        'INSERT INTO articles (slug, title, `lead`, body, cover, cover_alt, published_on, published, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute(array(
        $slug, $value['title'], $value['lead'], $value['body'], $value['cover'], $value['coverAlt'],
        $value['publishedOn'], $value['published'] ? 1 : 0, $now, $now,
    ));
    return kuh_get_article($pdo, $slug);
}

/**
 * Обновляет статью.
 *
 * @param PDO    $pdo   База.
 * @param string $slug  Slug.
 * @param array  $value Поля.
 * @return array|null
 */
function kuh_update_article($pdo, $slug, $value)
{
    $stmt = $pdo->prepare(
        'UPDATE articles SET title = ?, `lead` = ?, body = ?, cover = ?, cover_alt = ?, published_on = ?, published = ?, updated_at = ?
         WHERE slug = ?'
    );
    $stmt->execute(array(
        $value['title'], $value['lead'], $value['body'], $value['cover'], $value['coverAlt'],
        $value['publishedOn'], $value['published'] ? 1 : 0, kuh_now(), $slug,
    ));
    if ($stmt->rowCount() === 0 && !kuh_get_article($pdo, $slug)) {
        return null;
    }
    return kuh_get_article($pdo, $slug);
}

/**
 * Прячет статью.
 *
 * @param PDO    $pdo  База.
 * @param string $slug Slug.
 * @return bool
 */
function kuh_delete_article($pdo, $slug)
{
    $stmt = $pdo->prepare('UPDATE articles SET deleted_at = ?, updated_at = ? WHERE slug = ? AND deleted_at IS NULL');
    $now = kuh_now();
    $stmt->execute(array($now, $now, $slug));
    return $stmt->rowCount() === 1;
}

/**
 * Возвращает статью из корзины.
 *
 * @param PDO    $pdo  База.
 * @param string $slug Slug.
 * @return array|null
 */
function kuh_restore_article($pdo, $slug)
{
    $stmt = $pdo->prepare('UPDATE articles SET deleted_at = NULL, updated_at = ? WHERE slug = ? AND deleted_at IS NOT NULL');
    $stmt->execute(array(kuh_now(), $slug));
    if ($stmt->rowCount() !== 1) {
        return null;
    }
    return kuh_get_article($pdo, $slug);
}

/**
 * Опубликованные проекты для сайта: без корзины, с параметрами и кадрами.
 *
 * @param PDO $pdo База.
 * @return array
 */
function kuh_site_projects($pdo)
{
    $rows = $pdo->query(
        'SELECT slug FROM projects WHERE deleted_at IS NULL AND published = 1 ORDER BY sort ASC, title ASC'
    )->fetchAll();
    $out = array();
    foreach ($rows as $row) {
        $project = kuh_get_project($pdo, $row['slug']);
        if ($project && empty($project['deletedAt']) && !empty($project['published'])) {
            $out[] = $project;
        }
    }
    return $out;
}

/**
 * Один опубликованный проект для сайта.
 *
 * @param PDO    $pdo  База.
 * @param string $slug Slug.
 * @return array|null
 */
function kuh_site_project($pdo, $slug)
{
    $project = kuh_get_project($pdo, $slug);
    if (!$project || !empty($project['deletedAt']) || empty($project['published'])) {
        return null;
    }
    return $project;
}

/**
 * Опубликованные статьи для блога.
 *
 * @param PDO $pdo База.
 * @return array
 */
function kuh_site_articles($pdo)
{
    $rows = $pdo->query(
        'SELECT slug FROM articles WHERE deleted_at IS NULL AND published = 1 ORDER BY published_on DESC, title ASC'
    )->fetchAll();
    $out = array();
    foreach ($rows as $row) {
        $article = kuh_get_article($pdo, $row['slug']);
        if ($article && empty($article['deletedAt']) && !empty($article['published'])) {
            $out[] = $article;
        }
    }
    return $out;
}

/**
 * Одна опубликованная статья для страницы поста.
 *
 * @param PDO    $pdo  База.
 * @param string $slug Slug.
 * @return array|null
 */
function kuh_site_article($pdo, $slug)
{
    $article = kuh_get_article($pdo, $slug);
    if (!$article || !empty($article['deletedAt']) || empty($article['published'])) {
        return null;
    }
    return $article;
}
