<?php
declare(strict_types=1);

// TLS origin for relay-http.sh, running on loopback inside a networkless container.
$context = stream_context_create(['ssl' => ['local_cert'=>'/tmp/qa.crt', 'local_pk'=>'/tmp/qa.key']]);
$server = stream_socket_server('tls://127.0.0.1:443', $errno, $err, STREAM_SERVER_BIND | STREAM_SERVER_LISTEN, $context);
if (!$server) exit(1);
while ($conn = stream_socket_accept($server, 10)) {
    $request = trim(fgets($conn));
    $headers = [];
    while (($line = fgets($conn)) !== false && trim($line) !== '') {
        [$k,$v] = explode(':', $line, 2);
        $headers[strtolower($k)] = trim($v);
    }
    [$method,$uri] = explode(' ', $request);
    $body = '';
    $remaining = (int)($headers['content-length'] ?? 0);
    while ($remaining > 0 && !feof($conn)) {
        $chunk = fread($conn,$remaining); $body .= $chunk; $remaining -= strlen($chunk);
    }
    $parts = explode(';', $headers['x-momevia-relay'] ?? '');
    $valid = count($parts) === 4 && $parts[2] === '127.0.0.1' &&
        hash_equals($parts[3], hash_hmac('sha256', implode("\n", [$parts[0],$parts[1],$method,$uri,$parts[2]]),hex2bin(str_repeat('ab',32))));
    $reply = "HTTP/1.1 400 Bad Request\r\n";
    if ($valid && $uri === '/api/gifts/gifts/qa-recipient-gift-1234/status?view=reader-v1') {
        $tag = '"reader-qa"';
        $hit = ($headers['if-none-match'] ?? '') === $tag;
        $line = $hit ? '304 Not Modified' : '200 OK';
        fwrite($conn, "HTTP/1.1 $line\r\nConnection: close\r\nETag: $tag\r\nVary: Cookie, X-Momevia-Locale\r\n"
            . "Cache-Control: private, no-cache, must-revalidate\r\n\r\n" . ($hit ? '' : '{}'));
        fclose($conn);
        continue;
    }
    if ($valid && $uri === '/api/auth/google?recover=1') {
        $reply = "HTTP/1.1 302 Found\r\nLocation: https://accounts.example.test/authorize\r\nSet-Cookie: session=qa; HttpOnly\r\nSet-Cookie: oauth=qa; HttpOnly\r\n";
    }
    if ($valid && $uri === '/api/auth/login' && $method === 'POST' && $body === '{}' &&
        ($headers['origin'] ?? '') === 'https://front.test' && ($headers['cookie'] ?? '') === 'session=qa' &&
        !isset($headers['x-forwarded-for'])) {
        $reply = "HTTP/1.1 429 Too Many Requests\r\nRetry-After: 900\r\n";
    }
    fwrite($conn, $reply . "Connection: close\r\nContent-Length: 2\r\nContent-Type: application/json\r\n\r\n{}");
    fclose($conn);
}
