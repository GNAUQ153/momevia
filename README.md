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

- Trang trên momevia.io.vn giờ chặn thật script, style, font, ảnh, khung nhúng và kết nối không nằm trong danh sách cho phép (`Content-Security-Policy`). Riêng thuộc tính `style` tạm được phép: Safari iOS vẫn báo vi phạm `style-src-attr` mà chưa tái hiện được ở máy, chặn có thể làm lệch định dạng trên iPhone. Thuộc tính style không chạy được script.
- Header chỉ báo cáo giữ chính sách đầy đủ, không có ngoại lệ: mọi thứ bị chặn thật vẫn được báo về log Railway như trước, kèm các thuộc tính style để theo dõi trước khi bỏ ngoại lệ. Header chặn thật không gửi báo cáo, để không báo trùng.
- Log 28–30/12 (253 báo cáo) không có nhóm mới từ code của Momevia: phần còn lại là Facebook/Instagram, tiện ích Safari, Kaspersky và `style-src-attr` trên Safari iOS. Đã thử Chromium và WebKit giả lập iPhone với đúng cặp header mới (trang chủ, Khám phá, Về chúng tôi, Studio và sửa chữ trên thiệp): 0 vi phạm, 0 lỗi; script chèn vào bị chặn, thuộc tính style vẫn áp dụng và được báo cáo.
- Triển khai: chỉ đổi `.htaccess`, chỉ cần upload Hostinger. Máy chủ Node vẫn chặn thật đầy đủ như trước.

**Các commit gần nhất trên `main`:**

- `3d85f44` - feat(security): enforce the CSP on Hostinger while allowing style attributes for now (2026-12-30)
- `105064e` - feat(admin): import card templates from a JSON file in the studio catalog (2026-12-30)
- `f58737c` - test(session): drop design writes at the test server while discarding offline edits (2026-12-29)
- `9f39006` - Merge pull request #110 from GNAUQ153/redesign-ui-tet-2027 (2026-12-29)
- `c877807` - Revert "Update Tet 2027 hero section" (2026-12-29)
- `924b344` - Update Tet 2027 hero section (2026-12-29)

> Mục này được đồng bộ tự động sau khi CI đạt. Để thông tin tính năng chính xác, mỗi thay đổi nghiệp vụ phải được ghi trong `CHANGELOG.md` và dùng commit message rõ ràng.
<!-- MOMEVIA-AUTO-END -->

[Changelog](CHANGELOG.md) · [GitHub Actions](https://github.com/GNAUQ153/momevia/actions)
