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

- Trang mẫu thiệp Admin (tab Mẫu thiệp) có nút "Thêm từ file JSON". Nhận file danh mục mẫu (kết quả `/api/designs/studio-catalog?kind=set`, nhiều mẫu thì hỏi chọn mẫu nào), một mẫu đơn lẻ (cả file lưu từ trang chi tiết mẫu Admin, dùng được cho mẫu chưa xuất bản), hoặc tài liệu thiệp có phần thiết kế `cardStudio`. File tối đa 600 KB.
- Máy chủ kiểm tra file bằng đúng bước kiểm khi lưu mẫu trong Studio (sticker, tài nguyên, nội dung thiệp). File thiếu thiết kế thiệp, ví dụ chỉ có lời chúc và các cảnh, hoặc bộ dựng sẵn trong mã, bị từ chối với câu báo rõ ràng.
- Mẫu giữ mã gốc trong file nếu máy chủ chưa có mã đó, nhờ vậy trang chủ đang trỏ tới mã của bộ thiệp Tết sẽ hiện thiệp ngay khi mẫu được xuất bản. Nếu máy chủ đã có mã đó thì mẫu mới được cấp mã khác, mẫu cũ giữ nguyên.
- Mẫu nhập vào dạng bản nháp đang ẩn; Admin mở "Thiết kế thiệp" kiểm tra rồi mới xuất bản. Ảnh hoặc nhạc tự tải lên không đi kèm file JSON: mẫu dùng chúng bị từ chối, kèm số tệp còn thiếu.

**Các commit gần nhất trên `main`:**

- `105064e` - feat(admin): import card templates from a JSON file in the studio catalog (2026-12-30)
- `f58737c` - test(session): drop design writes at the test server while discarding offline edits (2026-12-29)
- `9f39006` - Merge pull request #110 from GNAUQ153/redesign-ui-tet-2027 (2026-12-29)
- `c877807` - Revert "Update Tet 2027 hero section" (2026-12-29)
- `924b344` - Update Tet 2027 hero section (2026-12-29)
- `0520b39` - chore(css): remove unread custom properties, query-only classes and a flaky asset audit race (2026-12-29)

> Mục này được đồng bộ tự động sau khi CI đạt. Để thông tin tính năng chính xác, mỗi thay đổi nghiệp vụ phải được ghi trong `CHANGELOG.md` và dùng commit message rõ ràng.
<!-- MOMEVIA-AUTO-END -->

[Changelog](CHANGELOG.md) · [GitHub Actions](https://github.com/GNAUQ153/momevia/actions)
