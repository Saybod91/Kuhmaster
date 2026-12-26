<?php
/**
 * Проверка заявки и сборка тела amoCRM. Поведение совпадает с backend/lead.js.
 */

/**
 * Приводит телефон к +7XXXXXXXXXX.
 *
 * @param mixed $value Телефон из формы.
 * @return string Пустая строка, если это не номер РФ.
 */
function kuh_phone($value)
{
    $digits = preg_replace('/\D/', '', kuh_text($value, 40));
    if (strlen($digits) === 11 && $digits[0] === '8') {
        $digits = '7' . substr($digits, 1);
    }
    if (strlen($digits) === 10) {
        $digits = '7' . $digits;
    }
    if (strlen($digits) !== 11 || $digits[0] !== '7') {
        return '';
    }
    return '+' . $digits;
}

/**
 * Имя: минимум две буквы.
 *
 * @param mixed $value Имя из формы.
 * @return string
 */
function kuh_name($value)
{
    $text = kuh_line($value, 80);
    if (!preg_match_all('/[A-Za-zА-Яа-яЁё]/u', $text, $letters) || count($letters[0]) < 2) {
        return '';
    }
    return $text;
}

/**
 * Оставляет путь страницы, который начинается с одного слэша.
 *
 * @param mixed $value pathname + search.
 * @return string
 */
function kuh_page($value)
{
    $text = kuh_text($value, 300);
    if (!kuh_starts($text, '/') || kuh_starts($text, '//') || strpos($text, '\\') !== false || strpos($text, '://') !== false) {
        return '';
    }
    return $text;
}

/**
 * Проверяет заявку.
 *
 * @param mixed $body JSON.
 * @return array ok/error либо ok/lead.
 */
function kuh_validate_lead($body)
{
    if (!is_array($body)) {
        return array('ok' => false, 'error' => 'bad');
    }
    $source = isset($body['source']) ? $body['source'] : '';
    if ($source !== 'quiz' && $source !== 'feedback' && $source !== 'contact') {
        return array('ok' => false, 'error' => 'bad');
    }
    if (!isset($body['agree']) || $body['agree'] !== true) {
        return array('ok' => false, 'error' => 'agree');
    }
    $name = kuh_name(isset($body['name']) ? $body['name'] : '');
    if ($name === '') {
        return array('ok' => false, 'error' => 'name');
    }
    $phone = kuh_phone(isset($body['phone']) ? $body['phone'] : '');
    if ($phone === '') {
        return array('ok' => false, 'error' => 'phone');
    }
    $labels = array(
        'quiz' => 'Квиз расчёта',
        'feedback' => 'Модалка «Обсудим ваш проект»',
        'contact' => 'Секция «Обсудите проект»',
    );
    $lead = array(
        'source' => $source,
        'sourceLabel' => $labels[$source],
        'name' => $name,
        'phone' => $phone,
        'email' => '',
        'page' => kuh_page(isset($body['page']) ? $body['page'] : ''),
        'channel' => '',
        'channelLabel' => '',
        'handle' => '',
        'shape' => '',
        'shapeLabel' => '',
        'length' => '',
        'lengthLabel' => '',
        'facade' => '',
        'facadeLabel' => '',
        'ip' => '',
        'sentAt' => time(),
    );
    if ($source !== 'quiz') {
        return array('ok' => true, 'lead' => $lead);
    }
    $channels = array(
        'telegram' => 'Telegram',
        'whatsapp' => 'WhatsApp',
        'max' => 'MAX',
        'vk' => 'ВКонтакте',
        'phone' => 'Телефон',
        'email' => 'Электронная почта',
    );
    $shapes = array(
        'straight' => 'Прямая',
        'corner' => 'Угловая',
        'u-shape' => 'П-образная',
        'island' => 'С островом',
        'advice' => 'Нужен совет',
    );
    $lengths = array(
        'to-3' => 'До 3 метров',
        '3-4' => '3–4 метра',
        '4-5' => '4–5 метров',
        '5-6' => '5–6 метров',
        'over-6' => 'Более 6 метров',
    );
    $facades = array(
        'gloss' => 'Глянцевые',
        'matte' => 'Матовые',
        'wood' => 'Под дерево',
        'mix' => 'Сочетание нескольких отделок',
        'advice' => 'Нужен совет',
    );
    $channel = isset($body['channel']) ? (string) $body['channel'] : '';
    $shape = isset($body['shape']) ? (string) $body['shape'] : '';
    $length = isset($body['length']) ? (string) $body['length'] : '';
    $facade = isset($body['facade']) ? (string) $body['facade'] : '';
    if (!isset($channels[$channel]) || !isset($shapes[$shape]) || !isset($lengths[$length]) || !isset($facades[$facade])) {
        return array('ok' => false, 'error' => 'quiz');
    }
    $lead['channel'] = $channel;
    $lead['channelLabel'] = $channels[$channel];
    $lead['shape'] = $shape;
    $lead['shapeLabel'] = $shapes[$shape];
    $lead['length'] = $length;
    $lead['lengthLabel'] = $lengths[$length];
    $lead['facade'] = $facade;
    $lead['facadeLabel'] = $facades[$facade];
    $handle = kuh_text(isset($body['handle']) ? $body['handle'] : '', 120);
    if ($channel !== 'phone' && $channel !== 'whatsapp') {
        if ($handle === '') {
            return array('ok' => false, 'error' => 'quiz');
        }
        if ($channel === 'email' && !preg_match('/^[^\s@]+@[^\s@]+\.[^\s@]+$/', $handle)) {
            return array('ok' => false, 'error' => 'quiz');
        }
        $lead['handle'] = $handle;
        if ($channel === 'email') {
            $lead['email'] = $handle;
        }
    }
    return array('ok' => true, 'lead' => $lead);
}

/**
 * Название сделки.
 *
 * @param array $lead Проверенная заявка.
 * @return string
 */
function kuh_lead_title($lead)
{
    $titles = array(
        'quiz' => 'Квиз',
        'feedback' => 'Заявка с сайта',
        'contact' => 'Обсудить проект',
    );
    $prefix = isset($titles[$lead['source']]) ? $titles[$lead['source']] : 'Заявка с сайта';
    return kuh_text($prefix . ' · ' . $lead['name'], 200);
}

/**
 * Текст примечания к сделке.
 *
 * @param array $lead Заявка.
 * @return string
 */
function kuh_lead_note($lead)
{
    $lines = array(
        'Источник: ' . $lead['sourceLabel'],
        'Страница: ' . ($lead['page'] !== '' ? $lead['page'] : '—'),
        'Имя: ' . $lead['name'],
        'Телефон: ' . $lead['phone'],
    );
    if ($lead['channelLabel'] !== '') {
        $lines[] = 'Канал: ' . $lead['channelLabel'];
    }
    if ($lead['handle'] !== '') {
        $lines[] = 'Контакт канала: ' . $lead['handle'];
    }
    if ($lead['shapeLabel'] !== '') {
        $lines[] = 'Форма кухни: ' . $lead['shapeLabel'];
    }
    if ($lead['lengthLabel'] !== '') {
        $lines[] = 'Длина: ' . $lead['lengthLabel'];
    }
    if ($lead['facadeLabel'] !== '') {
        $lines[] = 'Фасады: ' . $lead['facadeLabel'];
    }
    if ($lead['ip'] !== '') {
        $lines[] = 'IP: ' . $lead['ip'];
    }
    $stamp = isset($lead['sentAt']) ? (int) $lead['sentAt'] : time();
    $lines[] = 'Время: ' . gmdate('d.m.Y H:i', $stamp + 3 * 3600);
    return implode("\n", $lines);
}

/**
 * Тело POST /api/v4/leads/complex.
 *
 * @param array $lead   Заявка.
 * @param array $config id воронки, статуса и ответственного. 0 значит не передавать.
 * @return array
 */
function kuh_amo_body($lead, $config)
{
    $fields = array(
        array(
            'field_code' => 'PHONE',
            'values' => array(array('value' => $lead['phone'], 'enum_code' => 'MOB')),
        ),
    );
    if ($lead['email'] !== '') {
        $fields[] = array(
            'field_code' => 'EMAIL',
            'values' => array(array('value' => $lead['email'], 'enum_code' => 'WORK')),
        );
    }
    $tag = 'заявка';
    if ($lead['source'] === 'quiz') {
        $tag = 'квиз';
    } elseif ($lead['source'] === 'feedback') {
        $tag = 'модалка';
    }
    $item = array(
        'name' => kuh_lead_title($lead),
        '_embedded' => array(
            'contacts' => array(
                array(
                    'name' => $lead['name'],
                    'custom_fields_values' => $fields,
                ),
            ),
            'tags' => array(
                array('name' => 'сайт'),
                array('name' => $tag),
            ),
        ),
    );
    if (!empty($config['pipeline_id'])) {
        $item['pipeline_id'] = (int) $config['pipeline_id'];
    }
    if (!empty($config['status_id'])) {
        $item['status_id'] = (int) $config['status_id'];
    }
    if (!empty($config['responsible_user_id'])) {
        $item['responsible_user_id'] = (int) $config['responsible_user_id'];
    }
    return array($item);
}

/**
 * Субдомен amo: латиница, цифры, дефис.
 *
 * @param string $value Значение из конфига.
 * @return string
 */
function kuh_subdomain($value)
{
    $text = strtolower(kuh_text($value, 64));
    if (!preg_match('/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/', $text)) {
        return '';
    }
    return $text;
}
