<?php
declare(strict_types=1);
require_once __DIR__ . '/../../deploy/hostinger/relay-config.php';

// Synthetic inputs for the Node verifier. No deployed configuration is loaded.
$key = str_repeat('ab', 32);
$now = (int)($argv[1] ?? time());
$base = ['REQUEST_URI' => '/api/auth/login', 'REQUEST_METHOD' => 'POST',
    'HTTP_X_FORWARDED_FOR' => '192.0.2.99', 'HTTP_X_REAL_IP' => '192.0.2.88'];
$direct = ['ip_key' => $key, 'ip_source' => 'verified-remote-addr'];
$proxy = ['ip_key' => $key, 'ip_source' => 'verified-proxy', 'trusted_peers' => ['192.0.2.1']];
$a = $base + ['REMOTE_ADDR' => '192.0.2.10'];
$b = $base + ['REMOTE_ADDR' => '2001:db8::1'];
$edge = $base + ['REMOTE_ADDR' => '192.0.2.1'];
if (momeviaRelayProof($a, $proxy, $now) !== [] || momeviaRelayProof($a, ['ip_key' => $key], $now) !== []
    || momeviaRelayProof($a, [], $now) !== []) throw new RuntimeException('Unexpected signing source');
foreach (['a' => [$a,$direct], 'b' => [$b,$direct], 'edge' => [$edge,$proxy]] as $name => [$server,$config]) {
    [$line] = momeviaRelayProof($server, $config, $now);
    $proofs[$name] = substr($line, strlen('X-Momevia-Relay: '));
}
echo json_encode($proofs, JSON_THROW_ON_ERROR);
