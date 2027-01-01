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

- Bảng `/admin/studio-resources` có cột ô chọn và ô "chọn cả trang". Mục đã chọn vẫn giữ khi chuyển trang; đổi bộ lọc hoặc tab loại thì bỏ chọn hết để không thao tác nhầm trên mục không còn thấy.
- Khi có mục được chọn, hiện thanh "Đã chọn N tài nguyên" với các nút Xuất bản / Ẩn / Hiện lại kèm số mục phù hợp từng thao tác, và nút "Bỏ chọn". Mục không hợp với thao tác được bỏ qua và báo trước.
- Bảng xác nhận liệt kê các mục sẽ đổi. Không còn ô chọn lý do: bấm "Xác nhận" thì hỏi lại "Chắc chắn ẩn N tài nguyên?" để admin chốt lần hai, có nút "Quay lại". Nhật ký audit ghi lý do "Điều chỉnh vận hành" cho thao tác hàng loạt.
- Trước khi ẩn (cả hàng loạt lẫn nút Ẩn trên từng hàng) trang kiểm tra nơi đang dùng và hiện số mẫu thiệp, bản nháp, thiệp đã gửi cho từng tài nguyên. Kèm ghi chú: chỉ gỡ khỏi danh sách chọn trong Card Studio, thiệp đã tạo, bản nháp và mẫu thiệp đang dùng không bị ảnh hưởng. Nút xác nhận ẩn chỉ bật sau khi kiểm tra xong (lỗi kiểm tra vẫn cho tiếp tục).

**Các commit gần nhất trên `main`:**

- `e6e7a70` - feat(admin): bulk actions and usage check for Studio resources (2027-01-01)
- `3900848` - feat(admin): flat table, type tabs and full paging for Studio resources (2027-01-01)
- `990e046` - fix(reply): keep the shaded reply panel off the heart border (2027-01-01)
- `08ac6b9` - feat(seo): suggested designs and copy buttons on occasion pages (2027-01-01)
- `80666d6` - fix(footer): align the logo with the column headings (2027-01-01)
- `46a5952` - feat(seo): Tet theme and richer layout for occasion and guide pages (2027-01-01)

> Mục này được đồng bộ tự động sau khi CI đạt. Để thông tin tính năng chính xác, mỗi thay đổi nghiệp vụ phải được ghi trong `CHANGELOG.md` và dùng commit message rõ ràng.
<!-- MOMEVIA-AUTO-END -->

[Changelog](CHANGELOG.md) · [GitHub Actions](https://github.com/GNAUQ153/momevia/actions)
