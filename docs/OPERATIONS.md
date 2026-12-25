# Vận hành và CI/CD

## Chạy và cấu hình

Chạy `npm ci`, `npm run build` rồi `npm start`. Ứng dụng mặc định nghe ở localhost:4100. Khi chạy sau reverse proxy, đặt `HOST`, `PORT`, `PUBLIC_BASE_URL` và HTTPS theo địa chỉ thực tế. Hai khóa `JWT_SECRET` và `INTERNAL_SERVICE_KEY` phải khác nhau và dài ít nhất 32 ký tự. Duy trì khóa phiên khi khởi động lại. Kiểm tra `/api/designs/health`, quà legacy và quà canvas qua địa chỉ chia sẻ đã cấu hình.

`localhost`, `127.0.0.1` và `[::1]` được chấp nhận thay thế nhau trên cùng giao thức/cổng nếu URL cấu hình là loopback, kể cả production. Dùng `ALLOWED_ORIGINS` để thêm các URL truy cập cụ thể, phân cách bằng dấu phẩy (ví dụ Forwarded Address HTTPS của VS Code); không dùng wildcard. Các origin công khai phải khớp `PUBLIC_BASE_URL` hoặc danh sách đã khai báo chính xác; không tự quy đổi tên miền công khai thành loopback. Không suy ra nguồn tin cậy từ header proxy do client gửi.

`.env.example` ghi các cờ runtime. Có thể cấp một tài khoản QA khi startup bằng nhóm `TEST_ACCOUNT_*`, với vai trò `sender` hoặc `admin` (giá trị cũ `creator` được hiểu là `sender`). Dùng email riêng cho tài khoản opt-in. Tắt cờ ngừng khởi tạo thêm tài khoản. [Web demo nhiều vai trò](DEMO_WEB.md)

## Chứng chỉ HTTPS và máy chủ riêng

Ứng dụng có thể đọc `HTTPS_CERT_FILE` và `HTTPS_KEY_FILE` để phục vụ HTTPS trực tiếp. Khi dùng Caddy/reverse proxy cấp chứng chỉ, để trống hai biến này và giữ `PUBLIC_BASE_URL` là HTTPS. [Cấu hình PEM, chứng chỉ localhost và mẫu VPS/Caddy tự gia hạn](HTTPS_CERTIFICATES.md). Cloudflare Quick Tunnel đã được ngắt theo yêu cầu.

## Lưu trữ, migration và khôi phục

JSON là mặc định và dùng một backend process. Khi dùng MySQL 8.4, canvas cần Identity/Catalog/Designs/Gifts cùng profile. Mẫu trả phí cần Checkout cùng profile. Support có adapter riêng. Cờ storage quyết định kho sử dụng, dữ liệu chỉ chuyển qua quy trình import.

- Lập kế hoạch import bằng `npm run db:import:identity-catalog` và `npm run db:import:gifts-checkout`. Dùng `-- --apply` sau khi kiểm nguồn, đích và backup. Importer legacy từ chối aggregate canvas có nội dung. Giữ ID, FK và ảnh legacy.
- Có thể tạm dừng ghi qua `CANVAS_EDIT_ENABLED=false` và `CANVAS_PUBLISH_ENABLED=false`. Giữ `CANVAS_READ_ENABLED=true` cho quà đã gửi. Trước rollback binary, kiểm khả năng đọc snapshot hiện có.

Với JSON, dừng writer, chọn thư mục đích mới và sao lưu `services/designs/data/`:

```text
node scripts/dev/canvas-backup.mjs export --source <designs-data-dir> --target <new-backup-dir> --offline
node scripts/dev/canvas-backup.mjs verify --source <backup-dir>
node scripts/dev/canvas-backup.mjs restore --source <backup-dir> --target <new-data-dir>
```

Sao lưu phối hợp Identity, Designs, Gifts, Support và các ảnh tương ứng. `database/scripts/canvas-backup.mjs` diễn tập trên MySQL QA và xác minh schema, container, checksum và file ảnh.

### Nâng schema MySQL từ terminal

Chạy từ thư mục gốc repo. Nếu các module của môi trường đang dùng JSON thì bỏ qua migration MySQL. Với môi trường dùng MySQL, repo áp dụng các file SQL trong [database/migrations](../database/migrations/) theo thứ tự số. Migration `006_canvas` bổ sung canvas, snapshot và pin. Migration `007_support_reports` bổ sung đối tượng báo cáo, người xử lý và kết quả Support. Migration `008_gift_reply_read_state` thêm trạng thái đọc cho lời đáp mới. Lời đáp cũ tiếp tục hiện trong toàn bộ hộp thư.

**1. Xác nhận DB đích và quyền.** Lệnh dùng `MYSQL_HOST`, `MYSQL_PORT` và `MYSQL_DATABASE` trong `.env` hoặc biến môi trường. Khi dùng tài khoản riêng để chạy migration, đặt cả `MYSQL_MIGRATION_USER` và `MYSQL_MIGRATION_PASSWORD`. Nếu để trống cả hai, lệnh dùng `MYSQL_USER` và `MYSQL_PASSWORD`. Tài khoản phải có quyền đọc lịch sử, thực thi các file SQL và tạo schema nếu schema chưa tồn tại. Khi dùng Docker Compose, chạy `docker compose --env-file .env -f database/compose.yml ps` để xem cổng host của `db`.

**2. Chạy lệnh cài mới hoặc nâng cấp.** Với DB đang dùng, sao lưu DB và ảnh cùng mốc rồi thử khôi phục trên đích riêng trước khi chạy.

```powershell
npm run db:migrate
```

Lệnh tạo schema còn thiếu với `utf8mb4`, sau đó áp dụng các file chưa có trong `schema_migrations` theo thứ tự. Nếu DB đã ở phiên bản mới nhất, lệnh báo phiên bản hiện tại. Lệnh dừng nếu phát hiện schema có bảng mà thiếu lịch sử hoặc lịch sử bị hổng. MySQL DDL có implicit commit. Nếu migration dừng giữa chừng và còn bản ghi trong `schema_migration_pending`, đối chiếu trạng thái schema với file SQL và bản sao lưu trước khi tiếp tục. Có thể khôi phục bản sao lưu trước migration rồi chạy lại.

**3. Xác minh với tài khoản ứng dụng.**

```powershell
npm run db:ping
npm run db:verify
```

`npm run db:verify` kiểm tra bắt buộc đến `005`. Dùng `SELECT version, applied_at FROM schema_migrations ORDER BY version` để đối chiếu mọi phiên bản. Sau `008`, kiểm tra `gift_replies.read_status` và index `gift_replies_unread_idx`. Khi Catalog khởi động, ứng dụng bổ sung hai mẫu hệ thống mới còn thiếu theo ID và bảo toàn bản ghi đã có. Dữ liệu từ kho JSON chuyển sang MySQL qua các lệnh import ở trên.

**Migration `042_drop_legacy_marketplace`.** Xoá 22 bảng của chợ mẫu và thanh toán mẫu cũ, gồm cả `templates`, `canvas_library_*` và `json_storage_imports` còn dữ liệu nhưng không còn được đọc. Khoá ngoại `designs_template_fk`/`gifts_template_fk` được gỡ; cột `template_id` vẫn giữ. Migration đã chạy trên production ngày 12/12/2026 (báo cáo chỉ đọc dùng trước đó đã gỡ khỏi repo). Migration tự dừng trước khi xoá nếu bảng đơn hàng/thanh toán cũ còn dòng (`legacy_order_tables_must_be_empty`) hoặc có khoá ngoại lạ trỏ vào (`legacy_tables_must_be_unreferenced`). Khi đó xoá dòng `042_drop_legacy_marketplace` trong `schema_migration_pending` sau khi đã xử lý nguyên nhân.

### Phục hồi một thiệp đã gửi

1. Ghi lại profile của tiến trình tạo quà, schema thực sự, SHA ứng dụng, danh sách migration, thư mục dữ liệu và đường dẫn kho media. Một tiến trình có thể dùng schema khác để đọc thư viện Canvas. Ghi lại cả nguồn thư viện trong trường hợp đó.
2. Chọn thời điểm nhất quán cho dữ liệu và media. Với quyền xuất riêng, người vận hành lưu dump MySQL nhất quán cùng file nhị phân, hoặc tạm ngưng các tác vụ ghi trong thời gian lấy bản sao. Manifest ghi thời điểm UTC, phiên bản, SHA-256 của dump, kích thước và SHA-256 mỗi file. Giữ thông tin xác thực ở kho riêng của người vận hành.
3. Bao gồm snapshot quà, quyền link, lượt nhận, RSVP/reply, phiên bản mẫu, nháp và các bảng tham chiếu `gift_asset_refs`, `design_asset_refs`, `design_assets`. Ghép mỗi storage key với file thật dưới `services/designs/data/assets`; ảnh legacy dùng `services/gifts/data/images`. Nếu có `MOMEVIA_DATA_DIR`, lấy đường dẫn theo `dataPath`. Ghi cả ảnh, WAV, WebM đã upload, nhạc/hiệu ứng đóng gói, font, catalog âm nhạc và phiên bản bundle dùng lúc phát hành.
4. So khớp số lượng, khóa tham chiếu, kích thước và hash trước/sau sao chép. Script `database/scripts/canvas-backup.mjs` dành cho fixture MySQL cô lập và chỉ nhận PNG/JPG/WebP/WAV trong danh sách design assets. Khi có WebM, phải dùng phương án sao lưu bao phủ và xác minh file đó trước khi đánh dấu đủ. Đối chiếu lại metadata khi kết thúc để phát hiện thay đổi trong lúc lấy bản sao.
5. Diễn tập trên đích độc lập chỉ khi đích đó được phép. Kiểm hash trước import, khôi phục đúng bản mã, schema, media và khóa vận hành được ủy quyền. Đọc quà qua URL/QR thử, kiểm quyền media, RSVP, reply, lịch, ảnh và trạng thái thu hồi. Một dump có checksum đúng mới chứng minh được tính toàn vẹn của file dump. Ghi riêng kết quả mở lại thiệp và thời gian khôi phục đo được.

## CI và phát hành

### Dựng bìa theo phiên bản thư viện

Lệnh `npm run build` dựng các bìa đóng gói từ seed. Khi cần phát hành bìa theo các chỉnh sửa của Admin, truyền bản xuất thư viện cùng phiên bản bằng `npm run build -- --cover-library "<đường dẫn bản xuất>.json"`. Có thể dựng riêng vào thư mục kiểm tra bằng `node scripts/build/template-previews.mjs --library "<đường dẫn bản xuất>.json" --output "<thư mục bìa>"`. Trình dựng chỉ đọc snapshot và ghi ảnh cùng `cover-release.json` vào thư mục đích. Manifest lưu revision từng mẫu và SHA-256 của từng bìa VI/EN. Ba bố cục chuẩn bị sẵn vẫn giữ trạng thái phát hành của Catalog.

### Kiểm tra và đóng gói

[Workflow Momevia](../.github/workflows/ci.yml) chạy cho PR vào `main`, push vào `main`, push tag và chạy thủ công. Ma trận Windows/Linux và Node 22/24 kiểm build, lint, audit, unit và HTTP. Linux/Node 24 chạy Chromium, topology legacy và bộ khởi tạo web demo. Job MySQL 8.4 dùng schema cô lập. Browser gate chạy kèm nhóm HTTP cùng phạm vi.

- Job package chờ CI và MySQL, dựng gói, cài lại dependency rồi chạy lại smoke HTTP, thư viện và canvas trong gói. Artifact gồm tar.gz, checksum SHA-256 và manifest theo file.
- Push tag `vMAJOR.MINOR.PATCH` chạy CD. Pipeline kiểm tag khớp `package.json` và commit thuộc lịch sử `main`. Job phát hành tải artifact đã qua gate, kiểm lại checksum rồi đăng gói và checksum lên GitHub Release. Quyền ghi chỉ dùng ở job phát hành.
- Gói cài đặt được bàn giao qua GitHub Release. Hosting và migration của môi trường đích có quy trình riêng.

Ở máy phát triển, có thể dùng Edge đã cài bằng `$env:BROWSER_CHANNEL='msedge'` hoặc cài Chromium bằng `npx playwright install chromium`. Chạy `npm run test:browser` để kiểm UI và HTTP trên fixture loopback riêng. Bỏ biến `MOMEVIA_DATA_DIR` kế thừa khi chạy gate topology hoặc browser để harness giữ dữ liệu trong fixture của nó. `npm run test:canvas:mysql` yêu cầu `CANVAS_QA_MYSQL_ISOLATED=true`, cổng loopback, thông tin xác thực QA và schema rỗng có sẵn bắt đầu bằng `momevia_canvas_qa_`.

`npm test` tìm đệ quy các tệp `*.test.mjs` trong `tests/unit`. `npm run test:database` chọn các tệp có tiền tố `mysql-`. `npm run test:auth -- --check` xác nhận đủ các suite Auth bắt buộc, còn `npm run test:auth` chạy các suite đã chọn. Các lệnh dùng chế độ cách ly theo tệp của Node.

Dùng `npm run package` và `npm run verify:package` để kiểm bản dựng tại `dist/release`. Manifest ghi phiên bản, commit, trạng thái working tree và SHA-256. Package bỏ dữ liệu runtime, `.env` thật, mật khẩu demo, log và toàn bộ `local/`. Khi nhận release, kiểm checksum archive, giải nén vào thư mục mới và chạy `npm ci` tại đích.

## Thanh toán và beta

payOS chỉ còn dùng cho Gói thiệp. Merchant cần profile MySQL, xác thực webhook, HTTPS, thử sandbox và đối soát. `PAYMENT_ENABLED` và `PAYMENT_LIVE_ENABLED` mặc định tắt. Server xác nhận trạng thái trước khi mở khóa gói. [Gói thiệp](CARD_PLAN.md)

## Báo cáo vào nhóm Telegram

Backend gửi số liệu tổng vào một nhóm Telegram. Báo cáo ngày cho hôm qua được gửi lúc 08:00 (giờ Việt Nam). Sáng thứ Hai có thêm báo cáo tuần cho thứ Hai đến Chủ nhật tuần trước. Báo cáo gồm doanh thu, gói bán được (gói mới và mua thêm người), người gửi thiệp và số thiệp, người làm thiệp, tài khoản mới, lượt truy cập và người truy cập. Mỗi chỉ số kèm so sánh với kỳ trước. Số liệu lấy từ cùng nguồn với trang **Quản trị → Tổng quan** và **Hành trình** (bỏ đơn thử và gói Admin cấp). Tin nhắn không chứa tên, email hay mã thiệp.

**Cài đặt**

1. Trong Telegram, nhắn `/newbot` cho @BotFather, đặt tên bot và lưu token.
2. Thêm bot vào nhóm nhận báo cáo. Để lấy mã nhóm, gửi một tin bất kỳ trong nhóm rồi mở `https://api.telegram.org/bot<token>/getUpdates` trên máy của mình. Mã nhóm là `chat.id`, thường bắt đầu bằng `-100`. Không dán token vào nhóm chat, ticket hay Git.
3. Chạy migration `054_ops_report_deliveries` trên MySQL production (`npm run db:migrate`). Bảng này đánh dấu kỳ đã gửi để Backend khởi động lại hoặc hai bản chạy song song lúc deploy không gửi trùng.
4. Đặt biến Railway `TELEGRAM_BOT_TOKEN` và `TELEGRAM_CHAT_ID`. Backend khởi động lại sau khi đổi biến.
5. Vào **Quản trị → Vận hành → Báo cáo Telegram**, xem trước nội dung rồi bấm **Gửi thử vào nhóm**.

**Nhận xét AI (tùy chọn).** Đặt `OPS_REPORT_AI_ENABLED=true` và `ANTHROPIC_API_KEY` (khóa tạo trong Claude Console, nên dùng một workspace riêng có giới hạn chi tiêu). Khi gửi vào nhóm, Backend gửi bảng số đã tính sẵn (chỉ số tổng, không tên hay email) cho Claude Haiku 5.5 (`claude-haiku-5-5`) và thêm 2–3 câu "Nhận xét (AI)" vào cuối báo cáo. AI không tính số: mọi con số trong nhận xét phải trùng một giá trị trong bảng, kể cả các chỉ số suy ra được tính sẵn (tỷ lệ người làm thiệp đã gửi thiệp, doanh thu trung bình mỗi đơn, tỷ lệ người truy cập tạo tài khoản). Nhận xét có số lạ, quá dài, có thẻ HTML, bị từ chối hoặc gọi lỗi (hết 12 giây, thử lại 1 lần) thì bị bỏ, báo cáo vẫn gửi như cũ và trang Vận hành ghi lý do. Bản xem trước trong Admin không gọi AI. Mỗi báo cáo tốn dưới một phần nghìn đô la (khoảng 1.000 token vào và vài trăm token ra) (giá Haiku 5.5: 0,10/0,50 USD mỗi triệu token vào/ra).

Backend tự gửi từ 08:00 đến trước 12:00. Nếu khởi động lại trong khung giờ đó, Backend gửi bù đúng một lần. Gửi lỗi thì thử lại sau 5 phút, tối đa 3 lần mỗi tiến trình. Lỗi gần nhất hiện trong trang Vận hành. Cấu hình sai hoặc thiếu bảng 054 không làm Backend dừng: báo cáo chỉ không tự gửi. Máy chạy JSON (local) không tự gửi, chỉ gửi thử được. Lượt truy cập chỉ có khi thống kê hành trình bật trên MySQL. Thiếu số liệu thì tin nhắn ghi "–".

## Báo cáo vi phạm CSP

Hostinger gửi Content Security Policy ở chế độ chỉ báo cáo (`Content-Security-Policy-Report-Only` trong `deploy/hostinger/.htaccess`). Trình duyệt gửi vi phạm về `POST /api/designs/csp-report`, và Backend ghi mỗi vi phạm thành một dòng log `csp-violation` trên Railway. Dòng log gồm directive, nguồn bị chặn, trang và tệp gây ra (đã che mã thiệp, mã trang xác nhận và id), `sample` (40 ký tự đầu của style hoặc script bị chặn, đã che URL và mã) và `browser`: nhóm trình duyệt như `facebook`, `zalo`, `safari-ios` hay `chrome`. User-Agent đầy đủ không được ghi; relay chỉ chuyển User-Agent cho riêng đường dẫn này.

Bộ lọc `--filter` của Railway không bắt được các dòng này. Hãy tải log của từng bản deploy (`railway deployment list --service momevia`, rồi `railway logs --service momevia <deploymentId> --lines 5000`; tối đa 5000 dòng mỗi lần) và lọc `csp-violation` ở máy. Báo cáo từ trình duyệt trong app thường là nhiễu, chặn cũng không sao: Facebook chèn `connect.facebook.net/.../pcm.js`, ngoài ra còn `wasm-eval`, `frame-src invalid` và font Google. Chỉ đổi sang `Content-Security-Policy` (chặn thật) khi không còn vi phạm nào từ tệp `/assets/app/...` của Momevia.

## Khôi phục tài khoản

Email tài khoản dùng [Gmail SMTP](SUPPORT_INBOX.md#gmail-smtp) hoặc dịch vụ HTTPS riêng qua `RECOVERY_MAIL_URL` và `RECOVERY_MAIL_TOKEN`. Relay HTTPS nhận POST JSON gồm `to`, `subject` và `text`, dùng Bearer token và trả 2xx khi nhận gửi. Tài khoản email đang đăng nhập có thể xác minh địa chỉ trong Studio. Mã có hạn 15 phút và dùng một lần. Sau khi đặt mật khẩu mới, ứng dụng vô hiệu hóa các phiên trước của tài khoản đó.

Tài khoản Google khôi phục qua đúng danh tính đã liên kết. Dùng hộp thư thử riêng để nghiệm thu trước khi bật `AUTH_REQUIRE_EMAIL_VERIFICATION` cho đăng ký mới. [Cấu hình, cách thử và xử lý gián đoạn](AUTH_RECOVERY_SECURITY.md)
