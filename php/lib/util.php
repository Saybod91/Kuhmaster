<?php
/**
 * Общие строки, JSON и пути. Синтаксис ограничен PHP 7.2.
 */

/**
 * Убирает управляющие символы и обрезает строку.
 *
 * @param mixed $value Сырое значение.
 * @param int   $max   Максимальная длина.
 * @return string
 */
function kuh_text($value, $max)
{
    if ($value === null) {
        return '';
    }
    $text = preg_replace('/[\x00-\x1F\x7F]/u', '', (string) $value);
    $text = trim($text);
    if (function_exists('mb_substr')) {
        return mb_substr($text, 0, $max, 'UTF-8');
    }
    return substr($text, 0, $max);
}

/**
 * Одна строка без переводов.
 *
 * @param mixed $value Поле формы.
 * @param int   $max   Максимальная длина.
 * @return string
 */
function kuh_line($value, $max)
{
    return trim(preg_replace('/\s+/u', ' ', kuh_text($value, $max)));
}

/**
 * Строка начинается с префикса.
 *
 * @param string $value  Строка.
 * @param string $prefix Префикс.
 * @return bool
 */
function kuh_starts($value, $prefix)
{
    return $prefix === '' || strpos($value, $prefix) === 0;
}

/**
 * Пишет JSON и завершает запрос.
 *
 * @param int   $status HTTP-статус.
 * @param array $body   Тело ответа.
 * @return void
 */
function kuh_json($status, $body)
{
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
    }
    echo json_encode($body, JSON_UNESCAPED_UNICODE);
    exit;
}

/**
 * Читает JSON-тело POST.
 *
 * @param int $max Максимум байт.
 * @return array|null Массив или null, если тело не объект.
 */
function kuh_json_body($max)
{
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) > $max) {
        return null;
    }
    $data = json_decode($raw, true);
    if (!is_array($data) || array_values($data) === $data) {
        return null;
    }
    return $data;
}

/**
 * IP клиента. Берёт первый адрес из X-Forwarded-For.
 *
 * @return string
 */
function kuh_ip()
{
    $forwarded = isset($_SERVER['HTTP_X_FORWARDED_FOR']) ? $_SERVER['HTTP_X_FORWARDED_FOR'] : '';
    $raw = $forwarded !== '' ? trim(explode(',', $forwarded)[0]) : (isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '');
    return substr(trim($raw), 0, 64);
}

/**
 * Запрос пришёл по HTTPS или через прокси с таким заголовком.
 *
 * @return bool
 */
function kuh_https()
{
    $proto = isset($_SERVER['HTTP_X_FORWARDED_PROTO']) ? $_SERVER['HTTP_X_FORWARDED_PROTO'] : '';
    if ($proto !== '' && trim(explode(',', $proto)[0]) === 'https') {
        return true;
    }
    return !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
}

/**
 * Корень репозитория: на два уровня выше php/lib.
 * В папке деплоя это корень самой папки.
 *
 * @return string
 */
function kuh_root()
{
    return dirname(dirname(__DIR__));
}

/**
 * Префикс сайта, если папка залита не в корень домена.
 * Пустая строка для корня, иначе вид `/test`.
 * Сначала смотрит SCRIPT_NAME/PHP_SELF, иначе берёт префикс из REQUEST_URI перед `/api` или `/admin`.
 *
 * @return string
 */
function kuh_base()
{
    $marker = '/php/public/index.php';
    $names = array(
        isset($_SERVER['SCRIPT_NAME']) ? $_SERVER['SCRIPT_NAME'] : '',
        isset($_SERVER['PHP_SELF']) ? $_SERVER['PHP_SELF'] : '',
    );
    foreach ($names as $script) {
        $script = str_replace('\\', '/', (string) $script);
        $pos = strrpos($script, $marker);
        if ($pos === false) {
            continue;
        }
        $base = substr($script, 0, $pos);
        return $base === '/' ? '' : $base;
    }
    $uri = isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '';
    $path = parse_url($uri, PHP_URL_PATH);
    if (!is_string($path) || $path === '') {
        return '';
    }
    if (preg_match('#^(.*?)/(api|admin)(/|$)#', $path, $match)) {
        $base = $match[1];
        return $base === '/' ? '' : $base;
    }
    return '';
}

/**
 * Путь cookie сессии. В подпапке cookie не должна уходить на весь домен без нужды.
 *
 * @return string
 */
function kuh_cookie_path()
{
    $base = kuh_base();
    return $base === '' ? '/' : $base . '/';
}

/**
 * Добавляет префикс подпапки к пути картинки для браузера.
 *
 * @param string $src Путь `/sourses/img/...` или пустая строка.
 * @return string
 */
function kuh_public_src($src)
{
    if ($src === '' || kuh_base() === '') {
        return $src;
    }
    if (kuh_starts($src, '/sourses/img/')) {
        return kuh_base() . $src;
    }
    return $src;
}

/**
 * Снимает префикс подпапки с пути картинки перед записью в базу.
 *
 * @param mixed $src Путь из админки.
 * @return mixed
 */
function kuh_strip_src($src)
{
    if (!is_string($src) || kuh_base() === '') {
        return $src;
    }
    $prefix = kuh_base() . '/sourses/img/';
    if (kuh_starts($src, $prefix)) {
        return substr($src, strlen(kuh_base()));
    }
    return $src;
}

/**
 * Текущее время UTC для полей DATETIME.
 *
 * @return string
 */
function kuh_now()
{
    return gmdate('Y-m-d H:i:s');
}
