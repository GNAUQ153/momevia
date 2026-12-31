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

- Khi mở riêng nhóm Đơn Gói thiệp có hàng chip lọc trạng thái (Tất cả, Chờ thanh toán, Đã thanh toán, Đang xác minh, Đã hủy, Đã hoàn tiền) và ô chọn thứ tự Mới nhất trước / Cũ nhất trước. Lọc và sắp xếp chạy ở máy chủ nên đúng trên mọi trang, kể cả khi đang tìm theo mã đơn. Ở chế độ Tất cả thanh lọc ẩn đi; quay về Tất cả hoặc xóa tìm kiếm thì bộ lọc trở về mặc định. Lọc không còn đơn nào thì hiện khung trống riêng có nút "Xem tất cả đơn". Số đơn ở cột bên trái luôn là tổng chưa lọc.
- API `GET /api/studio/card-plan-orders` nhận thêm `status` (pending, paid, review, closed_unpaid, refunded) và `sort` (newest, oldest); giá trị khác trả 400. Đơn hoàn đủ tiền chỉ thuộc nhóm Đã hoàn tiền (không nằm trong Đã thanh toán), Đang xác minh gồm cả đơn `cancelled` như nhãn hiện có.
- Mỗi đơn lấy tên gói làm tiêu đề ("Gói 20 người nhận", "Thêm 10 người nhận", "Được tặng 5 người nhận" cho lượt admin cấp) kèm tên thiệp của đơn; mã đơn chuyển xuống dòng thông tin cùng số tiền và ngày tạo. Tên thiệp lấy theo chủ thiệp, có cả thiệp trong thùng rác; thiệp đã xóa hẳn không còn tên thì bỏ dòng này. Đơn cũ thiếu số người nhận vẫn hiện mã đơn làm tiêu đề.
- Trên điện thoại nút Xem đơn chỉ còn mũi tên (tên đầy đủ kèm mã đơn nằm ở aria-label) để dòng đơn bớt cao.

**Các commit gần nhất trên `main`:**

- `e3d57aa` - feat(studio): filter and sort card plan orders with plan and card names (2026-12-31)
- `0d91469` - feat(studio): compact the dashboard header and flatten lists with an overview for All (2026-12-31)
- `4c8b594` - feat(home): replace the Tet hero branch with a kumquat pot and gold ingots (2026-12-30)
- `62fefd3` - feat(home): refine the Tet hero and header for a minimal festive look (2026-12-30)
- `2654b13` - feat(shell): give the site header and announcement bar Tet colors until the season ends (2026-12-30)
- `3d85f44` - feat(security): enforce the CSP on Hostinger while allowing style attributes for now (2026-12-30)

> Mục này được đồng bộ tự động sau khi CI đạt. Để thông tin tính năng chính xác, mỗi thay đổi nghiệp vụ phải được ghi trong `CHANGELOG.md` và dùng commit message rõ ràng.
<!-- MOMEVIA-AUTO-END -->

[Changelog](CHANGELOG.md) · [GitHub Actions](https://github.com/GNAUQ153/momevia/actions)
