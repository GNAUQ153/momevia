<?php
declare(strict_types=1);

// File riêng nằm cạnh public_html và được ưu tiên khi đã cài.
function momeviaRelayConfig(): array {
    $file = dirname(__DIR__) . '/momevia-relay-private.php';
    $host = strtolower($_SERVER['HTTP_HOST'] ?? '');
    if (str_ends_with($host, ':443')) $host = substr($host, 0, -4);
    // Chỉ giữ tuyến cũ khi cả thư mục triển khai và tên miền đều đúng production.
    if (!file_exists($file) && !is_link($file) && $host === 'momevia.io.vn' &&
        str_ends_with(str_replace(DIRECTORY_SEPARATOR, '/', __DIR__), '/domains/momevia.io.vn/public_html')) {
        return ['environment' => 'production', 'public_origin' => 'https://momevia.io.vn',
            'upstream' => 'https://momevia-production.up.railway.app'];
    }
    try {
        $config = is_file($file) && is_readable($file) ? require $file : null;
    } catch (ParseError $error) {
        return [];
    }
    if (!is_array($config)) return [];
    foreach (['public_origin', 'upstream'] as $name) {
        if (!is_string($config[$name] ?? null) ||
            !preg_match('~^https://[a-z0-9]+(?:[a-z0-9.-]*[a-z0-9])?$~D', $config[$name])) return [];
    }
    if (!in_array($config['environment'] ?? '', ['production', 'staging'], true)) return [];
    foreach (['public_origin', 'upstream'] as $name) {
        $stagingHost = preg_match('~(?:^|[.-])staging(?:[.-]|$)~', parse_url($config[$name], PHP_URL_HOST)) === 1;
        if ($stagingHost !== ($config['environment'] === 'staging')) return [];
    }
    // A copied production file must not turn a staging vhost into a production relay.
    if ($host !== parse_url($config['public_origin'], PHP_URL_HOST)) return [];
    return $config;
}

function momeviaRelayProof(array $server, array $config, int $now): array {
    $key = $config['ip_key'] ?? '';
    if (!is_string($key) || !preg_match('/^[0-9a-f]{64}$/D', $key)) return [];
    $peer = $server['REMOTE_ADDR'] ?? '';
    if (!filter_var($peer, FILTER_VALIDATE_IP)) return [];
    $source = $config['ip_source'] ?? '';
    if ($source === 'verified-remote-addr') {
        $ip = $peer;
    } elseif ($source === 'verified-proxy' && is_array($config['trusted_peers'] ?? null) &&
        in_array($peer, $config['trusted_peers'], true)) {
        $ip = $server['HTTP_X_REAL_IP'] ?? '';
    } else {
        return [];
    }
    if (!filter_var($ip, FILTER_VALIDATE_IP)) return [];
    $ip = inet_ntop(inet_pton($ip));
    $method = $server['REQUEST_METHOD'];
    $uri = $server['REQUEST_URI'];
    $payload = implode("\n", ['v1', (string)$now, $method, $uri, $ip]);
    $mac = hash_hmac('sha256', $payload, hex2bin($key));
    return ["X-Momevia-Relay: v1;$now;$ip;$mac"];
}
