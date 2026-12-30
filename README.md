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

- Thiết kế lại cành mai ở hero: trước đây hai cành bám góc trang nên quá to trên desktop, bị cắt mép trên điện thoại và tách rời cụm hình ở tablet. Giờ chỉ còn một cành gắn vào cụm hình: gốc cành giấu sau phong thư và đầu linh vật, hoa vươn lên khoảng trống góc trên bên phải, nằm sau phong thư nên không che thiệp. Kích thước theo khung cụm hình nên cùng một bố cục ở desktop và tablet; điện thoại (đến 600px) không hiện cành mai để hero gọn.
- Phong thư chứa thiệp mẫu (sản phẩm thật) to hơn; linh vật dê nhỏ lại, đứng sát cạnh phong thư làm điểm nhấn.
- Nội dung chữ nói thẳng giá trị sản phẩm: tiêu đề "Gửi lời chúc Tết bằng một tấm thiệp online.", lời dẫn "Chọn mẫu có sẵn, thêm lời chúc, ảnh hoặc nhạc rồi gửi bằng một liên kết. Người nhận mở thiệp ngay trên điện thoại." (có bản tiếng Anh). Tiêu đề desktop nhỏ lại một chút để luôn nằm trên hai dòng.
- Thứ bậc nút: "Tạo thiệp ngay" là nút chính duy nhất; "Khám phá mẫu" viền nhạt hơn. Trên điện thoại hai nút chia đều một hàng.

**Các commit gần nhất trên `main`:**

- `62fefd3` - feat(home): refine the Tet hero and header for a minimal festive look (2026-12-30)
- `2654b13` - feat(shell): give the site header and announcement bar Tet colors until the season ends (2026-12-30)
- `3d85f44` - feat(security): enforce the CSP on Hostinger while allowing style attributes for now (2026-12-30)
- `105064e` - feat(admin): import card templates from a JSON file in the studio catalog (2026-12-30)
- `f58737c` - test(session): drop design writes at the test server while discarding offline edits (2026-12-29)
- `9f39006` - Merge pull request #110 from GNAUQ153/redesign-ui-tet-2027 (2026-12-29)

> Mục này được đồng bộ tự động sau khi CI đạt. Để thông tin tính năng chính xác, mỗi thay đổi nghiệp vụ phải được ghi trong `CHANGELOG.md` và dùng commit message rõ ràng.
<!-- MOMEVIA-AUTO-END -->

[Changelog](CHANGELOG.md) · [GitHub Actions](https://github.com/GNAUQ153/momevia/actions)
