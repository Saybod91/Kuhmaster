<?php
/**
 * Образец настроек. Скопируй в php/config.php и заполни. config.php в git не класть.
 * PHP 7.2 и новее. База — MySQL из sql/kuhmaster.sql.
 */
return array(
    'db' => array(
        'host' => '127.0.0.1',
        'port' => 3306,
        'name' => 'kuhmaster',
        'user' => 'kuhmaster',
        'pass' => '',
    ),
    'admin_password' => '',
    'amo' => array(
        'dry_run' => true,
        'subdomain' => '',
        'token' => '',
        'pipeline_id' => 0,
        'status_id' => 0,
        'responsible_user_id' => 0,
    ),
);
