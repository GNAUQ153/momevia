<?php
declare(strict_types=1);

$path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
if (!is_string($path) || !preg_match('~^/g/([A-Za-z0-9_-]{18,48})/?$~D', $path, $matches)) {
    http_response_code(404);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET' && $method !== 'HEAD') {
    header('Allow: GET, HEAD');
    http_response_code(405);
    exit;
}

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: private, no-store');
header('X-Robots-Tag: noindex, nofollow, noarchive');
require_once __DIR__ . '/relay-config.php';
$config = momeviaRelayConfig();
if (!$config) { http_response_code(503); exit; }
$html = file_get_contents(__DIR__ . '/index.html');
if ($html === false) {
    http_response_code(500);
    exit;
}
if ($method === 'HEAD') exit;
$html = preg_replace('~(<link id="app-fonts" rel="stylesheet" href=")[^"]+("[^>]*\bdata-reader-css="(/assets/app/reader-[A-Z0-9]+\.css)"[^>]*>)~',
    '$1$3$2', $html, 1);
$publicOrigin = $config['public_origin'];
$slug = $matches[1];
$canonical = isset($_GET['invite']) || isset($_GET['r']) ? '' :
    '<meta property="og:url" content="' . $publicOrigin . '/g/' . $slug . '" />';
$imageUrl = $publicOrigin . '/api/gifts/gifts/' . $slug . '/share-preview.jpg';

echo preg_replace_callback('~<!-- gift-share-meta(.*?)gift-share-meta -->~s',
    static fn (array $meta): string => strtr($meta[1], [
        '{{GIFT_URL_META}}' => $canonical,
        '{{GIFT_IMAGE_URL}}' => $imageUrl,
    ]), $html, 1);
