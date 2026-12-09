# Momevia · IP qua relay và đo tải staging

## Trạng thái ngày 09/12/2026

Checkout xuất phát từ `main@9fc5d76a`, cây Git sạch trước khi sửa. `npm start` gọi `dev.mjs → src/bootstrap/start.mjs → createHttpApp`. Production trong project Railway `appealing-grace` dùng deployment CLI `2f645476`; Dashboard hiển thị Node 24.22.3 và một replica. Chưa đối chiếu được SHA của gói CLI hoặc byte PHP trên Hostinger với checkout. Menu Environments của project chỉ hiển thị **production**. Chưa có vhost, database, tài khoản, số worker PHP hoặc telemetry staging được xác minh. Không có số liệu capacity staging hoặc thay đổi triển khai.

## Cấu hình hai đầu

Webroot chứa các file từ `npm run build:hostinger`. Tạo file **momevia-relay-private.php cạnh thư mục webroot** (ví dụ `domains/<site>/momevia-relay-private.php` khi webroot là `public_html`). Chỉ PHP của site và quản trị viên đọc được file này. Tạo file trên host, ngoài repo và gói phát hành. Mỗi môi trường dùng file và khóa riêng. Ví dụ cấu trúc cho staging:

```php
<?php
return [
    'environment' => 'staging',
    'public_origin' => 'https://staging.example.test',
    'upstream' => 'https://app-staging.example.test',
    'ip_source' => '',
    'ip_key' => '',
];
```

Hai origin phải là HTTPS, không port, đường dẫn hoặc dấu gạch cuối. Chọn vhost staging và upstream có nhãn `staging` trong hostname. Relay kiểm tra Host trùng origin được cấu hình. Với production, đặt `public_origin` là `https://momevia.io.vn`, `upstream` là `https://momevia-production.up.railway.app` và `environment` là `production`.

### Thứ tự triển khai Hostinger

1. Lưu bộ webroot đang chạy để có thể khôi phục. Cài cấu hình riêng cạnh `public_html` và kiểm tra cú pháp bằng `php -l momevia-relay-private.php`. Đối chiếu hai hostname với vhost và Railway của đúng môi trường.
2. Cập nhật backend, sau đó thay cả bộ webroot từ `npm run build:hostinger`, gồm PHP, `.htaccess` và tài nguyên frontend. Nếu chưa có file riêng, chỉ tên miền chính xác `momevia.io.vn` tại thư mục thực kết thúc bằng `/domains/momevia.io.vn/public_html` được dùng upstream production cũ, với ký IP tắt. Staging và webroot bố trí khác cần file riêng. File riêng sai cấu hình trả 503.
3. Qua domain công khai, kiểm tra bằng GET rằng `/api/designs/health` trả JSON đúng môi trường và `/g/<slug-QA>` mở được thiệp. Với thiệp QA công khai, kiểm tra GET reader lần đầu trả 200 kèm ETag, rồi gửi lại ETag trong `If-None-Match` và kiểm tra 304. Nếu lỗi, khôi phục bộ webroot và cấu hình của cùng môi trường.

**Nguồn IP.** Theo Hostinger, tầng hosting thường phục hồi IP khách vào PHP `REMOTE_ADDR`. Cấu hình thực tế của vhost Momevia chưa được xác nhận. Trên đúng vhost staging, dùng hai mạng có IP công cộng đã biết, so khớp kết quả tại PHP với hai IP đó qua kênh quản trị riêng, kể cả khi truy cập origin trực tiếp nếu origin cho phép. Không thêm endpoint chẩn đoán công khai. Chỉ bật `verified-remote-addr` sau khi đối chiếu thành công. Nếu PHP thấy IP edge, xin Hostinger xác nhận các peer trực tiếp và quy tắc edge **ghi đè** X-Real-IP. Khi đã xác minh, đặt `ip_source = verified-proxy` và `trusted_peers` là mảng địa chỉ peer chính xác do nhà cung cấp xác nhận. Có proxy thứ hai trước CDN thì phải xác minh được IP cuối cùng trước khi bật. Nếu nguồn chưa rõ, bỏ trống `ip_source`. [Tài liệu Hostinger về IP khách](https://www.hostinger.com/support/hostinger-cdn-visitor-ip-addresses-in-logs-and-analytics/)

Tạo **32 byte ngẫu nhiên**, mã hóa thành **64 ký tự hex thường**, ghi trực tiếp vào kho bí mật. Đặt cùng giá trị vào `ip_key` ở PHP và biến server `MOMEVIA_RELAY_IP_KEY` ở Railway. Không đặt vào JS, .htaccess công khai, lịch sử lệnh, PR, screenshot hoặc log request headers. Đồng bộ đồng hồ hai máy. PHP ký phiên bản, giây Unix, method, request-target nguyên bản gồm query và IP chuẩn hóa bằng HMAC-SHA256. Backend kiểm MAC theo thời gian hằng và cho phép lệch tối đa 30 giây. TLS bảo vệ header trên tuyến. Chữ ký là xác nhận nguồn IP có thời hạn, có thể được phát lại cho cùng method và target trong cửa sổ đó nếu bị lộ. Chữ ký không cấp quyền truy cập thiệp hoặc tài khoản.

Trên monolith, header được kiểm trước khi router bỏ prefix. Thiếu/sai khóa, chữ ký, method, target hoặc thời gian thì dùng IP socket. Cơ chế gateway loopback cũ vẫn hoạt động ở entry point legacy. Bản PHP mới chỉ chuyển tiếp header cho phép. Cookie, Origin, OAuth Location, nhiều Set-Cookie và Retry-After có fixture. Hai người chung IP công cộng vẫn có thể chung quota. Email, người nhận, tài khoản, slug và hạn mức toàn cục tiếp tục do limiter nghiệp vụ hiện có xử lý.

**Rollback.** Để ngừng dùng IP ký, bỏ `ip_source` ở PHP; backend lập tức quay về peer trên các request tiếp theo. Khi backend bỏ khóa hoặc đang xoay khóa, chữ ký lệch cũng rơi về peer. Việc này có thể khiến nhiều khách chung quota tạm thời. Giữ cấu hình upstream đã xác minh trong thời gian rollback. Nếu hoàn nguyên bản PHP, phục hồi **cả bộ file của đúng môi trường**. Bản relay cũ trỏ cứng production nên không được dùng ở staging. Với staging, nếu chưa có bộ cũ trỏ đúng đích thì dừng relay bằng cách bỏ cấu hình riêng (503). Các thay đổi trên không có migration hoặc yêu cầu sửa dữ liệu.

## Chạy một nấc staging

1. Xác nhận deployment frontend, vhost PHP, domain Railway, ID environment staging và MySQL staging độc lập trong control plane. Kiểm tra env `DESIGNS_STORAGE`, `GIFTS_STORAGE`, `IDENTITY_STORAGE` cùng là `mysql`. Từ MySQL staging đã xác nhận độc lập, đọc `SELECT DATABASE(), @@server_uuid`. Lưu tên DB và UUID vào fixture riêng. Không lấy giá trị kỳ vọng từ chính API cần kiểm tra. Đối chiếu Hostinger PHP workers đang dùng/tối đa, Railway CPU/RAM cho cả app và DB, cùng giới hạn MySQL. Bật `MOMEVIA_PERF_INTERVAL_MS=30000` trên backend staging để lấy log tổng hợp `momevia.performance`.
2. Tạo UUID mới cho lượt đo. Dùng làm nội dung tin nhắn trong một thiệp **QA công khai** chỉ có ở DB staging và nội dung file tĩnh `/.well-known/momevia-staging.txt` chỉ có trên frontend staging. Thiệp kiểu single, mở bằng link, cho trả lời bằng link. Chuẩn bị mỗi VU một tài khoản QA khác nhau có email đuôi `@example.test`, có thể đăng nhập. Chọn một URL JS/CSS thật từ HTML staging. Dọn thiệp/replies/tài khoản thử sau cả chiến dịch theo quy trình của staging.
3. Tạo JSON bên ngoài repo, quyền đọc hạn chế, theo mẫu dưới đây. Các cờ `verified*` ghi nhận việc đã kiểm tra trong bước 1. CLI tiếp tục kiểm tra qua mạng trước khi gửi lượt tải hoặc thông tin đăng nhập. Nó kiểm file tĩnh, health trực tiếp và qua relay, upstream mà PHP đã chọn, ID environment Railway và dấu xác nhận từ **UUID MySQL + schema thật** với nonce mới. Sau đó nó đọc thiệp chứa marker ở cả hai đường. Đích HTTPS, không theo redirect. Khoảng đo không tính 5 GET kiểm tra trước và 5 GET thăm dò sau mỗi nấc.
4. Chạy `npm run --silent perf:staging -- "<fixture.json>" read 1`. Thay `read` bằng `static`, `reply` hoặc `login`. Chọn từng nấc **1 → 2 → 5 → 10 VU**, từng hành trình độc lập. Mỗi VU thực hiện tối đa 5 hành trình theo thứ tự, nghỉ 2 giây giữa các lượt. Một lần gọi chỉ chạy một nấc. Lưu JSON kết quả và thời gian UTC để đối chiếu log. Không tăng nấc nếu còn thiếu metrics hoặc chưa xác nhận hồi phục.

```json
{
  "front": "https://staging.example.test",
  "backend": "https://app-staging.example.test",
  "environmentId": "<UUID Railway staging>",
  "database": "momevia_staging",
  "databaseUuid": "<UUID MySQL staging từ control plane>",
  "verifiedDatabaseIsolation": true,
  "verifiedPhpOrigin": true,
  "slug": "<slug thiệp QA>",
  "marker": "<UUID mới cho lần thử>",
  "asset": "/assets/app/<ten-bundle-thuc>.js",
  "accounts": [{"email":"perf01@example.test","password":"<mật khẩu QA>"}]
}
```

### Tiêu chí đặt trước và bảng bàn giao

p95 tính trên thời gian request HTTP hoàn tất nhận body với status và nội dung đúng. RPS tính mọi request đo trong thời gian workload, gồm khoảng nghỉ của người đọc. Mỗi request timeout sau 5 giây. Mỗi nấc yêu cầu 100% hành trình hoàn tất, 0 lỗi ngoài dự kiến, 0 timeout, 0 phản hồi 5xx và 0 lượt bị chặn trong phép đo capacity. Một 429 có messageKey của limiter tương ứng được ghi `policy429`, mọi 429 khác là `unclassified429`; dừng cấp việc mới, chờ request đang chạy. Giữ hạn mức thật. Một nguồn phát chung IP có thể gặp quota trả lời 3/phút theo slug/IP hoặc đăng nhập 20/15 phút theo IP và 10/15 phút theo email. Hết quota là kết quả của hành trình đó, chưa chứng minh cạn CPU, worker hoặc kết nối.

| Hành trình | Request/lượt hoàn tất | p95 tối đa | Nấc VU dự kiến | Kết quả staging |
|---|---:|---:|---|---|
| Trang và bundle | 2: GET /, GET một file JS/CSS | 1.000 ms | 1, 2, 5, 10 | Chưa đo |
| Mở và đọc thiệp | 3 GET gồm trang thiệp, reader-v1 lần đầu (200) sau 2 s, rồi reader-v1 kèm ETag (304) sau 5 s. Xem riêng độ trễ trong `reader.open` và `reader.revalidate`. | 1.000 ms | 1, 2, 5, 10 | Chưa đo |
| Gửi phản hồi | 2: GET nội dung, nghỉ 3 s, POST một reply QA | 1.500 ms | 1, 2, 5, 10 | Chưa đo |
| Đăng nhập | 1: POST login, kiểm user và cookie | 1.500 ms | 1, 2, 5, 10 | Chưa đo |

Các hành trình là workload HTTP mô hình hóa. JS, ảnh, audio phát sinh khi trình duyệt render đầy đủ cần một lượt đo trình duyệt riêng. Không quy RPS hoặc peak in-flight thành số người online.

Sau mỗi nấc, runner nghỉ 30 giây rồi kiểm tra lại tuyến và thiệp. Đối chiếu thêm **hai cửa sổ telemetry liên tiếp** với baseline trước khi chạy nấc tiếp: `http.inFlight`, `mysql.activeOperations`, số worker PHP bận, số kết nối đang chạy/chờ, CPU và RAM có ổn định không. Kết nối pool ở trạng thái idle có thể tồn tại sau lượt đo. Lấy `http.peakInFlight` phía backend riêng với `clientPeakInFlight` của máy phát. Chỉ công nhận VU đã qua cả tiêu chí HTTP và phục hồi. Với mẫu nhỏ, lặp lại cùng mức và cùng trạng thái quota để kiểm tra độ ổn định trước khi dùng làm cam kết.

| Một dòng cho từng nấc và hành trình | Giá trị cần ghi |
|---|---|
| Nhận diện | Thời gian UTC bắt đầu/kết thúc, commit, deployment, số replica, hành trình, VU |
| HTTP | Lượt thử/hoàn tất, request thực tế/lượt, RPS, p95, policy 429, 429 chưa rõ, 5xx, timeout |
| Hostinger | Worker PHP bận/tối đa trước, đỉnh, sau; nguồn và độ phân giải của số đo |
| Railway | HTTP in-flight nền/đỉnh/sau, CPU và RAM app và DB, khoảng lấy mẫu |
| MySQL | Active/peak operations, latency/error query và transaction, threads connected/running, hàng đợi nếu đo được |
| Kết luận | Đạt, dừng vì quota, lỗi tài nguyên, hoặc chưa đủ bằng chứng; ghi rõ mọi số đo thiếu |

## Kiểm chứng local

### Reload hoặc mở lại thiệp

Trình đọc dùng `GET /api/gifts/gifts/:slug/status?view=reader-v1`, với cùng tham số invite và r của người xem. Lần đầu trả 200. Trình duyệt được giữ bản riêng và phải hỏi lại server trước khi dùng. Khi quyền vẫn hợp lệ và nội dung trả cho người đó còn nguyên, server trả 304 không kèm body. Nếu nội dung thay đổi hoặc trình duyệt đã xóa cache, cùng request trả 200 với bản mới. Thời gian giữ bản sao do trình duyệt quyết định. API lấy thiệp cũ và lượt kiểm tra trạng thái định kỳ 15 giây vẫn dùng hợp đồng cũ.

Lần trả nội dung thành công tạo ETag và lưu metadata cho đúng thiệp, invite, người nhận, cookie mở khóa và ngôn ngữ. Mỗi tiến trình giữ tối đa 4.096 mục, chỉ gồm dấu băm, mã định danh cần tra cứu, thời hạn và số đếm. MySQL tính lại dấu phiên bản từ payload và các cột có hiệu lực của hàng thiệp; nếu người xem được thấy số phản hồi riêng, câu SELECT đó cũng đếm bằng chỉ mục người nhận. Backend kiểm tra riêng trạng thái kiểm duyệt hiện tại. Khi tất cả khớp và quyền còn hiệu lực, Node trả 304 trước bước cá nhân hóa, dựng document và serialize JSON. MySQL vẫn phải đọc và băm payload. Không cần migration. Thiệp cũ có lịch đã sửa nhưng chưa ghi mã đồng hồ cần đọc thêm bằng chứng của bản thiết kế.

Khi đổi thông tin xác thực, quyền, dữ liệu hoặc qua hạn RSVP/grant/thiệp, backend đi qua luồng xác minh đầy đủ. Restart, đổi replica hoặc loại mục cũ khỏi cache cũng có thể khiến server dựng lại một lần. Trình duyệt luôn phải revalidate qua mạng. Gói Hostinger phải cập nhật cả PHP relay và .htaccess. Dùng `node tests/integration/reader-revalidation.mjs --built` trên bundle đã build để kiểm reload, tab mới, mất mạng, đổi người nhận, mất quyền và thu hồi.

### Đo riêng phản hồi 304, ngày 09/12/2026

Chạy `node tests/integration/recipient-open-pool.mjs --revalidate` với cùng fixture và thứ tự pool như phép đo mở thiệp bên dưới. Mỗi ô là 180 GET sau khi đã lấy ETag riêng cho từng URL. Tất cả trả 304 với body 0 byte trước và sau sửa. Bộ đếm tại MySqlClient đo số lần gửi câu SQL; subquery đếm phản hồi nằm trong SELECT nên dùng chung một lần gửi. P95 là thời gian client HTTP nhận hết phản hồi qua loopback.

| Pool | GET đồng thời | HTTP p95 trước → sau (ms) | Câu SQL trước → sau | Số lần dựng view sau sửa |
|---:|---:|---:|---:|---:|
| 5 | 1 | 4,81 → 2,88 | 450 → 360 | 0 |
| 5 | 5 | 8,26 → 4,88 | 450 → 360 | 0 |
| 5 | 15 | 23,78 → 11,29 | 450 → 360 | 0 |
| 10 | 1 | 4,16 → 3,02 | 450 → 360 | 0 |
| 10 | 5 | 7,39 → 3,79 | 450 → 360 | 0 |
| 10 | 15 | 23,77 → 13,20 | 450 → 360 | 0 |

Tổng 1.080 GET dùng 2.700 → 2.160 câu SQL (giảm 20%). Với nhóm được đọc phản hồi riêng, 3 → 2 câu mỗi request; với nhóm chỉ người gửi được đọc, vẫn 2 câu. Đây là số đo cache nóng trong QA, chưa đo tỷ lệ cache hit hoặc thời gian trên Railway/Hostinger.

### So sánh pool khi mở thiệp nhiều người nhận, ngày 09/12/2026

Chạy `node tests/integration/recipient-open-pool.mjs` trên MySQL 8.4 dùng một lần, qua HTTP loopback tới Modular Monolith. DB đã chạy migration của repo. Mỗi thiệp thử có 200 người nhận và 600 phản hồi. Một nửa request có quyền xem số phản hồi, nửa còn lại chỉ người gửi được đọc. Mỗi cấu hình có 180 lượt đo sau khởi động nóng. Thứ tự pool là 5, 10, 10, 5. Máy phát gửi ngay lượt tiếp theo khi lượt trước hoàn tất. Phép đo bao gồm kiểm tra quyền thực, cá nhân hóa và trả JSON. Không bao gồm relay, ảnh, JS hay thời gian người dùng đọc thiệp.

Thời gian chờ được tính từ lúc driver MySQL xin kết nối tới khi callback nhận được kết nối, trước khi gửi SQL. Thời gian HTTP tính từ lúc gửi GET đến khi đọc xong JSON. Bảng dùng p95, đơn vị ms. Kết quả sau sửa là lượt xác nhận riêng, không chạy song song unit test.

| Request đồng thời | Pool | Chờ pool trước → sau | HTTP trước → sau | GET/giây sau sửa |
|---:|---:|---:|---:|---:|
| 1 | 5 | 0,02 → 0,02 | 14,29 → 7,57 | 213,1 |
| 1 | 10 | 0,02 → 0,02 | 15,91 → 8,35 | 193,4 |
| 5 | 5 | 0,02 → 0,02 | 46,64 → 18,76 | 355,4 |
| 5 | 10 | 0,02 → 0,02 | 37,67 → 34,12 | 255,3 |
| 15 | 5 | 28,62 → 11,45 | 120,20 → 67,72 | 319,9 |
| 15 | 10 | 9,53 → 1,92 | 122,65 → 50,06 | 381,2 |

Tất cả lượt đo được kiểm đúng mã 200, tên người nhận, nội dung đã cá nhân hóa và quyền thấy số phản hồi. 180 lượt cần 540 lần lấy kết nối trước sửa và 450 lần sau sửa. Số liệu có dao động: ở 15 GET đồng thời, lượt sau sửa đầu tiên ghi nhận p95 HTTP 67,71 ms (pool 5) và 59,26 ms (pool 10). Kết luận vận hành hiện tại là giữ pool 5, chỉ thử tăng trên staging nếu lưu lượng thực gây chờ kéo dài. Phép đo này không xác định sức chứa production.

- `npm run test:relay:local` cần PHP CLI hoặc đặt `RELAY_QA_PHP_DOCKER=1` để dùng image `php:8.3-cli-alpine`. Bài kiểm tra chạy `npm start` từ bản sao temp, tạo dữ liệu JSON riêng và kiểm proof PHP trong Node. Lượt xác minh cuối gồm 100 GET qua 5 route ở concurrency 2, tất cả trả 200. p95 theo thứ tự health, Studio VI, Studio EN, trang chủ và favicon lần lượt là 7,34 / 42,30 / 24,72 / 3,89 / 2,13 ms. Cùng IP gặp 429, IP thứ hai tới được kiểm tra thông tin đăng nhập; email và hạn mức chung có unit test riêng.
- Chạy `docker run --rm --network none -v "${PWD}/tests/fixtures:/fixture:ro" -v "${PWD}/deploy/hostinger:/relay:ro" php:8.3-cli-alpine sh /fixture/relay-http.sh` để kiểm PHP relay qua TLS thật tới upstream giả lập nội bộ. 18 ca allowlist và luồng cookie, OAuth redirect, Origin, Retry-After, vhost sai đã đạt. Cookie OAuth từ nhà cung cấp thật chưa được chạy trên staging.
- `node tests/integration/relay-pool.mjs` tạo riêng container MySQL 8.4, chỉ publish cổng loopback rồi dọn container/volume. Đã xác nhận cùng connection ID được tái sử dụng sau commit và rollback. HTTP 200, 500 và client abort được đếm đúng. Khi client abort giữa transaction, HTTP đã về 0 trong khi DB vẫn là 1; sau khi công việc thực sự xong, cả hai về 0. Bộ đếm HTTP/DB và cơ chế trả kết nối hiện hữu được giữ nguyên.
