<?php
/**
 * Relay email tài khoản (mã xác minh, mã đặt lại mật khẩu).
 * Backend POST JSON {to, subject, text} kèm "Authorization: Bearer <token>" (RECOVERY_MAIL_URL/RECOVERY_MAIL_TOKEN);
 * file này gửi tiếp qua Gmail SMTP vì Railway gói Hobby chặn kết nối SMTP ra ngoài.
 * Bí mật nằm ở momevia-mail-private.php cạnh public_html, tách khỏi cấu hình relay API
 * để cấu hình mail sai không làm hỏng tuyến /api.
 */
declare(strict_types=1);

const MOMEVIA_MAIL_MAX_BODY = 64 * 1024;
const MOMEVIA_MAIL_MAX_SUBJECT = 200;
const MOMEVIA_MAIL_MAX_TEXT = 20000;
// Backend đã giới hạn số lần gửi mã; đây là lớp chặn thêm nếu token bị lộ.
const MOMEVIA_MAIL_PER_RECIPIENT_HOUR = 8;
const MOMEVIA_MAIL_PER_DAY = 400;
const MOMEVIA_MAIL_GMAIL = 'ssl://smtp.gmail.com:465';

function momeviaMailAddress(mixed $value): bool {
    return is_string($value) && strlen($value) <= 254 && !preg_match('/[\r\n]/', $value) &&
        preg_match('/^[a-z0-9_+%.-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/iD', $value) === 1;
}

function momeviaMailConfig(mixed $config): ?array {
    if (!is_array($config)) return null;
    $token = $config['token'] ?? null;
    $user = is_string($config['gmail_user'] ?? null) ? strtolower(trim($config['gmail_user'])) : '';
    // Google hiển thị mật khẩu ứng dụng thành từng nhóm 4 ký tự.
    $pass = is_string($config['gmail_app_password'] ?? null) ? str_replace(' ', '', $config['gmail_app_password']) : '';
    if (!is_string($token) || !preg_match('/^[A-Za-z0-9_-]{32,128}$/D', $token)) return null;
    if (!momeviaMailAddress($user) || !preg_match('/^[a-z0-9]{16}$/iD', $pass)) return null;
    // Chỉ test mới trỏ sang máy local qua TCP thường; production luôn là Gmail qua TLS.
    $smtp = $config['smtp'] ?? MOMEVIA_MAIL_GMAIL;
    if (!is_string($smtp) || ($smtp !== MOMEVIA_MAIL_GMAIL && !preg_match('~^tcp://127\.0\.0\.1:\d{2,5}$~D', $smtp))) return null;
    return ['token' => $token, 'user' => $user, 'pass' => $pass, 'smtp' => $smtp];
}

/** Trả ['status' => mã lỗi] hoặc ['message' => [to, subject, text]] khi yêu cầu hợp lệ. */
function momeviaMailRequest(array $server, string $body, array $config): array {
    if (strtoupper((string)($server['REQUEST_METHOD'] ?? '')) !== 'POST') return ['status' => 405];
    $auth = $server['HTTP_AUTHORIZATION'] ?? $server['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (!is_string($auth) || !hash_equals('Bearer ' . $config['token'], $auth)) return ['status' => 401];
    $type = strtolower(trim(explode(';', (string)($server['CONTENT_TYPE'] ?? ''))[0]));
    if ($type !== 'application/json') return ['status' => 415];
    if (strlen($body) > MOMEVIA_MAIL_MAX_BODY) return ['status' => 413];
    try {
        $data = json_decode($body, true, 4, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        return ['status' => 400];
    }
    if (!is_array($data)) return ['status' => 400];
    $to = $data['to'] ?? null;
    $subject = $data['subject'] ?? null;
    $text = $data['text'] ?? null;
    $utf8 = static fn(mixed $value, int $max): bool => is_string($value) && $value !== '' && strlen($value) <= $max
        && preg_match('//u', $value) === 1;
    if (!momeviaMailAddress($to) || !$utf8($subject, MOMEVIA_MAIL_MAX_SUBJECT) || preg_match('/[\r\n]/', $subject)
        || !$utf8($text, MOMEVIA_MAIL_MAX_TEXT)) return ['status' => 400];
    return ['message' => ['to' => $to, 'subject' => $subject, 'text' => $text]];
}

/** Đếm số thư theo người nhận (1 giờ) và theo ngày; file trạng thái nằm ngoài public_html. */
function momeviaMailAllow(string $statePath, string $to, int $now): bool {
    $handle = @fopen($statePath, 'c+');
    if (!$handle) return false;
    try {
        if (!flock($handle, LOCK_EX)) return false;
        $state = json_decode((string)stream_get_contents($handle), true);
        if (!is_array($state)) $state = [];
        $day = gmdate('Y-m-d', $now);
        $count = ($state['day'] ?? '') === $day ? (int)($state['count'] ?? 0) : 0;
        $recent = [];
        foreach (is_array($state['recent'] ?? null) ? $state['recent'] : [] as $key => $times) {
            if (!is_array($times)) continue;
            $times = array_values(array_filter($times, static fn($time) => is_int($time) && $time > $now - 3600));
            if ($times) $recent[$key] = $times;
        }
        // Không lưu địa chỉ email dạng chữ trong file trạng thái.
        $key = hash('sha256', strtolower($to));
        if ($count >= MOMEVIA_MAIL_PER_DAY || count($recent[$key] ?? []) >= MOMEVIA_MAIL_PER_RECIPIENT_HOUR) return false;
        $recent[$key][] = $now;
        $encoded = json_encode(['day' => $day, 'count' => $count + 1, 'recent' => $recent]);
        rewind($handle);
        ftruncate($handle, 0);
        return fwrite($handle, (string)$encoded) !== false && fflush($handle);
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

/** Tiêu đề UTF-8 theo RFC 2047, mỗi đoạn mã hóa không quá 75 ký tự. */
function momeviaMailSubject(string $subject): string {
    $words = [];
    $chunk = '';
    foreach (preg_split('//u', $subject, -1, PREG_SPLIT_NO_EMPTY) as $char) {
        if (strlen($chunk . $char) > 45) {
            $words[] = '=?UTF-8?B?' . base64_encode($chunk) . '?=';
            $chunk = '';
        }
        $chunk .= $char;
    }
    $words[] = '=?UTF-8?B?' . base64_encode($chunk) . '?=';
    return implode("\r\n ", $words);
}

function momeviaSmtpSend(array $config, string $to, string $subject, string $text, int $now): bool {
    $context = stream_context_create(['ssl' => [
        'verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => 'smtp.gmail.com',
    ]]);
    // Backend chờ relay tối đa 5 giây.
    $socket = @stream_socket_client($config['smtp'], $errorNumber, $errorText, 4, STREAM_CLIENT_CONNECT, $context);
    if (!$socket) return false;
    stream_set_timeout($socket, 4);
    $read = static function () use ($socket): int {
        while (($line = fgets($socket, 2048)) !== false) {
            if (strlen($line) < 4 || $line[3] !== '-') return (int)substr($line, 0, 3);
        }
        return 0;
    };
    $send = static function (string $line, int ...$expected) use ($socket, $read): bool {
        return fwrite($socket, $line . "\r\n") !== false && in_array($read(), $expected, true);
    };
    try {
        if ($read() !== 220 || !$send('EHLO momevia.io.vn', 250)) return false;
        if (!$send('AUTH LOGIN', 334) || !$send(base64_encode($config['user']), 334)
            || !$send(base64_encode($config['pass']), 235)) return false;
        if (!$send('MAIL FROM:<' . $config['user'] . '>', 250) || !$send('RCPT TO:<' . $to . '>', 250, 251)
            || !$send('DATA', 354)) return false;
        $headers = [
            'Date: ' . gmdate('D, d M Y H:i:s', $now) . ' +0000',
            'From: Momevia <' . $config['user'] . '>',
            'To: <' . $to . '>',
            'Subject: ' . momeviaMailSubject($subject),
            'Message-ID: <' . bin2hex(random_bytes(16)) . '@momevia.io.vn>',
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: base64',
            'Auto-Submitted: auto-generated',
        ];
        // Nội dung base64 nên không có dòng nào bắt đầu bằng dấu chấm cần escape.
        $body = rtrim(chunk_split(base64_encode($text), 76, "\r\n"));
        if (!$send(implode("\r\n", $headers) . "\r\n\r\n" . $body . "\r\n.", 250)) return false;
        $send('QUIT', 221);
        return true;
    } finally {
        fclose($socket);
    }
}

function momeviaMailRelayMain(): void {
    header('Cache-Control: no-store');
    header('X-Robots-Tag: noindex, nofollow');
    $private = dirname(__DIR__) . '/momevia-mail-private.php';
    try {
        $config = momeviaMailConfig(is_file($private) && is_readable($private) ? require $private : null);
    } catch (Throwable) {
        $config = null;
    }
    if (!$config) {
        http_response_code(503);
        return;
    }
    $server = $_SERVER;
    // Một số máy chủ không chuyển header Authorization vào $_SERVER.
    if (!isset($server['HTTP_AUTHORIZATION']) && function_exists('getallheaders')) {
        foreach (getallheaders() as $name => $value) {
            if (strtolower((string)$name) === 'authorization') $server['HTTP_AUTHORIZATION'] = $value;
        }
    }
    $body = (string)file_get_contents('php://input', false, null, 0, MOMEVIA_MAIL_MAX_BODY + 1);
    $request = momeviaMailRequest($server, $body, $config);
    $status = $request['status'] ?? 204;
    if ($status === 405) header('Allow: POST');
    if (isset($request['message'])) {
        $message = $request['message'];
        if (!momeviaMailAllow(dirname(__DIR__) . '/momevia-mail-state.json', $message['to'], time())) {
            $status = 429;
        } elseif (!momeviaSmtpSend($config, $message['to'], $message['subject'], $message['text'], time())) {
            // Không ghi địa chỉ người nhận hay phản hồi của Gmail vào log.
            error_log('Momevia mail relay: Gmail did not accept the message');
            $status = 502;
        }
    }
    http_response_code($status);
}

if (PHP_SAPI !== 'cli') momeviaMailRelayMain();
