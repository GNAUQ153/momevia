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

- Trang hồi đáp và xác nhận tham dự của thiệp có hình (tim, tròn, bầu dục, vuông, sao, tam giác) giữ đúng hình thiệp, form nằm trong vùng an toàn của từng hình thay vì chừa lề như thiệp chữ nhật (trước đây ô nhập và nút tràn ra ngoài viền tim). Khi thiệp có hình, nhãn ô chuyển thành chữ gợi ý trong ô (trình đọc màn hình vẫn đọc nhãn), nút lựa chọn tham dự bỏ biểu tượng; riêng thiệp tim, nút Gửi lời đáp nằm thấp ở mũi tim, dưới các ô nhập; form vẫn cao hơn thì thu nhỏ đều tới 75%, còn dài nữa thì cuộn bên trong hình với lớp mờ ở đáy. Cỡ chữ ô nhập vẫn 16px nên iPhone không tự phóng to. Thiệp chữ nhật không đổi.
- Hộp thư lời đáp của người gửi: lời đáp dài hơn 4 dòng được thu gọn, có nút "Xem tiếp" / "Thu gọn"; lời đáp ngắn giữ nguyên. Người nhận vẫn viết tối đa 1000 ký tự như trước.
- Thiệp nhiều trang có trang chi tiết hoặc hồi đáp: mọi trang trong trình xem dùng cùng một khung và cùng vị trí (thiệp sát trên, hàng nút ngay dưới), trang đầu không còn to hơn hay nằm thấp hơn trang cuối.
- Trang người nhận thiệp nhiều trang: trang cuối có phần hồi đáp nối bên dưới cũng giữ hàng nút "Chia sẻ" + mũi tên tròn như các trang trước, thay vì đổi sang nút chữ "Trang trước" và hiện lại nút nổi "Chia sẻ lên story" ở góc.

**Các commit gần nhất trên `main`:**

- `838e0ec` - feat(replies): fit shaped reply forms, one reply per recipient (2027-01-01)
- `83f0e61` - Merge pull request #113 from GNAUQ153/redesign-ui-tet-2027 (2027-01-01)
- `24821cb` - fix(seo): restore the chosen locale off pinned pages and keep home create buttons responsive (2026-12-31)
- `a64bd39` - Merge pull request #112 from GNAUQ153:feat/momevia-seo-wave-a (2026-12-31)
- `e3d57aa` - feat(studio): filter and sort card plan orders with plan and card names (2026-12-31)
- `0d91469` - feat(studio): compact the dashboard header and flatten lists with an overview for All (2026-12-31)

> Mục này được đồng bộ tự động sau khi CI đạt. Để thông tin tính năng chính xác, mỗi thay đổi nghiệp vụ phải được ghi trong `CHANGELOG.md` và dùng commit message rõ ràng.
<!-- MOMEVIA-AUTO-END -->

[Changelog](CHANGELOG.md) · [GitHub Actions](https://github.com/GNAUQ153/momevia/actions)
