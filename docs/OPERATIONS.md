# Vận hành và phát hành Momevia

[Khởi động](#chạy-ứng-dụng) · [Demo](#chạy-demo-nhiều-vai-trò) · [Dữ liệu](#lưu-trữ-và-sao-lưu) · [MySQL](#nâng-schema-mysql-từ-terminal) · [HTTPS](#https-và-chuyển-tiếp-api) · [payOS](#gói-thiệp-và-payos) · [Telegram](#báo-cáo-telegram) · [Phát hành](#ci-và-phát-hành)

## Chạy ứng dụng

### Cài lần đầu

1. Mở terminal tại thư mục gốc dự án. Chạy `node --version`. Dùng Node.js 22 từ bản 22.13 hoặc Node.js 24 trở lên.
2. Nếu chưa có `.env`, sao chép [tệp mẫu](../.env.example) thành `.env`.
3. Đặt `JWT_SECRET` và `INTERNAL_SERVICE_KEY` thành hai giá trị ngẫu nhiên khác nhau, mỗi giá trị ít nhất 32 ký tự. Giữ nguyên hai khóa khi khởi động lại.
4. Chạy lần lượt các lệnh dưới đây. Khi máy chủ khởi động, mở [localhost:4100](http://localhost:4100).

```powershell
npm ci
npm run build
npm run dev
```

### Chạy lại trên máy đã cài

| Bạn cần | Lệnh |
| --- | --- |
| Phát triển, tự khởi động lại khi mã thay đổi | `npm run dev` |
| Khởi động thông thường | `npm start` |
| Dựng lại giao diện sau khi sửa mã nguồn | `npm run build` |
| Dừng tiến trình đang chạy trong terminal | `Ctrl+C` |

### Chạy demo nhiều vai trò

Chọn một chế độ. Cả hai dùng cổng **4110** theo mặc định. Dừng demo trước khi đổi từ HTTP sang HTTPS hoặc ngược lại.

| Chế độ | Lệnh | Địa chỉ |
| --- | --- | --- |
| HTTP | `npm run demo:web` | [Mở demo HTTP](http://127.0.0.1:4110) |
| HTTPS với chứng chỉ cục bộ | `npm run demo:https` | [Mở demo HTTPS](https://127.0.0.1:4110) |

**Tìm tài khoản và liên kết demo**

1. Xem đường dẫn thư mục in trong terminal. Mặc định là `local/web-demo-<cổng>/`. Cổng 4110 có thể dùng lại `local/web-demo-20261118/`.
2. Mở `tai-khoan-demo.json` để lấy thông tin đăng nhập và `trang-thai-demo.json` để tìm liên kết.
3. Kiểm tra `storage.json` nếu cần xác định cấu hình MySQL. Khi không có tệp này, demo dùng JSON.

Để chọn cổng hoặc thư mục khác, truyền `--port` hoặc `--profile` sau dấu `--` của npm. Ví dụ, `npm run demo:web -- --port 4112` mở demo trên cổng 4112.

## Lưu trữ và sao lưu

### Xác định kho dữ liệu đang dùng

| Trường hợp | Nơi kiểm tra |
| --- | --- |
| JSON mặc định, một tiến trình | Dữ liệu từng module nằm trong `services/<module>/data/`. |
| Đã đặt `MOMEVIA_DATA_DIR` | [Hàm dataPath](../src/shared/paths.mjs) lấy đường dẫn `<MOMEVIA_DATA_DIR>/<module>/`. |
| Dùng MySQL | Đối chiếu máy chủ, cổng, tên cơ sở dữ liệu và thư mục lưu ảnh, âm thanh, video. |

Tài khoản, bản nháp và thiệp đã gửi cần cùng loại lưu trữ. Đối chiếu `IDENTITY_STORAGE`, `DESIGNS_STORAGE` và `GIFTS_STORAGE`. Hộp thư hỗ trợ dùng `SUPPORT_STORAGE` riêng.

Khi cần tạm ngưng sửa và xuất bản, đặt `CANVAS_EDIT_ENABLED=false` và `CANVAS_PUBLISH_ENABLED=false`. Giữ `CANVAS_READ_ENABLED=true` để người nhận tiếp tục mở thiệp đã gửi.

### Nâng schema MySQL từ terminal

1. **Xác nhận đích.** Kiểm tra `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE` và tài khoản ứng dụng. Nếu dùng tài khoản riêng cho migration, đặt cả `MYSQL_MIGRATION_USER` và `MYSQL_MIGRATION_PASSWORD`.
2. **Nếu đã có dữ liệu**, sao lưu cơ sở dữ liệu và media cùng thời điểm. Thử phục hồi ở đích riêng.
3. **Áp dụng thay đổi.** Chạy `npm run db:migrate`. Trình chạy áp dụng các [migration](../database/migrations/) còn thiếu theo thứ tự.
4. **Xác nhận kết quả.** Chạy `npm run db:ping` rồi `npm run db:verify` bằng tài khoản ứng dụng. Để kiểm phiên bản mới nhất và các chỉ mục, dùng `npm run db:audit -- --live --require-latest --indexes`.

**Nếu migration bị gián đoạn**, kiểm tra `schema_migration_pending`. MySQL có thể đã ghi một phần thay đổi. Đối chiếu trạng thái thực tế với tệp SQL và bản sao lưu trước khi chạy tiếp.

**Nếu chuyển từ JSON sang MySQL**, nhập và đối chiếu dữ liệu cùng media sau khi dựng schema. Chỉ chuyển các cờ lưu trữ khi đã hoàn tất đối chiếu.

### Sao lưu và phục hồi

- **Toàn hệ thống** — Lưu phiên bản ứng dụng, cấu hình kho, lịch sử migration, dữ liệu tài khoản, bản nháp, thiệp đã gửi và đơn hàng.
- **Với từng thiệp** — Giữ đủ nội dung, quyền truy cập, lượt nhận, lời đáp, xác nhận tham dự và các tệp media được tham chiếu.
- **Sau khi sao chép** — Đối chiếu số lượng, kích thước và mã kiểm tra tệp. Mở thiệp trên bản phục hồi để kiểm tra media, quyền người nhận và trạng thái thu hồi.

### Xuất và phục hồi kho Canvas JSON

Dừng các tiến trình ghi trước khi xuất. Thay các phần trong dấu `< >` bằng đường dẫn thực. Dùng thư mục đích mới cho cả bản sao lưu và bản phục hồi.

```text
node scripts/dev/canvas-backup.mjs export --source <designs-data-dir> --target <new-backup-dir> --offline
node scripts/dev/canvas-backup.mjs verify --source <backup-dir>
node scripts/dev/canvas-backup.mjs restore --source <backup-dir> --target <new-data-dir>
```

Lệnh `verify` kiểm tra bản đã xuất. Chỉ chạy `restore` khi cần phục hồi. Sao lưu riêng các kho ngoài Canvas và định dạng ngoài phạm vi của công cụ, kể cả WebM nếu có.

## Kết nối và tích hợp

### HTTPS và chuyển tiếp API

Đặt `PUBLIC_BASE_URL` theo địa chỉ HTTPS công khai của ứng dụng, gồm giao thức, tên miền và cổng nếu có. Phân cách các địa chỉ bổ sung trong `ALLOWED_ORIGINS` bằng dấu phẩy.

| Cách phục vụ HTTPS | Cấu hình |
| --- | --- |
| Node.js đọc chứng chỉ trực tiếp | Đặt `HTTPS_CERT_FILE` và `HTTPS_KEY_FILE` trỏ tới cặp PEM. Khởi động lại sau khi thay chứng chỉ. |
| Caddy xử lý HTTPS | Để trống hai biến chứng chỉ của Node.js. Xem [Caddyfile](../deploy/https/Caddyfile) và [dịch vụ systemd](../deploy/https/momevia.service). |
| Hostinger chuyển API tới Railway | Dựng `dist/hostinger-public/` bằng `npm run build:hostinger`. Cập nhật đồng bộ giao diện, PHP và `.htaccess`. |

**Riêng Hostinger**, đặt `momevia-relay-private.php` cạnh thư mục `public_html`. Khai báo `environment`, `public_origin` và `upstream` theo [cấu hình relay](../deploy/hostinger/relay-config.php).

Nếu dùng IP có chữ ký, xác minh nguồn IP tại máy chủ PHP trước khi đặt `ip_source`. Giá trị `ip_key` ở PHP cần khớp với `MOMEVIA_RELAY_IP_KEY` của backend trong cùng môi trường.

### Đăng nhập và email

- **Google và Zalo** — Đăng ký địa chỉ chuyển về sau đăng nhập trên tên miền công khai, lần lượt tại `/api/auth/google/callback` và `/api/auth/zalo/callback`.
- **Email** — Xem [Gmail SMTP](ADMIN_WORKSPACE.md#gmail-smtp) hoặc [relay HTTPS](ADMIN_WORKSPACE.md#kênh-gửi-qua-https). Sau khi đổi cấu hình, khởi động lại backend và kiểm tra [kênh gửi mã](ACCOUNT.md#vận-hành-gửi-mã).

### Gói thiệp và payOS

Thanh toán thật mặc định tắt. Khi cần kiểm tra vì sao hệ thống chưa tạo được liên kết thanh toán, đối chiếu từng nhóm sau.

| Nhóm | Điều kiện để tạo liên kết thanh toán thật |
| --- | --- |
| Môi trường | `PAYMENT_ENV=production` |
| Công tắc | `PAYMENT_ENABLED=true` và `PAYMENT_LIVE_ENABLED=true` |
| Kho dữ liệu | Tài khoản và bản thiết kế dùng MySQL. |
| Khóa payOS | Đã cấu hình `PAYOS_CLIENT_ID`, `PAYOS_API_KEY` và `PAYOS_CHECKSUM_KEY`. |

Địa chỉ nhận webhook là tên miền công khai kèm `/api/checkout/payments/webhooks/payos`. Máy chủ xác minh chữ ký và trạng thái đơn trước khi cấp quyền. Trang kết quả đọc lại trạng thái từ máy chủ.

Xem [xử lý sự cố, đối soát và hoàn tiền](ADMIN_WORKSPACE.md#gói-thiệp-và-thanh-toán).

### Cộng đồng và thống kê

- **Cộng đồng Creator** — [Thiết lập sáu chức năng và kênh thu, chi](ADMIN_WORKSPACE.md#phí-và-thanh-toán-creator) tại `/admin/community`. `GET /api/designs/creator/features` cho biết trạng thái tính năng. `paymentReady` và `payoutReady` cho biết có thông tin kết nối. Trước khi thu phí, Admin cần đặt mức phí tương ứng. Creator dùng chung khóa thu của website hoặc một kênh thu riêng. Kênh chi luôn có khóa riêng.
- **Dữ liệu Creator** — Cấu hình kênh riêng và tài khoản thụ hưởng được mã hóa bằng khóa dẫn xuất từ `INTERNAL_SERVICE_KEY`. Lưu khóa máy chủ an toàn cùng kế hoạch phục hồi. Đổi khóa máy chủ cần lập kế hoạch nhập lại khóa payOS và xử lý các lệnh chi đang giữ trước khi đổi. Dữ liệu giao dịch thí điểm cũ được giữ trong `archivedPilotCommerce` khi ghi dữ liệu lần đầu, tách khỏi số dư thật.
- **Hành trình sử dụng** — Dùng `MVP_JOURNEY_STORAGE=mysql` và `MVP_JOURNEY_ENABLED=true` với tài khoản, bản nháp và thiệp đã gửi cùng dùng MySQL.

### Kết nối Marketing Bot

Trước khi mở cổng, người được duyệt gửi `/start` ở đúng nhóm Telegram. Nếu dùng chủ đề riêng, kiểm tra tác động rồi xác nhận bằng `/settings target here`. Mã chính chủ có thể sao chép trong Quản trị ngay khi chưa thấy menu bot. Chọn `npm run setup` → **3** trong thư mục bot để [tái sử dụng hồ sơ đã duyệt](../momevia-marketing-bot/docs/VAN-HANH.md#them-nhom). Đường nhập tay và các bước vận hành tiếp theo vẫn áp dụng.

1. Dùng tài khoản Admin có email đã xác minh. [Cấu hình email tài khoản](ACCOUNT.md#vận-hành-gửi-mã) để nhận mã khi mở trang.
2. Trong thư mục `momevia-marketing-bot`, chạy `npm run setup admin`. Nhập tên miền Worker, ID Admin Momevia, nhóm, quản trị viên Telegram, chủ đề và quyền. Hướng dẫn chi tiết nằm trong `momevia-marketing-bot/docs/VAN-HANH.md`.
3. Từ tệp riêng `.local/marketing-admin.json`, đặt các giá trị `site` vào cấu hình website và `worker` vào Secrets của Worker. Với cùng Worker, chạy lại để thêm tài khoản hoặc sửa quyền của từng nhóm. Khi dùng máy khác để chuẩn bị quyền, giữ khóa đang hoạt động và hợp nhất danh sách cấp quyền trước khi cập nhật Secrets.
4. Website cần truy cập được `/internal/momevia-admin` trên Worker qua HTTPS. Nếu dùng Hostinger, cập nhật đồng thời `.htaccess` và `api-relay.php` cùng bản backend tương ứng.
5. Khởi động lại website rồi [mở Marketing Bot](ADMIN_WORKSPACE.md#marketing-bot). Phiên xác minh ngắn hạn được giữ trong bộ nhớ, nên khi dùng nhiều tiến trình cần định tuyến cùng một phiên về cùng tiến trình.

Việc cấu hình quyền quản trị web độc lập với quyền phát tin Telegram, quét nguồn và sử dụng AI.

### Báo cáo Telegram

1. Áp dụng migration `054_ops_report_deliveries` trên MySQL để lưu các kỳ đã gửi.
2. Đặt `TELEGRAM_BOT_TOKEN` và `TELEGRAM_CHAT_ID`, rồi khởi động lại backend.
3. Vào **Quản trị → Vận hành → Báo cáo Telegram** để xem trước nội dung.

Hệ thống gửi báo cáo hôm trước từ 08:00 đến trước 12:00 giờ Việt Nam. Thứ Hai có thêm báo cáo tuần.

Nếu muốn thêm nhận xét, cấu hình `OPS_REPORT_AI_ENABLED=true` và `ANTHROPIC_API_KEY`. Dịch vụ nhận số liệu tổng hợp. Nếu tạo nhận xét thất bại, hệ thống vẫn gửi bảng số liệu.

## CI và phát hành

### Kiểm tra và đóng gói

CI chạy `npm run test:standalone`, bao gồm `tests/integration/auth/auth-dark-style.mjs`, `tests/integration/admin-qa/support-conversations.mjs` với dữ liệu JSON và `tests/browser/workspace/support-conversations.mjs`. Kiểm thử hỗ trợ dùng dịch vụ thư giả lập, không gửi thư thật.

`tests/unit/media/local-video.test.mjs` kiểm tra profile, dữ liệu, tham chiếu và trạng thái video mặc định tắt. Video chỉ bật khi `LOCAL_VIDEO_QA_ENABLED=true`, ngoài production và với lưu trữ JSON.

[Workflow CI/CD](../.github/workflows/ci.yml) quy định các bước cho từng môi trường. Khi chạy kiểm tra kiến trúc hoặc trình duyệt trên máy, bỏ biến `MOMEVIA_DATA_DIR` kế thừa để bộ kiểm tra dùng kho tạm riêng.

| Tình huống | Lệnh chạy theo thứ tự |
| --- | --- |
| Kiểm tra mã và kiến trúc | `npm run build` → `npm run check` → `npm test` → `npm run test:architecture` |
| Có thay đổi giao diện | Chạy thêm `npm run test:browser` với Chromium. Để dùng Edge đã cài, đặt `$env:BROWSER_CHANNEL='msedge'` trong PowerShell. |
| Kiểm tra Canvas với MySQL | `npm run test:canvas:mysql` cần MySQL loopback, `CANVAS_QA_MYSQL_ISOLATED=true`, tài khoản riêng và schema trống có tên bắt đầu bằng `momevia_canvas_qa_`. |
| Đóng gói | `npm run package` → `npm run verify:package`. Lệnh sau đối chiếu danh sách tệp và mã kiểm tra ở `dist/release/`. |

Để phát hành, dùng tag `vMAJOR.MINOR.PATCH` khớp với phiên bản trong `package.json`. Commit gắn tag phải thuộc lịch sử `main`.

### Kiểm tra cấu hình production

1. Tắt `DEMO_AUTH_ENABLED` và `TEST_ACCOUNT_ENABLED` trên production.
2. Chạy `npm run check:production`. Dùng `npm run check:production -- --auth-ready` nếu cần kiểm tra thêm Google, Zalo và email khôi phục.
3. Xác minh kết nối MySQL, đường dẫn tuyệt đối của `MOMEVIA_DATA_DIR` trên ổ lưu trữ bền vững và cấu hình proxy trước khi bật `PRODUCTION_STRICT=true`.
