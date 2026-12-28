# Momevia - Interactive Digital Gift Platform

**Momevia** là nền tảng web tạo và gửi quà tặng số tương tác. Người gửi (Sender) có thể chọn mẫu, tùy biến nội dung, phát hành và chia sẻ bằng liên kết/QR; người nhận xem và hồi đáp mà không cần tài khoản. Admin quản trị người dùng, nội dung và hỗ trợ.

> **Trạng thái:** MVP/Beta. Thanh toán live chưa được xác nhận sẵn sàng vận hành; không dùng giao dịch thật trước khi hoàn thành kiểm thử với merchant và đối soát.

## Tech stack và kiến trúc

| Thành phần | Công nghệ |
| --- | --- |
| Frontend | HTML5, CSS3, JavaScript ES Modules (responsive, Canvas Editor) |
| Backend | Node.js 22.13+ hoặc 24+, JavaScript ESM, HTTP server, Modular Monolith |
| Database | JSON storage mặc định; MySQL 8.4 LTS (InnoDB, UTF8MB4) qua `mysql2` khi được cấu hình |
| Thanh toán | `@payos/node` (payOS/VietQR), MoMo API/IPN; mặc định vô hiệu hóa live |
| Media / QR | `sharp` xử lý ảnh; `qrcode-generator` cho mã QR chạy nội bộ |
| Kiểm thử | `node:test`, ESLint, Playwright, MySQL integration và GitHub Actions CI/CD |
| Công cụ local | npm, Docker Desktop + Docker Compose (nếu sử dụng MySQL) |

Ứng dụng chạy **một tiến trình backend**, chia module theo nghiệp vụ tại `src/modules/` (`identity`, `catalog`, `designs`, `gifts`, `checkout`, `payments`, `support`). Các adapter MySQL và JSON được cấu hình theo môi trường; **không chuyển storage bằng cách đổi cờ trước khi import dữ liệu**.

## Chức năng hiện tại theo vai trò

| Vai trò | Chức năng chính |
| --- | --- |
| **Sender** | Đăng nhập/đăng ký, khám phá mẫu, quản lý yêu thích, thiết kế/cá nhân hóa, lưu nháp, xuất bản và chia sẻ quà, xem phản hồi, thu hồi link/quà |
| **Admin** | Quản lý vai trò, duyệt mẫu, tiếp nhận báo cáo vi phạm và ticket hỗ trợ |
| **Recipient (khách)** | Xem quà qua link/QR và hồi đáp theo chính sách quyền của món quà |

**Còn đang hoàn thiện:** vòng đời hủy/retry thanh toán an toàn, hoàn tiền/đối soát vận hành, tự động thu phí gói. Trang Pricing không đồng nghĩa đã có subscription thực tế.

**Nhạc nền Canvas:** Thư viện 10 giai điệu nội bộ (6 bài theo sinh nhật, đám cưới, Giáng sinh, Tết dương lịch, Tết Nguyên đán, Valentine); Sender lọc theo dịp/cảm xúc, nghe thử và chỉnh âm lượng. Recipient chủ động bấm phát. Hướng dẫn tại [Music Occasion V4](docs/MUSIC_OCCASIONS_V4.md).

## Chạy localhost (mặc định JSON)

**Yêu cầu:** Node.js 22.13+ (nhánh 22) hoặc Node.js 24+, npm. Mở Terminal tại thư mục gốc dự án.

```bash
cp .env.example .env
npm ci
npm run build
npm run dev
```

Trước khi khởi động, **thay `JWT_SECRET` và `INTERNAL_SERVICE_KEY` trong `.env`** bằng hai giá trị ngẫu nhiên, khác nhau, dài ít nhất 32 ký tự. Có thể tạo từng khóa bằng:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Mở **http://localhost:4100**. Dừng server bằng `Ctrl+C`. Không commit `.env` hoặc thông tin mật. `npm start` cũng khởi động ứng dụng; cách chạy trên là dành cho phát triển local.

Nếu dùng JSON cho tài khoản và nháp, có thể đặt `CANVAS_LIBRARY_DATABASE` trong `.env` thành tên database MySQL của thư viện Canvas đã có. Bản JSON đọc bố cục, bìa, thành phần và hiệu ứng từ thư viện đó qua cấu hình `MYSQL_*`. Các thao tác quản lý thư viện thực hiện trên bản MySQL. Để trống biến này để dùng mẫu mặc định trong mã nguồn.

## Chạy localhost với MySQL 8.4 (tùy chọn)

1. Mở **Docker Desktop**. Trong `.env`, đặt `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`, `MYSQL_HOST=127.0.0.1`, `MYSQL_DATABASE=momevia_dev` và `MYSQL_PORT` (ví dụ `3307` nếu cổng 3306 đang được sử dụng).
2. Chạy các lệnh dưới đây tại thư mục gốc dự án:

```bash
docker compose --env-file .env -f database/compose.yml up -d
npm run db:migrate
npm run db:ping
npm run db:verify
npm run dev
```

3. Chỉ bật các cờ storage MySQL (`IDENTITY_STORAGE`, `CATALOG_STORAGE`, `DESIGNS_STORAGE`, `GIFTS_STORAGE`, `CHECKOUT_STORAGE`, `SUPPORT_STORAGE`) sau khi hoàn tất migration và **import/đối chiếu dữ liệu hiện có**. Các module có ràng buộc phụ thuộc; xem [Vận hành MySQL](docs/OPERATIONS.md#nâng-schema-mysql-từ-terminal).

Không chạy `docker compose down -v` đối với dữ liệu cần giữ lại. Không bật `PAYMENT_ENABLED`/`PAYMENT_LIVE_ENABLED` khi chưa có merchant sandbox/HTTPS webhook và kiểm thử an toàn.

## Kiểm thử trước khi push

```bash
npm run build
npm run check
npm test
npm run test:architecture
npm run package
npm run verify:package
```

Các bài browser/Canvas/MySQL chuyên sâu và quy trình release có tại [docs/OPERATIONS.md](docs/OPERATIONS.md). Có thể chạy demo cho nhiều vai trò bằng `npm run demo:web` tại http://127.0.0.1:4110.

## Cập nhật tự động sau mỗi lần push lên `main`

Sau khi workflow **Momevia CI/CD** thành công, GitHub Actions **Momevia README Sync** sẽ cập nhật mục bên dưới dựa trên phiên bản `package.json`, các chức năng được ghi trong `CHANGELOG.md` và những commit gần nhất. Các phần tên dự án, tech stack, vai trò và hướng dẫn localhost **được giữ nguyên**. Nếu thay đổi công nghệ hay quy trình chạy, developer phải chỉnh mục tương ứng và ghi `CHANGELOG.md` cùng commit.

PR sửa code chạy trên production (`src/`, `web/`, `services/`, `database/`, `deploy/`) phải thêm ít nhất một mục `- …` vào đầu `CHANGELOG.md`, nếu không workflow **Momevia CHANGELOG** sẽ báo đỏ. Thay đổi thật sự không cần ghi (ví dụ chỉ đổi định dạng code) thì gắn nhãn `skip-changelog` cho PR.

<!-- MOMEVIA-AUTO-START -->
### Phiên bản và cập nhật gần đây

**Phiên bản trong package.json:** `1.1.0` (không đồng nghĩa đã phát hành production).

**Các chức năng/thay đổi gần đây được ghi nhận trong CHANGELOG:**

- Gỡ khoảng 2.700 dòng CSS chỉ còn áp cho markup đã gỡ: hero phong thư cũ (`mkt-hero`, `mkt-stage`, `open-me-hero`, `open-me-stack`), hành trình và Hỏi đáp kiểu cũ của trang chủ (`mkt-journey`, `hz-hero`), khu Moments cũ và hiệu ứng lễ hội (cây thông, pháo hoa, xe tuần lộc, mở hộp quà). Ảnh hưởng 8 file: `festival.css`, `horizon.css`, `marketing.css`, `marketing-immersive.css`, `moments.css`, `open-me-system.css`, `open-me-website.css`, `brand-system.css`. Gỡ kèm 13 `@keyframes` không còn ai dùng.
- Chỉ gỡ selector có class không còn xuất hiện ở JS, HTML, server hay locale (kể cả class trong `:is()`/`:has()` khi mọi đối số đều mồ côi). Selector có class đang dùng vẫn giữ nguyên, kể cả khi đứng chung `:is()` với class mồ côi, để không đổi độ ưu tiên CSS.
- Kiểm tra: so computed style của mọi phần tử (cả `::before`/`::after`) trước và sau khi gỡ trên 13 trang (trang chủ và 4 chế độ xem trước mùa, Khám phá, đăng nhập, đăng ký, hỗ trợ, chính sách, trang thiệp, trang gửi thành công, trang mở thiệp), sáng/tối, 390px và 1440px: không có khác biệt.
- Test: bỏ các khẳng định chỉ kiểm tra CSS của hero cũ trong `marketing-hero-art`, `brand-layout`, `brand-tokens`, `marketing-depth`, `marketing-motion`. Kiểm tra reveal và reduced motion chuyển sang `landing.css`, nơi đang chứa hiệu ứng reveal của trang chủ.

**Các commit gần nhất trên `main`:**

- `5532623` - chore(css): remove selectors for the retired marketing hero and season effects (2026-12-28)
- `3cc832a` - chore: remove the unused season campaign module and stale tests (2026-12-28)
- `d371983` - feat(studio): regroup the publish dialog and let senders reveal the card password (2026-12-28)
- `edc576c` - fix(admin): add example placeholders to admin search fields and per-queue empty messages (2026-12-28)
- `61fcadb` - feat(admin): rank the most used sets, stickers, resources and topics on the overview (2026-12-28)
- `d058dbf` - feat(admin): index sent gifts for status counts, recipient filters and sorting (2026-12-28)

> Mục này được đồng bộ tự động sau khi CI đạt. Để thông tin tính năng chính xác, mỗi thay đổi nghiệp vụ phải được ghi trong `CHANGELOG.md` và dùng commit message rõ ràng.
<!-- MOMEVIA-AUTO-END -->

## Tài liệu dự án

- [Danh mục tài liệu](docs/README.md)
- [Kiến trúc](docs/ARCHITECTURE.md) · [HTTP API](docs/ENDPOINTS.md)
- [Hướng dẫn Sender](docs/CANVAS_SENDER_GUIDE.md) · [Demo nhiều vai trò](docs/DEMO_WEB.md)
- [Vận hành, backup, MySQL và CI/CD](docs/OPERATIONS.md)
- [Lịch sử chức năng và sửa lỗi](CHANGELOG.md)
- [GitHub Actions](https://github.com/GNAUQ153/momevia/actions)

## Phase 1 - Security & Production Stability

Xem [hướng dẫn nâng cấp và kiểm tra production](docs/PHASE01_SECURITY.md). Chạy `npm run check:production` trước khi bật `PRODUCTION_STRICT=true`; không đổi kho dữ liệu chỉ để vượt kiểm tra.
