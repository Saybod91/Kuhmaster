<?php
/**
 * Проверки без веба: заявка, slug, разбор MAX. Если MySQL из config.php отвечает, гоняет CRUD и откатывает строки.
 *
 * Запуск: php php/check.php
 */

require __DIR__ . '/lib/util.php';
require __DIR__ . '/lib/lead.php';
require __DIR__ . '/lib/maxfeed.php';
require __DIR__ . '/lib/catalog.php';
require __DIR__ . '/lib/db.php';

$failed = 0;

/**
 * Сравнивает ожидание и факт.
 *
 * @param string $name Название проверки.
 * @param bool   $ok   Условие.
 * @return void
 */
function kuh_assert($name, $ok)
{
    global $failed;
    if ($ok) {
        echo "ok  $name\n";
        return;
    }
    $failed++;
    echo "FAIL $name\n";
}

$_SERVER['SCRIPT_NAME'] = '/test/api/health';
$_SERVER['PHP_SELF'] = '/test/api/health';
$_SERVER['REQUEST_URI'] = '/test/api/health';
kuh_assert('база из uri подпапки', kuh_base() === '/test');
$_SERVER['SCRIPT_NAME'] = '/test/php/public/index.php';
$_SERVER['PHP_SELF'] = '/test/php/public/index.php';
$_SERVER['REQUEST_URI'] = '/test/api/projects';
kuh_assert('база из script name', kuh_base() === '/test');
$_SERVER['SCRIPT_NAME'] = '/php/public/index.php';
$_SERVER['REQUEST_URI'] = '/api/health';
kuh_assert('база корня', kuh_base() === '');

kuh_assert('телефон 8', kuh_phone('8 (900) 006-80-90') === '+79000068090');
kuh_assert('телефон короткий', kuh_phone('123') === '');
$lead = kuh_validate_lead(array(
    'source' => 'contact',
    'name' => 'Иван',
    'phone' => '89000068090',
    'agree' => true,
    'page' => '/',
));
kuh_assert('заявка contact', $lead['ok'] === true && $lead['lead']['phone'] === '+79000068090');
$bad = kuh_validate_lead(array('source' => 'contact', 'name' => 'Иван', 'phone' => '89000068090', 'agree' => false));
kuh_assert('без согласия', $bad['ok'] === false && $bad['error'] === 'agree');
kuh_assert('slug полки', kuh_slug_from_title('Глубина книжной полки') === 'glubina-knizhnoi-polki');

$page = array(
    'nodes' => array(
        null,
        array(
            'type' => 'data',
            'data' => array(
                null,
                array('channel' => 2, 'posts' => 3),
                array('title' => 4),
                array(5),
                'Канал',
                array('id' => 6, 'link' => 7, 'createdAt' => 8, 'text' => 9, 'attachment' => 10, 'isForward' => 11),
                'post-1',
                'https://max.ru/id742200089131_biz/abc',
                '2026-12-14T11:56:07.044Z',
                "Кухня для Ольги\n\nКороткий текст поста",
                array(12),
                false,
                array('attachmentType' => 13, 'url' => 14, 'width' => 15, 'height' => 16),
                'PHOTO',
                'https://i.oneme.ru/i?r=abc',
                721,
                1280,
            ),
        ),
    ),
);
$posts = kuh_parse_max($page);
kuh_assert('max заголовок', isset($posts[0]['title']) && $posts[0]['title'] === 'Кухня для Ольги');
kuh_assert('max фото', isset($posts[0]['photos'][0]['width']) && $posts[0]['photos'][0]['width'] === 721);
$page['nodes'][1]['data'][9] = '';
$photoOnly = kuh_parse_max($page);
kuh_assert('max только фото', isset($photoOnly[0]['title']) && $photoOnly[0]['title'] === 'Фото');

$project = kuh_validate_project(array(
    'category' => 'furniture',
    'title' => 'Комод',
    'placement' => 'featured',
    'showOnHome' => true,
    'showOnDirection' => true,
), false);
kuh_assert('проект furniture', $project['ok'] === true && $project['value']['placement'] === 'featured');
$badPlace = kuh_validate_project(array('category' => 'closets', 'title' => 'Шкаф', 'placement' => 'slider'), false);
kuh_assert('чужой блок', $badPlace['ok'] === false && $badPlace['error'] === 'placement');

$configFile = __DIR__ . '/config.php';
if (!is_file($configFile)) {
    echo "skip mysql: нет php/config.php\n";
} else {
    $config = require $configFile;
    try {
        $pdo = kuh_pdo($config);
        $pdo->query('SELECT 1 FROM projects LIMIT 1');
        $slug = 'php-check-' . bin2hex(random_bytes(3));
        $created = kuh_create_project($pdo, array(
            'slug' => $slug,
            'category' => 'furniture',
            'title' => 'Проверка PHP',
            'lead' => 'временная запись',
            'cover' => '',
            'coverAlt' => '',
            'sort' => 0,
            'published' => false,
            'placement' => 'works',
            'showOnHome' => true,
            'showOnDirection' => false,
            'specs' => array(array('name' => 'Тип', 'value' => 'Комод')),
            'photos' => array(),
        ));
        kuh_assert('mysql создать', $created && $created['slug'] === $slug && $created['showOnHome'] === true);
        kuh_assert('mysql удалить', kuh_delete_project($pdo, $slug) === true);
        $hidden = kuh_get_project($pdo, $slug);
        kuh_assert('mysql корзина', $hidden && $hidden['deletedAt'] !== null);
        $restored = kuh_restore_project($pdo, $slug);
        kuh_assert('mysql вернуть', $restored && $restored['deletedAt'] === null);
        $pdo->prepare('DELETE FROM projects WHERE slug = ?')->execute(array($slug));
        $articleSlug = 'php-check-article-' . bin2hex(random_bytes(3));
        $article = kuh_create_article($pdo, array(
            'slug' => $articleSlug,
            'title' => 'Проверка статьи',
            'lead' => '',
            'body' => 'текст',
            'cover' => '',
            'coverAlt' => '',
            'publishedOn' => '2026-12-24',
            'published' => false,
        ));
        kuh_assert('mysql статья', $article && $article['slug'] === $articleSlug);
        kuh_delete_article($pdo, $articleSlug);
        $pdo->prepare('DELETE FROM articles WHERE slug = ?')->execute(array($articleSlug));
    } catch (Exception $error) {
        echo 'skip mysql: ' . $error->getMessage() . "\n";
    }
}

exit($failed > 0 ? 1 : 0);
