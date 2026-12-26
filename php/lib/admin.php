<?php
/**
 * Админка: cookie-сессия, CRUD проектов и статей, загрузка картинок.
 * Ответы совпадают с backend/admin.js, чтобы текущий UI не менять.
 */

/**
 * Разбирает /admin и /api/admin.
 *
 * @param string $path   Путь без query.
 * @param string $method HTTP-метод.
 * @param array  $config Конфиг.
 * @return void
 */
function kuh_admin($path, $method, $config)
{
    if ($path === '/admin' || $path === '/admin/') {
        kuh_send_admin_file(kuh_root() . '/backend/admin-ui/index.html', 'text/html; charset=utf-8');
    }
    if ($path === '/admin/app.css') {
        kuh_send_file(kuh_root() . '/backend/admin-ui/app.css', 'text/css; charset=utf-8');
    }
    if ($path === '/admin/app.js') {
        kuh_send_admin_file(kuh_root() . '/backend/admin-ui/app.js', 'text/javascript; charset=utf-8');
    }
    if ($path === '/admin/articles.js') {
        kuh_send_admin_file(kuh_root() . '/backend/admin-ui/articles.js', 'text/javascript; charset=utf-8');
    }
    if (!kuh_starts($path, '/api/admin')) {
        kuh_json(404, array('ok' => false, 'error' => 'unavailable'));
    }

    kuh_session_boot();

    if ($path === '/api/admin/login' && $method === 'POST') {
        kuh_admin_login($config);
    }
    if ($path === '/api/admin/logout' && $method === 'POST') {
        kuh_admin_logout();
    }
    if ($path === '/api/admin/session' && $method === 'GET') {
        $ok = kuh_admin_authed();
        kuh_json($ok ? 200 : 401, array('ok' => $ok));
    }
    if (!kuh_admin_authed()) {
        kuh_json(401, array('ok' => false, 'error' => 'auth'));
    }

    $pdo = kuh_pdo($config);
    $deleted = isset($_GET['deleted']) && $_GET['deleted'] === '1';

    if ($path === '/api/admin/projects' && $method === 'GET') {
        kuh_json(200, array('ok' => true, 'projects' => kuh_public_projects(kuh_list_projects($pdo, $deleted))));
    }
    if ($path === '/api/admin/projects' && $method === 'POST') {
        kuh_admin_save_project($pdo, '');
    }
    if (preg_match('#^/api/admin/projects/([a-z0-9]+(?:-[a-z0-9]+)*)$#', $path, $match)) {
        if ($method === 'GET') {
            $project = kuh_get_project($pdo, $match[1]);
            kuh_json($project ? 200 : 404, $project ? array('ok' => true, 'project' => kuh_public_project($project)) : array('ok' => false, 'error' => 'missing'));
        }
        if ($method === 'PUT') {
            kuh_admin_save_project($pdo, $match[1]);
        }
        if ($method === 'DELETE') {
            if (!kuh_delete_project($pdo, $match[1])) {
                kuh_json(404, array('ok' => false, 'error' => 'missing'));
            }
            kuh_json(200, array('ok' => true, 'project' => kuh_public_project(kuh_get_project($pdo, $match[1]))));
        }
    }
    if (preg_match('#^/api/admin/projects/([a-z0-9]+(?:-[a-z0-9]+)*)/restore$#', $path, $match) && $method === 'POST') {
        $project = kuh_restore_project($pdo, $match[1]);
        kuh_json($project ? 200 : 404, $project ? array('ok' => true, 'project' => kuh_public_project($project)) : array('ok' => false, 'error' => 'missing'));
    }

    if ($path === '/api/admin/articles' && $method === 'GET') {
        kuh_json(200, array('ok' => true, 'articles' => kuh_public_articles(kuh_list_articles($pdo, $deleted))));
    }
    if ($path === '/api/admin/articles' && $method === 'POST') {
        kuh_admin_save_article($pdo, '');
    }
    if (preg_match('#^/api/admin/articles/([a-z0-9]+(?:-[a-z0-9]+)*)$#', $path, $match)) {
        if ($method === 'GET') {
            $article = kuh_get_article($pdo, $match[1]);
            kuh_json($article ? 200 : 404, $article ? array('ok' => true, 'article' => kuh_public_article($article)) : array('ok' => false, 'error' => 'missing'));
        }
        if ($method === 'PUT') {
            kuh_admin_save_article($pdo, $match[1]);
        }
        if ($method === 'DELETE') {
            if (!kuh_delete_article($pdo, $match[1])) {
                kuh_json(404, array('ok' => false, 'error' => 'missing'));
            }
            kuh_json(200, array('ok' => true, 'article' => kuh_public_article(kuh_get_article($pdo, $match[1]))));
        }
    }
    if (preg_match('#^/api/admin/articles/([a-z0-9]+(?:-[a-z0-9]+)*)/restore$#', $path, $match) && $method === 'POST') {
        $article = kuh_restore_article($pdo, $match[1]);
        kuh_json($article ? 200 : 404, $article ? array('ok' => true, 'article' => kuh_public_article($article)) : array('ok' => false, 'error' => 'missing'));
    }
    if ($path === '/api/admin/uploads' && $method === 'POST') {
        kuh_admin_upload();
    }
    kuh_json(404, array('ok' => false, 'error' => 'unavailable'));
}

/**
 * Открывает сессию с cookie kuh_admin. SameSite ставится отдельно: в PHP 7.2 его нет в параметрах сессии.
 *
 * @return void
 */
function kuh_session_boot()
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    session_name('kuh_admin');
    session_set_cookie_params(1209600, kuh_cookie_path(), '', kuh_https(), true);
    ini_set('session.use_strict_mode', '1');
    ini_set('session.cookie_httponly', '1');
    session_start();
    kuh_session_cookie(session_id(), 1209600);
}

/**
 * Повторно отдаёт cookie сессии с SameSite=Lax. PHP 7.2 сам этот атрибут не пишет.
 *
 * @param string $value  Id сессии или пустая строка.
 * @param int    $maxAge Срок в секундах. 0 стирает cookie.
 * @return void
 */
function kuh_session_cookie($value, $maxAge)
{
    $secure = kuh_https() ? '; Secure' : '';
    header('Set-Cookie: kuh_admin=' . $value . '; Path=' . kuh_cookie_path() . '; Max-Age=' . (int) $maxAge . '; HttpOnly; SameSite=Lax' . $secure, false);
}

/**
 * Сессия админки жива.
 *
 * @return bool
 */
function kuh_admin_authed()
{
    return !empty($_SESSION['kuh_admin']);
}

/**
 * Проверяет пароль и открывает сессию. Пустой пароль в конфиге — 503.
 *
 * @param array $config Конфиг с admin_password.
 * @return void
 */
function kuh_admin_login($config)
{
    if (kuh_rate_hit('login', kuh_ip(), 8, 600)) {
        kuh_json(429, array('ok' => false, 'error' => 'rate'));
    }
    $expected = isset($config['admin_password']) ? (string) $config['admin_password'] : '';
    if ($expected === '') {
        kuh_json(503, array('ok' => false, 'error' => 'unconfigured'));
    }
    $body = kuh_json_body(256 * 1024);
    $password = is_array($body) && isset($body['password']) && is_string($body['password']) ? $body['password'] : '';
    if (!hash_equals(hash('sha256', $password), hash('sha256', $expected))) {
        kuh_json(401, array('ok' => false, 'error' => 'auth'));
    }
    session_regenerate_id(true);
    $_SESSION['kuh_admin'] = 1;
    kuh_session_cookie(session_id(), 1209600);
    kuh_json(200, array('ok' => true));
}

/**
 * Закрывает сессию.
 *
 * @return void
 */
function kuh_admin_logout()
{
    $_SESSION = array();
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_destroy();
    }
    kuh_session_cookie('', 0);
    kuh_json(200, array('ok' => true));
}

/**
 * Создаёт или обновляет проект и переносит кадры в папку slug.
 *
 * @param PDO    $pdo  База.
 * @param string $slug Пустой для создания.
 * @return void
 */
function kuh_admin_save_project($pdo, $slug)
{
    $body = kuh_json_body(256 * 1024);
    if ($slug !== '') {
        if (!is_array($body)) {
            $body = array();
        }
        $body['slug'] = $slug;
    }
    $checked = kuh_validate_project($body, $slug !== '');
    if (!$checked['ok']) {
        kuh_json(400, array('ok' => false, 'error' => $checked['error']));
    }
    $draft = $checked['value'];
    if ($slug === '') {
        if ($draft['slug'] !== '' && kuh_get_project($pdo, $draft['slug'])) {
            kuh_json(409, array('ok' => false, 'error' => 'slug'));
        }
        if ($draft['slug'] === '') {
            $draft['slug'] = kuh_unique_slug($pdo, 'projects', kuh_slug_from_title($draft['title']));
        }
        try {
            $draft['cover'] = kuh_relocate($draft['cover'], $draft['slug']);
            foreach ($draft['photos'] as $index => $photo) {
                $draft['photos'][$index]['src'] = kuh_relocate($photo['src'], $draft['slug']);
            }
        } catch (Exception $error) {
            kuh_json(400, array('ok' => false, 'error' => 'photos'));
        }
        $project = kuh_create_project($pdo, $draft);
        kuh_json(201, array('ok' => true, 'project' => kuh_public_project($project)));
    }
    $previous = kuh_get_project($pdo, $slug);
    if (!$previous) {
        kuh_json(404, array('ok' => false, 'error' => 'missing'));
    }
    try {
        $draft['cover'] = kuh_relocate($draft['cover'], $slug);
        foreach ($draft['photos'] as $index => $photo) {
            $draft['photos'][$index]['src'] = kuh_relocate($photo['src'], $slug);
        }
    } catch (Exception $error) {
        kuh_json(400, array('ok' => false, 'error' => 'photos'));
    }
    $project = kuh_update_project($pdo, $slug, $draft);
    $next = array();
    if ($project['cover'] !== '') {
        $next[] = $project['cover'];
    }
    foreach ($project['photos'] as $photo) {
        $next[] = $photo['src'];
    }
    $prev = array();
    if ($previous['cover'] !== '') {
        $prev[] = $previous['cover'];
    }
    foreach ($previous['photos'] as $photo) {
        $prev[] = $photo['src'];
    }
    kuh_drop_unused($slug, $prev, $next);
    kuh_json(200, array('ok' => true, 'project' => kuh_public_project($project)));
}

/**
 * Создаёт или обновляет статью и переносит обложку.
 *
 * @param PDO    $pdo  База.
 * @param string $slug Пустой для создания.
 * @return void
 */
function kuh_admin_save_article($pdo, $slug)
{
    $body = kuh_json_body(256 * 1024);
    if ($slug !== '') {
        if (!is_array($body)) {
            $body = array();
        }
        $body['slug'] = $slug;
    }
    $checked = kuh_validate_article($body, $slug !== '');
    if (!$checked['ok']) {
        kuh_json(400, array('ok' => false, 'error' => $checked['error']));
    }
    $draft = $checked['value'];
    if ($slug === '') {
        if ($draft['slug'] !== '' && kuh_get_article($pdo, $draft['slug'])) {
            kuh_json(409, array('ok' => false, 'error' => 'slug'));
        }
        if ($draft['slug'] === '') {
            $draft['slug'] = kuh_unique_slug($pdo, 'articles', kuh_slug_from_title($draft['title']));
        }
        try {
            $draft['cover'] = kuh_relocate($draft['cover'], $draft['slug']);
        } catch (Exception $error) {
            kuh_json(400, array('ok' => false, 'error' => 'photos'));
        }
        kuh_json(201, array('ok' => true, 'article' => kuh_public_article(kuh_create_article($pdo, $draft))));
    }
    $previous = kuh_get_article($pdo, $slug);
    if (!$previous) {
        kuh_json(404, array('ok' => false, 'error' => 'missing'));
    }
    try {
        $draft['cover'] = kuh_relocate($draft['cover'], $slug);
    } catch (Exception $error) {
        kuh_json(400, array('ok' => false, 'error' => 'photos'));
    }
    $article = kuh_update_article($pdo, $slug, $draft);
    kuh_drop_unused($slug, $previous['cover'] !== '' ? array($previous['cover']) : array(), $article['cover'] !== '' ? array($article['cover']) : array());
    kuh_json(200, array('ok' => true, 'article' => kuh_public_article($article)));
}

/**
 * Кладёт один кадр в _incoming. Поле bucket=blog пишет в каталог блога.
 *
 * @return void
 */
function kuh_admin_upload()
{
    if (!isset($_FILES['file']) || !is_array($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
        kuh_json(400, array('ok' => false, 'error' => 'photos'));
    }
    if ((int) $_FILES['file']['size'] > 12 * 1024 * 1024) {
        kuh_json(413, array('ok' => false, 'error' => 'photos'));
    }
    $tmp = $_FILES['file']['tmp_name'];
    $bytes = is_uploaded_file($tmp) ? file_get_contents($tmp) : false;
    $ext = $bytes === false ? '' : kuh_image_ext($bytes);
    if ($ext === '') {
        kuh_json(400, array('ok' => false, 'error' => 'photos'));
    }
    $bucket = isset($_POST['bucket']) && $_POST['bucket'] === 'blog' ? 'blog' : 'works';
    $dir = kuh_root() . '/sourses/img/' . $bucket . '/_incoming';
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    $name = bin2hex(random_bytes(8)) . '.' . $ext;
    if (!move_uploaded_file($tmp, $dir . '/' . $name)) {
        kuh_json(400, array('ok' => false, 'error' => 'photos'));
    }
    kuh_json(201, array('ok' => true, 'src' => kuh_public_src('/sourses/img/' . $bucket . '/_incoming/' . $name)));
}

/**
 * Расширение по сигнатуре файла.
 *
 * @param string $bytes Содержимое.
 * @return string png, jpg, webp или пустая строка.
 */
function kuh_image_ext($bytes)
{
    $len = strlen($bytes);
    if ($len > 8 && ord($bytes[0]) === 0x89 && ord($bytes[1]) === 0x50 && ord($bytes[2]) === 0x4e && ord($bytes[3]) === 0x47) {
        return 'png';
    }
    if ($len > 3 && ord($bytes[0]) === 0xff && ord($bytes[1]) === 0xd8 && ord($bytes[2]) === 0xff) {
        return 'jpg';
    }
    if ($len > 12 && substr($bytes, 0, 4) === 'RIFF' && substr($bytes, 8, 4) === 'WEBP') {
        return 'webp';
    }
    return '';
}

/**
 * Переносит файл из _incoming в папку slug.
 *
 * @param string $src  Публичный путь или пустая строка.
 * @param string $slug Папка записи.
 * @return string Новый путь.
 * @throws RuntimeException Если файла нет или путь чужой.
 */
function kuh_relocate($src, $slug)
{
    if ($src === '') {
        return '';
    }
    $store = kuh_store($src);
    $abs = kuh_abs_src($src);
    if ($store === null || $abs === '' || !is_file($abs)) {
        throw new RuntimeException('missing file');
    }
    $dir = kuh_root() . '/sourses/img/' . $store . '/' . $slug;
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    $dest = $dir . '/' . basename($abs);
    if (realpath($abs) !== realpath($dest)) {
        if (!rename($abs, $dest)) {
            throw new RuntimeException('rename');
        }
    }
    return '/sourses/img/' . $store . '/' . $slug . '/' . basename($dest);
}

/**
 * Удаляет файлы записи, которых больше нет в списке, только внутри её папки.
 *
 * @param string $slug     Папка.
 * @param array  $previous Старые пути.
 * @param array  $next     Пути, которые остаются.
 * @return void
 */
function kuh_drop_unused($slug, $previous, $next)
{
    $keep = array();
    foreach ($next as $src) {
        $keep[$src] = true;
    }
    foreach ($previous as $src) {
        if (isset($keep[$src])) {
            continue;
        }
        $store = kuh_store($src);
        $abs = kuh_abs_src($src);
        if ($store === null || $abs === '') {
            continue;
        }
        $folder = realpath(kuh_root() . '/sourses/img/' . $store . '/' . $slug);
        $real = realpath($abs);
        if ($folder === false || $real === false) {
            continue;
        }
        if (strpos($real, $folder . DIRECTORY_SEPARATOR) !== 0) {
            continue;
        }
        unlink($real);
    }
}

/**
 * Каталог картинки: works или blog.
 *
 * @param string $src Публичный путь.
 * @return string|null
 */
function kuh_store($src)
{
    if (kuh_starts($src, '/sourses/img/blog/')) {
        return 'blog';
    }
    if (kuh_starts($src, '/sourses/img/works/')) {
        return 'works';
    }
    return null;
}

/**
 * Абсолютный путь файла внутри своего каталога.
 *
 * @param string $src Публичный путь.
 * @return string Путь или пустая строка.
 */
function kuh_abs_src($src)
{
    $store = kuh_store($src);
    if ($store === null || strpos($src, '..') !== false) {
        return '';
    }
    $prefix = '/sourses/img/' . $store . '/';
    $rel = substr($src, strlen($prefix));
    $parts = explode('/', $rel);
    foreach ($parts as $part) {
        if ($part === '' || $part === '.' || $part === '..') {
            return '';
        }
    }
    return kuh_root() . '/sourses/img/' . $store . '/' . implode('/', $parts);
}

/**
 * Готовит проект к ответу: пути картинок получают префикс подпапки.
 *
 * @param array|null $project Проект из базы.
 * @return array|null
 */
function kuh_public_project($project)
{
    if (!is_array($project)) {
        return $project;
    }
    if (isset($project['cover'])) {
        $project['cover'] = kuh_public_src($project['cover']);
    }
    if (isset($project['photos']) && is_array($project['photos'])) {
        foreach ($project['photos'] as $index => $photo) {
            if (isset($photo['src'])) {
                $project['photos'][$index]['src'] = kuh_public_src($photo['src']);
            }
        }
    }
    return $project;
}

/**
 * Список проектов с путями картинок для браузера.
 *
 * @param array $projects Список.
 * @return array
 */
function kuh_public_projects($projects)
{
    $out = array();
    foreach ($projects as $project) {
        $out[] = kuh_public_project($project);
    }
    return $out;
}

/**
 * Статья с путём обложки для браузера.
 *
 * @param array|null $article Статья из базы.
 * @return array|null
 */
function kuh_public_article($article)
{
    if (!is_array($article)) {
        return $article;
    }
    if (isset($article['cover'])) {
        $article['cover'] = kuh_public_src($article['cover']);
    }
    return $article;
}

/**
 * Список статей с путями обложек для браузера.
 *
 * @param array $articles Список.
 * @return array
 */
function kuh_public_articles($articles)
{
    $out = array();
    foreach ($articles as $article) {
        $out[] = kuh_public_article($article);
    }
    return $out;
}

/**
 * Отдаёт HTML или JS админки и подставляет префикс подпапки в абсолютные пути.
 *
 * @param string $file Абсолютный путь.
 * @param string $type Content-Type.
 * @return void
 */
function kuh_send_admin_file($file, $type)
{
    if (!is_file($file)) {
        kuh_json(404, array('ok' => false, 'error' => 'unavailable'));
    }
    $body = file_get_contents($file);
    $base = kuh_base();
    if ($base !== '') {
        $body = str_replace('"/admin/', '"' . $base . '/admin/', $body);
        $body = str_replace("'/api/", "'" . $base . "/api/", $body);
        $body = str_replace('`/api/', '`' . $base . '/api/', $body);
        $body = str_replace('"/api/', '"' . $base . '/api/', $body);
    }
    header('Content-Type: ' . $type);
    header('Cache-Control: no-store');
    header('Content-Length: ' . strlen($body));
    echo $body;
    exit;
}

/**
 * Отдаёт файл админки без кеша.
 *
 * @param string $file Абсолютный путь.
 * @param string $type Content-Type.
 * @return void
 */
function kuh_send_file($file, $type)
{
    if (!is_file($file)) {
        kuh_json(404, array('ok' => false, 'error' => 'unavailable'));
    }
    $body = file_get_contents($file);
    header('Content-Type: ' . $type);
    header('Cache-Control: no-store');
    header('Content-Length: ' . strlen($body));
    echo $body;
    exit;
}

/**
 * Скользящее окно попыток. Счётчики лежат в php/storage.
 *
 * @param string $bucket lead или login.
 * @param string $ip     Адрес.
 * @param int    $limit  Сколько попыток.
 * @param int    $window Окно в секундах.
 * @return bool true, если лимит уже исчерпан.
 */
function kuh_rate_hit($bucket, $ip, $limit, $window)
{
    $file = kuh_root() . '/php/storage/rate-' . $bucket . '.json';
    $now = time();
    $all = kuh_read_json_file($file);
    if (!is_array($all)) {
        $all = array();
    }
    $prev = isset($all[$ip]) && is_array($all[$ip]) ? $all[$ip] : array();
    $fresh = array();
    foreach ($prev as $stamp) {
        if ($now - (int) $stamp < $window) {
            $fresh[] = (int) $stamp;
        }
    }
    if (count($fresh) >= $limit) {
        $all[$ip] = $fresh;
        kuh_write_json_file($file, $all);
        return true;
    }
    $fresh[] = $now;
    $all[$ip] = $fresh;
    if (count($all) > 10000) {
        $all = array($ip => $fresh);
    }
    kuh_write_json_file($file, $all);
    return false;
}
