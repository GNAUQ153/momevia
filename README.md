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

- Tablet 761–1023px (iPad 768/820, Galaxy Z Fold 6 mở): tiêu đề không còn rớt chữ "online." xuống dòng thứ ba. Cột chữ rộng hơn cột hình (tỷ lệ 1,1 : 0,9), tiêu đề luôn nằm trên hai dòng ở mọi cỡ từ 344px đến 1920px, cả VI và EN.
- Cụm phong thư và linh vật canh giữa theo chiều dọc với khối chữ thay vì bám đáy, hết khoảng trống lớn phía trên hình ở tablet; desktop cũng cân hơn.
- Thay cành mai bằng chậu quất: dù đã gắn vào cụm hình, cành mai vẫn như mọc ra từ sau phong thư và phong cách vẽ khác linh vật. Chậu quất (ảnh `tet-hero-kumquat.webp`, lấy từ sticker `tet-2027-kumquat-pot` của bộ Tết 2027) đứng cùng mặt đất với linh vật ở góc trái phía trước, cụm hình thành một cảnh bày Tết cân hai bên phong thư; cạnh chân chậu xếp ba thỏi vàng (ảnh `tet-hero-ingots.webp`, ghép từ sticker `sheet-88-golden-tet-ingot`, giảm độ chói cho hợp nét màu nước). Đáy chậu, thỏi vàng và chân linh vật cùng nằm trên một đường (đã trừ phần trong suốt dưới đáy từng ảnh, lệch dưới 1px ở mọi khổ). Hiện ở mọi khổ màn hình, cả khi chưa có thiệp mẫu. Gỡ ảnh `tet-hero-branch.webp` và CSS của cành mai.
- Khi trang chưa có thiệp mẫu của hero (danh mục chưa xuất bản mẫu hoặc tải lỗi, ví dụ máy local), linh vật đứng giữa và to hơn trong cụm hình thay vì lệch phải.

**Các commit gần nhất trên `main`:**

- `4c8b594` - feat(home): replace the Tet hero branch with a kumquat pot and gold ingots (2026-12-30)
- `62fefd3` - feat(home): refine the Tet hero and header for a minimal festive look (2026-12-30)
- `2654b13` - feat(shell): give the site header and announcement bar Tet colors until the season ends (2026-12-30)
- `3d85f44` - feat(security): enforce the CSP on Hostinger while allowing style attributes for now (2026-12-30)
- `105064e` - feat(admin): import card templates from a JSON file in the studio catalog (2026-12-30)
- `f58737c` - test(session): drop design writes at the test server while discarding offline edits (2026-12-29)

> Mục này được đồng bộ tự động sau khi CI đạt. Để thông tin tính năng chính xác, mỗi thay đổi nghiệp vụ phải được ghi trong `CHANGELOG.md` và dùng commit message rõ ràng.
<!-- MOMEVIA-AUTO-END -->

[Changelog](CHANGELOG.md) · [GitHub Actions](https://github.com/GNAUQ153/momevia/actions)
