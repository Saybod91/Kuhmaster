<?php
/**
 * PDO MySQL. Один коннект на запрос.
 */

/**
 * Открывает базу из php/config.php.
 *
 * @param array $config Конфиг.
 * @return PDO
 */
function kuh_pdo($config)
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $db = $config['db'];
    $dsn = 'mysql:host=' . $db['host'] . ';port=' . (int) $db['port'] . ';dbname=' . $db['name'] . ';charset=utf8mb4';
    $pdo = new PDO($dsn, $db['user'], $db['pass'], array(
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ));
    kuh_ensure_schema($pdo);
    return $pdo;
}

/**
 * Создаёт таблицы из sql/kuhmaster.sql, если базы ещё пустая.
 * Нужно для демо: после заливки папки админка поднимается без ручного импорта.
 *
 * @param PDO $pdo Открытое подключение.
 * @return void
 */
function kuh_ensure_schema($pdo)
{
    $stmt = $pdo->query("SHOW TABLES LIKE 'projects'");
    if ($stmt && $stmt->fetch()) {
        return;
    }
    $file = kuh_root() . '/sql/kuhmaster.sql';
    if (!is_file($file)) {
        return;
    }
    $sql = file_get_contents($file);
    if ($sql === false || $sql === '') {
        return;
    }
    $sql = preg_replace('/^\s*--.*$/m', '', $sql);
    $parts = explode(';', $sql);
    foreach ($parts as $part) {
        $part = trim($part);
        if ($part === '') {
            continue;
        }
        $pdo->exec($part);
    }
}

/**
 * Превращает 0/1 в boolean для JSON админки.
 *
 * @param array $row Строка базы.
 * @return array
 */
function kuh_flags($row)
{
    if (array_key_exists('published', $row)) {
        $row['published'] = (bool) $row['published'];
    }
    if (array_key_exists('showOnHome', $row)) {
        $row['showOnHome'] = (bool) $row['showOnHome'];
    }
    if (array_key_exists('showOnDirection', $row)) {
        $row['showOnDirection'] = (bool) $row['showOnDirection'];
    }
    return $row;
}
