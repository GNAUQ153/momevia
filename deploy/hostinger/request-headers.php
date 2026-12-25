<?php
declare(strict_types=1);

function momeviaRequestHeaders(array $server): array {
    $headers = [];
    foreach ([
        'HTTP_ACCEPT' => 'Accept',
        'HTTP_ACCEPT_LANGUAGE' => 'Accept-Language',
        'HTTP_ORIGIN' => 'Origin',
        'HTTP_SEC_FETCH_SITE' => 'Sec-Fetch-Site',
        'HTTP_COOKIE' => 'Cookie',
        'HTTP_AUTHORIZATION' => 'Authorization',
        'HTTP_RANGE' => 'Range',
        'HTTP_IF_NONE_MATCH' => 'If-None-Match',
        'HTTP_IF_MODIFIED_SINCE' => 'If-Modified-Since',
        'HTTP_X_MOMEVIA_JOURNEY_SESSION' => 'X-Momevia-Journey-Session',
        'HTTP_X_MOMEVIA_JOURNEY_TRIAL' => 'X-Momevia-Journey-Trial',
        'HTTP_X_MOMEVIA_LOCALE' => 'X-Momevia-Locale',
        'HTTP_X_MUTATION_ID' => 'X-Mutation-Id',
        'HTTP_X_REQUEST_ID' => 'X-Request-Id',
        'CONTENT_TYPE' => 'Content-Type',
    ] as $serverKey => $httpName) {
        $value = $server[$serverKey] ?? '';
        if (is_string($value) && $value !== '' && !str_contains($value, "\r") && !str_contains($value, "\n")) {
            $headers[] = $httpName . ': ' . $value;
        }
    }
    return $headers;
}

// Riêng báo cáo CSP: chuyển User-Agent để Backend ghi nhóm trình duyệt (Facebook, Zalo, Safari iOS...).
// Các API khác vẫn không nhận User-Agent; Backend không ghi nguyên chuỗi này vào log.
function momeviaReportHeaders(array $server, string $path): array {
    if ($path !== '/api/designs/csp-report') return [];
    $value = $server['HTTP_USER_AGENT'] ?? '';
    if (!is_string($value) || $value === '' || strlen($value) > 512 || preg_match('/[\r\n]/', $value)) return [];
    return ['User-Agent: ' . $value];
}
