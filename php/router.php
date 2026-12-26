<?php
/**
 * Роутер встроенного сервера PHP для локальной проверки.
 * Запуск из корня репозитория: php -S 127.0.0.1:8788 php/router.php
 */

$uri = isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '/';
$path = parse_url($uri, PHP_URL_PATH);
if (!is_string($path)) {
    $path = '/';
}

if ($path === '/admin' || strpos($path, '/admin/') === 0 || strpos($path, '/api/') === 0) {
    require __DIR__ . '/public/index.php';
    return true;
}

$file = dirname(__DIR__) . $path;
if ($path !== '/' && is_file($file)) {
    return false;
}

http_response_code(404);
echo 'not found';
return true;
