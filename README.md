# Momevia

Momevia là ứng dụng web để tạo, gửi và nhận thiệp tương tác. Người gửi soạn thiệp trong Card Studio, chọn quyền truy cập rồi chia sẻ liên kết hoặc mã QR. Người nhận có thể mở thiệp, hồi đáp và xác nhận tham dự theo quyền đã cấp.

## Tài liệu theo chức năng

- [Tài khoản và quyền riêng tư](docs/ACCOUNT.md) · [Tạo, gửi và nhận thiệp](docs/CARD_STUDIO.md) · [Quản trị và hỗ trợ](docs/ADMIN_WORKSPACE.md)
- [Kiến trúc và API](docs/ARCHITECTURE.md) · [Vận hành và phát hành](docs/OPERATIONS.md) · [Mục lục](docs/README.md)

## Chạy trên máy

Dùng Node.js 22 từ 22.13 hoặc Node.js 24 trở lên và npm. Khi cài mới, sao chép `.env.example` thành `.env`. Đặt `JWT_SECRET` và `INTERNAL_SERVICE_KEY` thành hai giá trị ngẫu nhiên khác nhau, mỗi giá trị ít nhất 32 ký tự. Giữ thông tin xác thực ngoài Git.

```bash
npm ci
npm run build
npm run dev
```

Mở [localhost:4100](http://localhost:4100). Ứng dụng chạy một tiến trình Node.js với kho JSON mặc định. Dùng `Ctrl+C` để dừng. Để mở demo nhiều vai trò trên cổng 4110, chạy `npm run demo:web`.

### MySQL 8.4

Khi dùng MySQL, cấu hình kết nối trong `.env`. Nếu chạy bằng Docker Compose, đặt thêm `MYSQL_ROOT_PASSWORD` và dùng `docker compose --env-file .env -f database/compose.yml up -d`. Hoàn thành migration, nhập và đối chiếu dữ liệu trước khi chuyển kho. [Hướng dẫn MySQL và sao lưu](docs/OPERATIONS.md#lưu-trữ-và-sao-lưu)

### Kiểm tra trước khi phát hành

Chạy `npm run check`, `npm test` và `npm run test:architecture` sau khi build. Xem [kiểm tra và đóng gói](docs/OPERATIONS.md#kiểm-tra-và-đóng-gói) để chạy các bước phù hợp với thay đổi. Thanh toán thật mặc định tắt. [Cấu hình payOS](docs/OPERATIONS.md#gói-thiệp-và-payos)

## Cập nhật tự động sau mỗi lần push lên `main`

Sau khi **Momevia CI/CD** thành công, **Momevia README Sync** cập nhật phần phiên bản bên dưới từ `package.json`, `CHANGELOG.md` và các commit gần nhất.

PR sửa code chạy trên production (`src/`, `web/`, `services/`, `private-console/`, `database/`, `deploy/`) phải thêm ít nhất một mục `- …` vào đầu `CHANGELOG.md`, nếu không workflow **Momevia CHANGELOG** sẽ báo đỏ. Thay đổi thật sự không cần ghi (ví dụ chỉ đổi định dạng code) thì gắn nhãn `skip-changelog` cho PR.

<!-- MOMEVIA-AUTO-START -->
### Phiên bản và cập nhật gần đây

**Phiên bản trong package.json:** `1.1.0` (không đồng nghĩa đã phát hành production).

**Các chức năng/thay đổi gần đây được ghi nhận trong CHANGELOG:**

- `session-activity.mjs`: ở bước đóng tab có phần chưa lưu khi đang mất mạng, test từng bật mạng ngay sau khi tab báo đã đóng. Trên máy CI, tab đóng dở vẫn kịp nhận sự kiện có mạng và tự lưu phần đã bỏ, làm job test độc lập hỏng hai lần liền. Nay test đọc server lúc còn ngoại tuyến, chờ tab huỷ hẳn rồi mới bật mạng và đọc lại.

**Các commit gần nhất trên `main`:**

- `d6e69b2` - test(session): read the server while offline before reconnecting after a confirmed tab close (2026-12-29)
- `3683b4d` - chore(css): remove styles for the pre-Card Studio editor, legacy runtime and builder (2026-12-29)
- `4420caf` - ci: run standalone browser and store tests and the MySQL-only unit tests (2026-12-28)
- `5532623` - chore(css): remove selectors for the retired marketing hero and season effects (2026-12-28)
- `3cc832a` - chore: remove the unused season campaign module and stale tests (2026-12-28)
- `d371983` - feat(studio): regroup the publish dialog and let senders reveal the card password (2026-12-28)

> Mục này được đồng bộ tự động sau khi CI đạt. Để thông tin tính năng chính xác, mỗi thay đổi nghiệp vụ phải được ghi trong `CHANGELOG.md` và dùng commit message rõ ràng.
<!-- MOMEVIA-AUTO-END -->

[Changelog](CHANGELOG.md) · [GitHub Actions](https://github.com/GNAUQ153/momevia/actions)
