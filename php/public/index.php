<?php
/**
 * Точка входа PHP. Apache переписывает сюда /api и /admin.
 * Синтаксис рассчитан на PHP 7.2 и новее.
 */

require dirname(__DIR__) . '/lib/util.php';
require dirname(__DIR__) . '/lib/db.php';
require dirname(__DIR__) . '/lib/lead.php';
require dirname(__DIR__) . '/lib/amo.php';
require dirname(__DIR__) . '/lib/maxfeed.php';
require dirname(__DIR__) . '/lib/catalog.php';
require dirname(__DIR__) . '/lib/admin.php';

/**
 * Читает php/config.php. Нет файла — пустой конфиг, формы отвечают 503.
 *
 * @return array
 */
function kuh_config()
{
    $file = dirname(__DIR__) . '/config.php';
    if (!is_file($file)) {
        return array(
            'db' => array('host' => '127.0.0.1', 'port' => 3306, 'name' => '', 'user' => '', 'pass' => ''),
            'admin_password' => '',
            'amo' => array('dry_run' => false, 'subdomain' => '', 'token' => ''),
        );
    }
    $config = require $file;
    return is_array($config) ? $config : array();
}

/**
 * Путь запроса без query.
 *
 * @return string
 */
function kuh_path()
{
    $uri = isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '/';
    $path = parse_url($uri, PHP_URL_PATH);
    if (!is_string($path) || $path === '') {
        return '/';
    }
    $path = rawurldecode($path);
    $base = kuh_base();
    if ($base !== '' && kuh_starts($path, $base)) {
        $path = substr($path, strlen($base));
        if ($path === '' || $path[0] !== '/') {
            $path = '/' . ltrim($path, '/');
        }
    }
    return $path;
}

$config = kuh_config();
$path = kuh_path();
$method = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : 'GET';

try {
    if ($path === '/admin' || kuh_starts($path, '/admin/') || kuh_starts($path, '/api/admin')) {
        kuh_admin($path, $method, $config);
    }
    if ($path === '/api/health' && ($method === 'GET' || $method === 'HEAD')) {
        kuh_json(200, array('ok' => true, 'mode' => kuh_mode($config)));
    }
    if ($path === '/api/projects' && $method === 'GET') {
        kuh_send_site_catalog($config, 'projects', '');
    }
    if (preg_match('#^/api/projects/([a-z0-9]+(?:-[a-z0-9]+)*)$#', $path, $match) && $method === 'GET') {
        kuh_send_site_catalog($config, 'project', $match[1]);
    }
    if ($path === '/api/articles' && $method === 'GET') {
        kuh_send_site_catalog($config, 'articles', '');
    }
    if (preg_match('#^/api/articles/([a-z0-9]+(?:-[a-z0-9]+)*)$#', $path, $match) && $method === 'GET') {
        kuh_send_site_catalog($config, 'article', $match[1]);
    }
    if ($path === '/api/max/posts' && $method === 'GET') {
        try {
            $posts = kuh_load_max();
            $cache = kuh_read_json_file(kuh_root() . '/php/storage/max-cache.json');
            $stale = is_array($cache) && isset($cache['at']) && time() - (int) $cache['at'] >= 300;
            $body = array('ok' => true, 'posts' => $posts);
            if ($stale) {
                $body['stale'] = true;
            }
            kuh_json(200, $body);
        } catch (Exception $error) {
            kuh_json(502, array('ok' => false, 'error' => 'max', 'reason' => $error->getMessage()));
        }
    }
    if ($path !== '/api/lead') {
        kuh_json(404, array('ok' => false, 'error' => 'unavailable'));
    }
    if ($method === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
    if ($method !== 'POST') {
        kuh_json(405, array('ok' => false, 'error' => 'unavailable'));
    }
    if (kuh_rate_hit('lead', kuh_ip(), 8, 600)) {
        kuh_json(429, array('ok' => false, 'error' => 'rate'));
    }
    if (!kuh_origin_ok()) {
        kuh_json(403, array('ok' => false, 'error' => 'unavailable'));
    }
    $declared = isset($_SERVER['CONTENT_LENGTH']) ? (int) $_SERVER['CONTENT_LENGTH'] : 0;
    if ($declared > 8192) {
        kuh_json(413, array('ok' => false, 'error' => 'unavailable'));
    }
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) > 8192) {
        kuh_json(400, array('ok' => false, 'error' => 'bad'));
    }
    $body = json_decode($raw, true);
    if (!is_array($body) || !kuh_is_map($body)) {
        kuh_json(400, array('ok' => false, 'error' => 'bad'));
    }
    if (kuh_text(isset($body['kuh_hp']) ? $body['kuh_hp'] : '', 200) !== '') {
        kuh_json(200, array('ok' => true));
    }
    $checked = kuh_validate_lead($body);
    if (!$checked['ok']) {
        kuh_json(400, array('ok' => false, 'error' => $checked['error']));
    }
    $checked['lead']['ip'] = kuh_ip();
    $mode = kuh_mode($config);
    if ($mode === 'unconfigured') {
        kuh_json(503, array('ok' => false, 'error' => 'unavailable'));
    }
    if ($mode === 'live') {
        kuh_push_lead($config, $checked['lead']);
    }
    kuh_json(200, array('ok' => true));
} catch (Exception $error) {
    error_log('[kuh] ' . $error->getMessage());
    if (!headers_sent()) {
        kuh_json(500, array('ok' => false, 'error' => 'unavailable'));
    }
}

/**
 * Отдаёт опубликованные проекты или статьи. Нет базы — 503, фронт оставляет вёрстку.
 *
 * @param array  $config Конфиг.
 * @param string $kind   projects, project, articles или article.
 * @param string $slug   Slug для одной записи.
 * @return void
 */
function kuh_send_site_catalog($config, $kind, $slug)
{
    try {
        $pdo = kuh_pdo($config);
    } catch (Exception $error) {
        error_log('[kuh] ' . $error->getMessage());
        kuh_json(503, array('ok' => false, 'error' => 'unavailable'));
    }
    if ($kind === 'projects') {
        kuh_json(200, array('ok' => true, 'projects' => kuh_public_projects(kuh_site_projects($pdo))));
    }
    if ($kind === 'project') {
        $project = kuh_site_project($pdo, $slug);
        kuh_json($project ? 200 : 404, $project ? array('ok' => true, 'project' => kuh_public_project($project)) : array('ok' => false, 'error' => 'missing'));
    }
    if ($kind === 'articles') {
        kuh_json(200, array('ok' => true, 'articles' => kuh_public_articles(kuh_site_articles($pdo))));
    }
    $article = kuh_site_article($pdo, $slug);
    kuh_json($article ? 200 : 404, $article ? array('ok' => true, 'article' => kuh_public_article($article)) : array('ok' => false, 'error' => 'missing'));
}

/**
 * Пускает запрос без Origin, с тем же host или с localhost.
 *
 * @return bool
 */
function kuh_origin_ok()
{
    $origin = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
    if ($origin === '') {
        return true;
    }
    $parts = parse_url($origin);
    if (!is_array($parts) || empty($parts['host'])) {
        return false;
    }
    $host = isset($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : '';
    $originHost = $parts['host'] . (isset($parts['port']) ? ':' . $parts['port'] : '');
    if ($host !== '' && $originHost === $host) {
        return true;
    }
    return $parts['host'] === 'localhost' || $parts['host'] === '127.0.0.1';
}
