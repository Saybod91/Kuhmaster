<?php
/**
 * Лента публичной страницы канала MAX. Формат тот же, что у backend/max.js.
 */

/**
 * Достаёт до 10 последних постов из JSON SvelteKit.
 *
 * @param mixed $payload Разобранный JSON страницы канала.
 * @return array Посты с текстом, ссылкой и фото.
 */
function kuh_parse_max($payload)
{
    if (!is_array($payload) || !isset($payload['nodes']) || !is_array($payload['nodes'])) {
        return array();
    }
    $data = null;
    foreach ($payload['nodes'] as $node) {
        if (is_array($node) && isset($node['type']) && $node['type'] === 'data' && isset($node['data']) && is_array($node['data'])) {
            $data = $node['data'];
            break;
        }
    }
    if ($data === null) {
        return array();
    }
    $root = null;
    foreach ($data as $item) {
        if (is_array($item) && kuh_is_map($item) && array_key_exists('posts', $item)) {
            $root = $item;
            break;
        }
    }
    if ($root === null) {
        return array();
    }
    $posts = kuh_max_resolve($data, $root['posts'], 0);
    if (!is_array($posts) || kuh_is_map($posts)) {
        return array();
    }
    $out = array();
    foreach ($posts as $raw) {
        $post = kuh_max_post($raw);
        if ($post !== null) {
            $out[] = $post;
        }
        if (count($out) >= 10) {
            break;
        }
    }
    return $out;
}

/**
 * Отличает объект JSON от списка.
 *
 * @param array $value Массив.
 * @return bool true для ассоциативного массива.
 */
function kuh_is_map($value)
{
    if ($value === array()) {
        return false;
    }
    return array_keys($value) !== range(0, count($value) - 1);
}

/**
 * Раскрывает индекс SvelteKit. Число внутри объекта или списка — ссылка на элемент data.
 *
 * @param array $data  Плоский массив страницы.
 * @param mixed $value Индекс или готовое значение.
 * @param int   $depth Глубина, чтобы оборвать цикл.
 * @return mixed
 */
function kuh_max_resolve($data, $value, $depth)
{
    if ($depth > 12 || !is_int($value) || $value < 0 || $value >= count($data)) {
        return $value;
    }
    $next = $data[$value];
    if ($next === null || !is_array($next)) {
        return $next;
    }
    if (!kuh_is_map($next)) {
        $list = array();
        foreach ($next as $item) {
            $list[] = kuh_max_resolve($data, $item, $depth + 1);
        }
        return $list;
    }
    $out = array();
    foreach ($next as $key => $item) {
        $out[$key] = kuh_max_resolve($data, $item, $depth + 1);
    }
    return $out;
}

/**
 * Собирает пост для API. Без ссылки на max.ru пост выбрасывается.
 *
 * @param mixed $raw Раскрытый объект поста.
 * @return array|null
 */
function kuh_max_post($raw)
{
    if (!is_array($raw) || !kuh_is_map($raw)) {
        return null;
    }
    $text = kuh_max_text(isset($raw['text']) ? $raw['text'] : '');
    $url = isset($raw['link']) && is_string($raw['link']) && kuh_starts($raw['link'], 'https://max.ru/') ? $raw['link'] : '';
    $photos = array();
    $attachments = isset($raw['attachment']) && is_array($raw['attachment']) ? $raw['attachment'] : array();
    foreach ($attachments as $item) {
        if (!is_array($item) || !isset($item['attachmentType']) || $item['attachmentType'] !== 'PHOTO') {
            continue;
        }
        if (!isset($item['url']) || !is_string($item['url']) || !kuh_starts($item['url'], 'https://')) {
            continue;
        }
        $photos[] = array(
            'url' => $item['url'],
            'width' => isset($item['width']) && is_numeric($item['width']) ? (int) $item['width'] : 0,
            'height' => isset($item['height']) && is_numeric($item['height']) ? (int) $item['height'] : 0,
        );
    }
    if ($url === '' || ($text === '' && count($photos) === 0)) {
        return null;
    }
    $parts = array();
    foreach (preg_split('/\n+/', $text) as $line) {
        $line = trim($line);
        if ($line !== '') {
            $parts[] = $line;
        }
    }
    $title = count($parts) ? $parts[0] : 'Фото';
    if (function_exists('mb_substr')) {
        $title = mb_substr($title, 0, 180, 'UTF-8');
        $excerpt = mb_substr(implode(' ', array_slice($parts, 1)), 0, 280, 'UTF-8');
    } else {
        $title = substr($title, 0, 180);
        $excerpt = substr(implode(' ', array_slice($parts, 1)), 0, 280);
    }
    return array(
        'id' => isset($raw['id']) ? (string) $raw['id'] : '',
        'url' => $url,
        'createdAt' => isset($raw['createdAt']) && is_string($raw['createdAt']) ? $raw['createdAt'] : '',
        'text' => $text,
        'title' => $title,
        'excerpt' => $excerpt,
        'photos' => $photos,
    );
}

/**
 * Текст поста: переводы строк живы, прочие управляющие символы вырезаны.
 *
 * @param mixed $value Поле text.
 * @return string
 */
function kuh_max_text($value)
{
    if (!is_string($value)) {
        return '';
    }
    $text = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', '', $value);
    $text = str_replace(array("\xE2\x80\x8B", "\xEF\xBB\xBF"), '', $text);
    $text = trim($text);
    if (function_exists('mb_substr')) {
        return mb_substr($text, 0, 8000, 'UTF-8');
    }
    return substr($text, 0, 8000);
}

/**
 * Берёт ленту из кеша или с max.ru. Кеш живёт пять минут в php/storage.
 *
 * @return array Посты.
 * @throws RuntimeException Если MAX не ответил и живого кеша нет. В тексте `fetch` или `parse` и короткая причина.
 */
function kuh_load_max()
{
    $file = kuh_root() . '/php/storage/max-cache.json';
    $cache = kuh_read_json_file($file);
    if (is_array($cache) && isset($cache['at'], $cache['posts']) && is_array($cache['posts']) && time() - (int) $cache['at'] < 300) {
        return $cache['posts'];
    }
    $raw = kuh_http_get('https://max.ru/id742200089131_biz/__data.json', 15);
    $posts = $raw === null ? array() : kuh_parse_max(json_decode($raw, true));
    if (count($posts) === 0) {
        if (is_array($cache) && isset($cache['posts']) && is_array($cache['posts']) && count($cache['posts']) > 0) {
            return $cache['posts'];
        }
        $reason = $raw === null ? 'fetch' : 'parse';
        $detail = kuh_http_error();
        throw new RuntimeException($detail === '' ? $reason : $reason . ' ' . $detail);
    }
    kuh_write_json_file($file, array('at' => time(), 'posts' => $posts));
    return $posts;
}

/**
 * Последняя ошибка `kuh_http_get`. Пустая строка, если запрос ещё не было или он удался.
 *
 * @return string
 */
function kuh_http_error()
{
    return isset($GLOBALS['kuh_http_error']) ? (string) $GLOBALS['kuh_http_error'] : '';
}

/**
 * GET с таймаутом. Сначала curl по IPv4, при ошибке — allow_url_fopen.
 * Редиректы curl включает только без open_basedir: иначе curl_exec на части хостингов сразу падает.
 *
 * @param string $url     Адрес.
 * @param int    $timeout Секунды на соединение и на весь запрос.
 * @return string|null Тело или null.
 */
function kuh_http_get($url, $timeout)
{
    $GLOBALS['kuh_http_error'] = '';
    $agent = 'Mozilla/5.0 (compatible; KuhmasterSite/1.0)';
    $headers = array('Accept: application/json', 'User-Agent: ' . $agent);
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, $timeout);
        curl_setopt($ch, CURLOPT_TIMEOUT, $timeout);
        curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
        curl_setopt($ch, CURLOPT_ENCODING, '');
        if (defined('CURL_IPRESOLVE_V4')) {
            curl_setopt($ch, CURLOPT_IPRESOLVE, CURL_IPRESOLVE_V4);
        }
        $openBasedir = ini_get('open_basedir');
        if ($openBasedir === false || $openBasedir === '') {
            curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
            curl_setopt($ch, CURLOPT_MAXREDIRS, 3);
        }
        $body = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlError = curl_error($ch);
        curl_close($ch);
        if (is_string($body) && $code >= 200 && $code < 300) {
            return $body;
        }
        $GLOBALS['kuh_http_error'] = trim('curl ' . $code . ' ' . $curlError);
    }
    $ctx = stream_context_create(array(
        'http' => array(
            'timeout' => $timeout,
            'header' => "Accept: application/json\r\nUser-Agent: " . $agent . "\r\n",
        ),
    ));
    $body = @file_get_contents($url, false, $ctx);
    if (is_string($body) && $body !== '') {
        $GLOBALS['kuh_http_error'] = '';
        return $body;
    }
    $fopenError = 'fopen failed';
    $last = error_get_last();
    if (is_array($last) && isset($last['message'])) {
        $fopenError = 'fopen ' . $last['message'];
    }
    $prev = kuh_http_error();
    $GLOBALS['kuh_http_error'] = $prev === '' ? $fopenError : $prev . '; ' . $fopenError;
    return null;
}

/**
 * Читает JSON-файл.
 *
 * @param string $file Путь.
 * @return mixed
 */
function kuh_read_json_file($file)
{
    if (!is_file($file)) {
        return null;
    }
    $raw = file_get_contents($file);
    if ($raw === false || $raw === '') {
        return null;
    }
    return json_decode($raw, true);
}

/**
 * Пишет JSON-файл.
 *
 * @param string $file Путь.
 * @param mixed  $data Данные.
 * @return void
 */
function kuh_write_json_file($file, $data)
{
    $dir = dirname($file);
    if (!is_dir($dir)) {
        mkdir($dir, 0775, true);
    }
    file_put_contents($file, json_encode($data, JSON_UNESCAPED_UNICODE), LOCK_EX);
}
