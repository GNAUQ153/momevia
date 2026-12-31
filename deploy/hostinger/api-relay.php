<?php
/**
 * Forward same-origin /api requests to the upstream configured outside public_html.
 */
declare(strict_types=1);

require_once __DIR__ . '/relay-config.php';
const MOMEVIA_MAX_BODY = 5 * 1024 * 1024;
header('Cache-Control: private, no-store');

$uri = $_SERVER['REQUEST_URI'] ?? '';
$path = parse_url($uri, PHP_URL_PATH);
$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');

$marketingDocument = $method === 'GET' && $uri === '/admin/marketing';
if ($path === '/api/auth/admin/marketing/action' && !empty($_SERVER['HTTP_CONTENT_ENCODING'])) {
    http_response_code(415);
    exit;
}
if (!$marketingDocument && (!is_string($path) || !preg_match('~^/api/(auth|catalog|checkout|gifts|support|designs|studio)(?:/|$)~D', $path))) {
    http_response_code(404);
    if (($method === 'GET' || $method === 'HEAD') && is_string($path) &&
        ($path === '/api' || str_starts_with($path, '/api/'))) {
        header('Content-Type: application/json; charset=utf-8');
        if ($method === 'GET') echo '{"error":"Không tìm thấy tài nguyên."}';
    }
    exit;
}
if (!in_array($method, ['GET', 'HEAD', 'POST'], true)) {
    header('Allow: GET, HEAD, POST');
    http_response_code(405);
    exit;
}
if (!function_exists('curl_init')) {
    header('Content-Type: application/json; charset=utf-8');
    http_response_code(503);
    echo '{"error":"Hostinger PHP cURL extension is unavailable"}';
    exit;
}

$config = momeviaRelayConfig();
if (!$config) { http_response_code(503); exit; }
$upstream = $config['upstream'] . $uri;
require_once __DIR__ . '/request-headers.php';
$headers = momeviaRequestHeaders($_SERVER);
array_push($headers, ...momeviaReportHeaders($_SERVER, $path));
array_push($headers, ...momeviaRelayProof($_SERVER, $config, time()));
$probe = $_SERVER['HTTP_X_MOMEVIA_STAGING_CHECK'] ?? '';
if ($config['environment'] === 'staging' && $path === '/api/designs/health' &&
    is_string($probe) && preg_match('/^[0-9a-f-]{36}$/D', $probe)) {
    $headers[] = 'X-Momevia-Staging-Check: ' . $probe;
    header('X-Momevia-Staging-Upstream: ' . $config['upstream']);
}

$requestBody = '';
if ($method === 'POST') {
    $length = filter_var($_SERVER['CONTENT_LENGTH'] ?? '0', FILTER_VALIDATE_INT);
    if ($length === false || $length > MOMEVIA_MAX_BODY) {
        http_response_code(413);
        header('Content-Type: application/json; charset=utf-8');
        echo '{"error":"Payload exceeds relay limit"}';
        exit;
    }
    $requestBody = file_get_contents('php://input', false, null, 0, MOMEVIA_MAX_BODY + 1);
    if ($requestBody === false || strlen($requestBody) > MOMEVIA_MAX_BODY) {
        http_response_code(413);
        exit;
    }
}

header('X-Content-Type-Options: nosniff');
$reader = $method === 'GET' && preg_match('~^/api/gifts/gifts/[A-Za-z0-9_-]{18,48}/status$~D', $path)
    && ($_GET['view'] ?? '') === 'reader-v1';
$client = curl_init($upstream);
curl_setopt_array($client, [
    CURLOPT_CUSTOMREQUEST => $method,
    CURLOPT_FOLLOWLOCATION => false, // OAuth redirect stays with browser, not relay.
    CURLOPT_HTTPHEADER => $headers,
    CURLOPT_CONNECTTIMEOUT => 8,
    CURLOPT_TIMEOUT => 45,
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_SSL_VERIFYHOST => 2,
    CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
    CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTPS,
    CURLOPT_HEADERFUNCTION => static function ($handle, string $line) use ($config, $path, $reader, $marketingDocument): int {
        $size = strlen($line);
        if (preg_match('~^HTTP/\S+\s+(\d{3})~', $line, $match)) {
            http_response_code((int) $match[1]);
            return $size;
        }
        if (!str_contains($line, ':')) return $size;
        [$name, $value] = array_map('trim', explode(':', $line, 2));
        if ($reader && strtolower($name) === 'cache-control' && $value === 'private, no-cache, must-revalidate') {
            header('Cache-Control: private, no-cache, must-revalidate');
        }
        $allowed = ['content-type','set-cookie','location','retry-after','x-robots-tag',
            'content-disposition','content-range','accept-ranges','etag','last-modified'];
        if ($reader) $allowed[] = 'vary';
        if ($marketingDocument) $allowed[] = 'content-security-policy';
        if ($config['environment'] === 'staging' && $path === '/api/designs/health') {
            $allowed[] = 'x-momevia-staging-id';
            $allowed[] = 'x-momevia-staging-db';
        }
        if (in_array(strtolower($name), $allowed, true)) {
            // Multiple Set-Cookie headers are required for session + OAuth state.
            header($name . ': ' . $value, strtolower($name) !== 'set-cookie');
        }
        return $size;
    },
    CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk): int {
        echo $chunk;
        return strlen($chunk);
    },
]);
if ($method === 'POST') {
    curl_setopt($client, CURLOPT_POSTFIELDS, $requestBody);
}
if ($method === 'HEAD') {
    curl_setopt($client, CURLOPT_NOBODY, true);
}
$success = curl_exec($client);
$errorNumber = curl_errno($client);
curl_close($client);
if ($success === false && !headers_sent()) {
    header('Cache-Control: private, no-store');
    header('Content-Type: application/json; charset=utf-8');
    http_response_code(502);
    echo '{"error":"Backend connection failed"}';
    error_log('Momevia relay connection failed (cURL ' . $errorNumber . ')');
}
