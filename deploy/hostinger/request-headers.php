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
