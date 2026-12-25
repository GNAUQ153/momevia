<?php
declare(strict_types=1);
require_once __DIR__ . '/../../deploy/hostinger/request-headers.php';

$session = 'HTTP_X_MOMEVIA_JOURNEY_SESSION';
$trial = 'HTTP_X_MOMEVIA_JOURNEY_TRIAL';
$cases = [
    [[$session => 'session-value', $trial => 'trial-value'], [
        'X-Momevia-Journey-Session: session-value', 'X-Momevia-Journey-Trial: trial-value',
    ]],
    [[], []],
    [[$trial => 'trial-value'], ['X-Momevia-Journey-Trial: trial-value']],
    [[$session => 'session-value'], ['X-Momevia-Journey-Session: session-value']],
    [['HTTP_X_UNLISTED' => 'ignored'], []],
    [[
        'HTTP_COOKIE' => 'session=fixture', 'HTTP_ACCEPT_LANGUAGE' => 'vi',
        'HTTP_ORIGIN' => 'https://example.test', 'HTTP_SEC_FETCH_SITE' => 'same-origin',
        'HTTP_X_MOMEVIA_LOCALE' => 'vi', 'HTTP_X_MUTATION_ID' => 'fixture-mutation',
        'HTTP_X_FORWARDED_FOR' => '192.0.2.1', 'HTTP_X_SERVICE_KEY' => 'fixture-only',
    ], [
        'Accept-Language: vi', 'Origin: https://example.test', 'Sec-Fetch-Site: same-origin',
        'Cookie: session=fixture', 'X-Momevia-Locale: vi', 'X-Mutation-Id: fixture-mutation',
    ]],
];
foreach (['', null, [], 12, "line\rbreak", "line\nbreak"] as $invalid) {
    $cases[] = [[$session => $invalid, $trial => 'ok'], ['X-Momevia-Journey-Trial: ok']];
    $cases[] = [[$session => 'ok', $trial => $invalid], ['X-Momevia-Journey-Session: ok']];
}
foreach ($cases as $index => [$input, $expected]) {
    if (momeviaRequestHeaders($input) !== $expected) {
        throw new RuntimeException("Header contract failed at case " . ($index + 1));
    }
}
// User-Agent chỉ đi kèm báo cáo CSP; chuỗi rỗng, quá dài hoặc có xuống dòng bị bỏ.
$agent = 'Mozilla/5.0 (iPhone) FBAN/FBIOS';
$reportCases = [
    [['HTTP_USER_AGENT' => $agent], '/api/designs/csp-report', ['User-Agent: ' . $agent]],
    [['HTTP_USER_AGENT' => $agent], '/api/auth/session', []],
    [['HTTP_USER_AGENT' => $agent], '/api/designs/csp-report/x', []],
    [[], '/api/designs/csp-report', []],
    [['HTTP_USER_AGENT' => str_repeat('a', 513)], '/api/designs/csp-report', []],
    [['HTTP_USER_AGENT' => "a\r\nX-Evil: 1"], '/api/designs/csp-report', []],
    [['HTTP_USER_AGENT' => ['array']], '/api/designs/csp-report', []],
];
foreach ($reportCases as $index => [$input, $path, $expected]) {
    if (momeviaRequestHeaders($input) !== [] || momeviaReportHeaders($input, $path) !== $expected) {
        throw new RuntimeException("Report header contract failed at case " . ($index + 1));
    }
}
echo (count($cases) + count($reportCases)) . " header cases passed\n";
