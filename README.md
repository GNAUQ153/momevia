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

- Trang SEO cố định ngôn ngữ (`/thiep-sinh-nhat`, `/en/birthday-cards`) không còn kéo cả app theo: rời trang đó (bấm logo, Khám phá, Studio) thì giao diện về lại ngôn ngữ người dùng đã chọn. Trước đây người đang dùng tiếng Việt mở trang tiếng Anh thì các trang sau vẫn tiếng Anh tới khi tải lại. Khách mới vào thẳng trang tiếng Anh (chưa từng chọn ngôn ngữ) vẫn giữ tiếng Anh trong phiên; bấm liên kết "English" / "Tiếng Việt" trên trang được tính là chọn ngôn ngữ, như ô ngôn ngữ trên header.
- Đang xem tiếng Anh thì liên kết trang sinh nhật (trang chủ, đầu trang Khám phá, các trang dịp và bài viết) mở `/en/birthday-cards` thay vì trang tiếng Việt. HTML dựng sẵn vẫn trỏ bản tiếng Việt; đổi đích khi bấm trong app.
- Hai nút Tạo thiệp ở trang chủ chỉ chờ kiểm tra đăng nhập tối đa 2 giây (trước đây chờ tới khi `/api/auth/me` trả về, có thể tới 45 giây khi Railway chậm qua relay Hostinger), và không còn bị khóa mãi nếu yêu cầu đó lỗi. Phiên đăng nhập chỉ quyết định admin có thêm lựa chọn tạo mẫu trong popup.
- Triển khai: chỉ đổi frontend, đi cùng đợt upload Hostinger.

**Các commit gần nhất trên `main`:**

- `24821cb` - fix(seo): restore the chosen locale off pinned pages and keep home create buttons responsive (2026-12-31)
- `a64bd39` - Merge pull request #112 from GNAUQ153:feat/momevia-seo-wave-a (2026-12-31)
- `e3d57aa` - feat(studio): filter and sort card plan orders with plan and card names (2026-12-31)
- `0d91469` - feat(studio): compact the dashboard header and flatten lists with an overview for All (2026-12-31)
- `4c8b594` - feat(home): replace the Tet hero branch with a kumquat pot and gold ingots (2026-12-30)
- `62fefd3` - feat(home): refine the Tet hero and header for a minimal festive look (2026-12-30)

> Mục này được đồng bộ tự động sau khi CI đạt. Để thông tin tính năng chính xác, mỗi thay đổi nghiệp vụ phải được ghi trong `CHANGELOG.md` và dùng commit message rõ ràng.
<!-- MOMEVIA-AUTO-END -->

[Changelog](CHANGELOG.md) · [GitHub Actions](https://github.com/GNAUQ153/momevia/actions)
