#!/bin/sh
set -eu
# Only /fixture and /relay are mounted read-only; all generated files are ephemeral.
mkdir -p /tmp/site/public_html
cp /relay/*.php /tmp/site/public_html/
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost -addext subjectAltName=DNS:localhost \
  -keyout /tmp/qa.key -out /tmp/qa.crt >/dev/null 2>&1
cat > /tmp/site/momevia-relay-private.php <<'PHP'
<?php return ['environment'=>'production','upstream'=>'https://localhost','public_origin'=>'https://front.test',
'ip_source'=>'verified-remote-addr','ip_key'=>str_repeat('ab',32)];
PHP
php /fixture/relay-http.php >/tmp/mock.log 2>&1 &
php -d curl.cainfo=/tmp/qa.crt -S 127.0.0.1:9000 /tmp/site/public_html/api-relay.php >/tmp/php.log 2>&1 &
for i in 1 2 3 4 5; do
  if curl -s -o /dev/null http://127.0.0.1:9000/; then break; fi
  sleep 1
done
request() { curl -sS --max-time 5 -H 'Host: front.test' "$@"; }
code=$(curl -sS --max-time 5 -H 'Host: front.test:443' -D /tmp/header -o /dev/null -w '%{http_code}' 'http://127.0.0.1:9000/api/auth/google?recover=1')
test "$code" = 302
test "$(grep -ic '^Set-Cookie:' /tmp/header)" = 2
grep -iq '^Location: https://accounts.example.test/authorize' /tmp/header
code=$(request -H 'Cookie: session=qa' -H 'Origin: https://front.test' -H 'X-Momevia-Relay: ignored' -H 'X-Forwarded-For: 192.0.2.99' \
  -d '{}' -D /tmp/header -o /dev/null -w '%{http_code}' http://127.0.0.1:9000/api/auth/login)
test "$code" = 429
grep -iq '^Retry-After: 900' /tmp/header
reader='http://127.0.0.1:9000/api/gifts/gifts/qa-recipient-gift-1234/status?view=reader-v1'
test "$(request -D /tmp/header -o /tmp/body -w '%{http_code}' "$reader")" = 200
grep -iq '^etag: "reader-qa"' /tmp/header
grep -iq '^vary: Cookie, X-Momevia-Locale' /tmp/header
grep -iq '^cache-control: private, no-cache, must-revalidate' /tmp/header
test "$(request -H 'If-None-Match: "reader-qa"' -D /tmp/header -o /dev/null -w '%{http_code}/%{size_download}' "$reader")" = 304/0
grep -iq '^cache-control: private, no-cache, must-revalidate' /tmp/header
test "$(curl -s -H 'Host: staging.front.test' -o /dev/null -w '%{http_code}' http://127.0.0.1:9000/api/auth/login)" = 503
mkdir -p /tmp/site/tests/fixtures /tmp/site/deploy/hostinger
cp /fixture/relay-request-headers.php /tmp/site/tests/fixtures/
cp /relay/request-headers.php /tmp/site/deploy/hostinger/
# A staging hostname cannot be paired with a production upstream, even with a wrong mode.
sed -i 's/front\.test/staging.front.test/g' /tmp/site/momevia-relay-private.php
test "$(curl -s -H 'Host: staging.front.test' -o /dev/null -w '%{http_code}' http://127.0.0.1:9000/api/auth/login)" = 503
php -n /tmp/site/tests/fixtures/relay-request-headers.php
echo 'PASS TLS relay, cookies, OAuth redirect, Origin, Retry-After, signature, wrong vhost'
