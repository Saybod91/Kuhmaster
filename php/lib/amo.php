<?php
/**
 * Отправка заявки в amoCRM v4. Токен уходит только в заголовке.
 */

/**
 * Режим интеграции для /api/health.
 *
 * @param array $config Конфиг.
 * @return string dry-run, live или unconfigured.
 */
function kuh_mode($config)
{
    if (!empty($config['amo']['dry_run'])) {
        return 'dry-run';
    }
    $sub = kuh_subdomain(isset($config['amo']['subdomain']) ? $config['amo']['subdomain'] : '');
    $token = kuh_text(isset($config['amo']['token']) ? $config['amo']['token'] : '', 4000);
    if ($sub !== '' && $token !== '') {
        return 'live';
    }
    return 'unconfigured';
}

/**
 * Создаёт сделку и пишет примечание. Ошибка примечания сделку не отменяет.
 *
 * @param array $config Конфиг amo.
 * @param array $lead   Проверенная заявка.
 * @return int Id сделки.
 * @throws RuntimeException Если amo отклонил запрос или не вернул id.
 */
function kuh_push_lead($config, $lead)
{
    $amo = $config['amo'];
    $amo['subdomain'] = kuh_subdomain(isset($amo['subdomain']) ? $amo['subdomain'] : '');
    $amo['token'] = kuh_text(isset($amo['token']) ? $amo['token'] : '', 4000);
    $pipeline = !empty($amo['pipeline_id']) ? (int) $amo['pipeline_id'] : kuh_amo_pipeline($amo);
    $amo['pipeline_id'] = $pipeline;
    $created = kuh_amo_fetch($amo, '/api/v4/leads/complex', kuh_amo_body($lead, $amo), 'POST');
    $row = (is_array($created) && isset($created[0])) ? $created[0] : $created;
    if (!is_array($row) || empty($row['id'])) {
        throw new RuntimeException('amo empty');
    }
    $id = (int) $row['id'];
    try {
        kuh_amo_fetch($amo, '/api/v4/leads/' . $id . '/notes', array(
            array(
                'note_type' => 'common',
                'params' => array('text' => kuh_lead_note($lead)),
            ),
        ), 'POST');
    } catch (Exception $error) {
        error_log('[lead] примечание не записалось ' . $id);
    }
    return $id;
}

/**
 * Главная воронка аккаунта, если id в конфиге не задан.
 *
 * @param array $amo Субдомен и токен.
 * @return int
 * @throws RuntimeException
 */
function kuh_amo_pipeline($amo)
{
    $data = kuh_amo_fetch($amo, '/api/v4/leads/pipelines', null, 'GET');
    $pipelines = array();
    if (is_array($data) && isset($data['_embedded']['pipelines']) && is_array($data['_embedded']['pipelines'])) {
        $pipelines = $data['_embedded']['pipelines'];
    }
    $main = null;
    foreach ($pipelines as $item) {
        if (is_array($item) && !empty($item['is_main'])) {
            $main = $item;
            break;
        }
    }
    if ($main === null && count($pipelines) > 0) {
        $main = $pipelines[0];
    }
    if (!is_array($main) || empty($main['id'])) {
        throw new RuntimeException('amo pipeline');
    }
    return (int) $main['id'];
}

/**
 * JSON-запрос к amoCRM.
 *
 * @param array      $amo    Субдомен и токен.
 * @param string     $path   Путь с /api/v4.
 * @param mixed      $body   Тело или null для GET.
 * @param string     $method HTTP-метод.
 * @return mixed
 * @throws RuntimeException
 */
function kuh_amo_fetch($amo, $path, $body, $method)
{
    if (empty($amo['subdomain']) || empty($amo['token'])) {
        throw new RuntimeException('amo config');
    }
    $url = 'https://' . $amo['subdomain'] . '.amocrm.ru' . $path;
    $headers = array(
        'Authorization: Bearer ' . $amo['token'],
        'Accept: application/json',
    );
    $payload = null;
    if ($body !== null) {
        $headers[] = 'Content-Type: application/json';
        $payload = json_encode($body, JSON_UNESCAPED_UNICODE);
    }
    if (!function_exists('curl_init')) {
        throw new RuntimeException('curl');
    }
    $ch = curl_init($url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
    curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    if ($payload !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $payload);
    }
    $text = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($text === false || $code < 200 || $code >= 300) {
        throw new RuntimeException('amo ' . $code);
    }
    if ($text === '') {
        return null;
    }
    $decoded = json_decode($text, true);
    if ($decoded === null && $text !== 'null') {
        throw new RuntimeException('amo json');
    }
    return $decoded;
}
