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

- Gỡ khoảng 300 dòng CSS trên 19 file: 50 biến CSS khai báo mà không nơi nào đọc (nhóm `--hz-*` của hero cũ, alias cũ như `--yellow`, `--peach`, `--cream-deep`, `--layout-hero-*`, `--layout-card-gap*`, `--editor-ux-*`, `--resource-*`), `@keyframes gentle-float` và `gift-image-loading`.
- Gỡ CSS cho class mà code chỉ tìm (`querySelector`, `closest`) chứ không bao giờ gán: runtime thiệp cũ (`gift-runtime-interaction`, `gift-runtime-photo-frame`, `gift-candle-flame`, `gift-control-illustration`, `gift-scene-body`) và hộp hồi âm cũ `cs-reply-dialog`. Gỡ rule `[data-event-equivalent]` vì không còn phần tử nào mang thuộc tính này.
- Xóa `role-workspace.css` (chỉ còn khai báo hai biến không ai đọc), cùng link trong `index.html`, tên trong danh sách gói CSS và test chỉ đọc một đoạn đã không còn trong file đó. Class `.role-workspace` vẫn được các file khác dùng.
- Giữ các token thuộc thang của hệ thiết kế dù chưa trang nào dùng (`--color-pink`, `--color-peach`, `--type-caption`, `--type-line-display`, `--radius-xl`, `--space-16`, `--space-18`) vì test hệ token khóa chúng.

**Các commit gần nhất trên `main`:**

- `0520b39` - chore(css): remove unread custom properties, query-only classes and a flaky asset audit race (2026-12-29)
- `494e42a` - test(session): leave the page instead of closing the tab when discarding offline edits (2026-12-29)
- `063197f` - test(session): block the designs API at the network while a confirmed dirty tab closes (2026-12-29)
- `5afa01f` - chore(css): remove styles for the old editor, login modal and variants no code creates (2026-12-29)
- `0735e79` - Merge pull request #108 from GNAUQ153:feat/marketing-admin-cleanup-20261229 (2026-12-29)
- `d6e69b2` - test(session): read the server while offline before reconnecting after a confirmed tab close (2026-12-29)

> Mục này được đồng bộ tự động sau khi CI đạt. Để thông tin tính năng chính xác, mỗi thay đổi nghiệp vụ phải được ghi trong `CHANGELOG.md` và dùng commit message rõ ràng.
<!-- MOMEVIA-AUTO-END -->

[Changelog](CHANGELOG.md) · [GitHub Actions](https://github.com/GNAUQ153/momevia/actions)
