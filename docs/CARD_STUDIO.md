# Card Studio (Envelope Studio bản nâng cấp)

Card Studio là trình thiết kế duy nhất của Momevia: thiệp tương tác dạng phong thư, mở từ nút "Tạo thiết kế mới".

## Đã gỡ khỏi người dùng

- **Kho 299 mẫu Canvas.** Trang Khám phá (`/explore`) và khối nổi bật ở trang chủ chỉ còn các bộ thiết kế của Card Studio. "Dùng bộ này" mở `/design/new?set=<mã bộ>`.
- **Yêu thích, Creator, Bảng giá, mua mẫu.** Đã gỡ khỏi menu, footer, trang chủ và Không gian của tôi. Gửi thiệp Card Studio miễn phí.
- **Trang quản trị.** Bỏ hàng đợi duyệt mẫu và thư viện mẫu/nhạc. Giữ yêu cầu hỗ trợ, đối soát thanh toán, hoàn tiền và hành trình người dùng, để tra cứu đơn cũ.
- **Link cũ.**
  - `/template/<id>`, `/favorites`, `/creator`, `/pricing` chuyển về `/explore`.
  - `/create/<id>` chuyển về `/design/new`.
  - `/payment-result/<id>` chuyển về `/studio`.
- **Trình Canvas nhiều cảnh và Envelope Studio cũ.** Mở bản nháp cũ chỉ hiện thông báo kèm nút "Tạo thiết kế mới".
- **Danh sách bản nháp.** Chỉ còn bản nháp Card Studio; JSON lọc theo `document.cardStudio`, MySQL lọc bằng `JSON_CONTAINS_PATH`.
- **Trình phát cũ.** Thiệp tạo bằng mẫu hoặc Canvas cũ (link `/g/...`) báo "không còn khả dụng".
- **Dọn dữ liệu.** `node scripts/maintenance/purge-legacy-drafts.mjs` chạy thử và báo số lượng; thêm `--confirm` để thực hiện trong một transaction.
  - Bản nháp cũ chưa từng xuất bản hay thanh toán: xoá hẳn.
  - Bản nháp đã xuất bản hoặc có ngữ cảnh thanh toán: chỉ lưu trữ (`archived_at`), để giữ quà đã gửi và chứng từ thanh toán.
  - Tệp ảnh trong thư mục media không bị xoá.

### Đã xoá khỏi mã nguồn frontend

Đã xoá 93 module không còn được dùng:
- trình Canvas nhiều cảnh (`features/canvas-editor`, trừ phần hạ tầng lưu nháp);
- kho mẫu (`features/catalog`, `pages/catalog.js`);
- `pages/creator.js`, `pages/pricing.js`, `pages/payment-status.js`;
- `app/catalog-actions.js`, `app/payment-actions.js`, `ui/explore-nav.js`, `ui/components.js`;
- thư viện mẫu và nhạc cho Admin;
- trình phát quà cũ (`gift-runtime`, trừ hiệu ứng hạt dùng chung);
- Hero xoay mẫu, carousel và phong thư Three.js ở trang chủ.

Các test đơn vị và trình duyệt chỉ phục vụ những phần này cũng đã xoá theo.

### Backend

Đã gỡ các route API của luồng cũ. Route cũ trả 404; tạo bản nháp từ mẫu trả 410 `TEMPLATE_SOURCE_RETIRED`.
- **Catalog:** `/catalog/templates`, `/catalog/templates/:id`, Yêu thích, `/catalog/creator/*` (gồm cả khu làm việc và hàng đợi phiên bản), `/catalog/admin/*`.
- **Checkout:** `/checkout/licenses/*`, `/checkout/orders/demo-purchase`, `/checkout/payments/create`, `/checkout/payments/repurchase/:id`, `/checkout/payments/creator/statement`.
- **Gifts:** `POST /gifts/gifts` (tạo quà trực tiếp từ mẫu).
- **Designs:**
  - `/designs/library`, `/designs/library/templates/*`;
  - `/designs/admin/library*`, `/designs/admin/music-library*`;
  - `/designs/template-trial`, `/designs/designs/:id/restyle*`.
- **Gateway:** không còn nhúng dữ liệu kho mẫu vào HTML; script `catalog-bootstrap` cũng đã xoá.

`POST /designs/designs` chỉ nhận thiệp trống hoặc `editor: 'card'`; từ chối `source.kind: 'template'`, `purpose` (Creator) và `editor: 'envelope'`.

**Đã xoá luôn định nghĩa mẫu và tầng service của kho mẫu:**
- 67 mẫu dựng sẵn (`BASIC_TEMPLATES`) cùng các module định nghĩa mẫu: Originals, Signature, Drive, Garden, Open Me, Correspondence, Stationery, Collection 2027, Refresh 21, mẫu tương tác…;
- 203 ảnh bìa trong `web/assets/basic-templates` và bước build tạo chúng;
- module `catalog` (seed, Yêu thích, Creator, duyệt mẫu);
- thư viện Canvas (seed, rollout, xem trước, ảnh bìa) và dữ liệu `database/updates`;
- trình phát quà cũ (`gift-runtime/renderer` và vật thể 3D), Design Engine Konva, Scene Engine Three.js, Envelope Studio cũ;
- các công cụ import JSON→MySQL và rollout thư viện;
- các gói npm `konva` và `three`.

`createDocument` chỉ còn dựng bố cục trống hoặc phong thư. Loại thiệp (thiệp chúc/thiệp mời) lấy từ `cardStudio.mode`. Luồng cũ còn tra mẫu (mua mẫu, quyền mẫu, tặng lại quà cũ) nhận 410.

**Quà cũ:**
- Không gian của tôi chỉ liệt kê thiệp Card Studio.
- `scripts/maintenance/purge-legacy-gifts.mjs` xoá quà cũ ở mọi trạng thái (đang hoạt động, đã thu hồi, hết hạn), kèm hồi đáp, tham chiếu ảnh và yêu cầu xuất bản. Mặc định chạy thử; `--confirm` mới thực hiện, trong một transaction. Quà đã tiêu lượt xuất bản trả phí được giữ làm chứng từ, nhưng bị ẩn.

**Giữ lại:**
- tra cứu, đối soát, hoàn tiền, webhook và lịch sử đơn cũ;
- RSVP, phản hồi, tải ảnh/âm thanh vào bản nháp (cho Card Studio giai đoạn 2–4);
- bộ kiểm tra schema của Canvas document (vỏ chứa `cardStudio`), kèm các phần tử Canvas mà schema còn nhận diện.

**Demo và test:**
- `scripts/dev/web-demo-fixture.mjs` dựng 3 bản nháp và 3 thiệp Card Studio. Không còn tài khoản Creator.
- Đã gỡ các bộ kiểm tra API của trình Canvas cũ (`test:canvas`, `test:canvas:browser`, `test:canvas:mysql:api`), kể cả trong CI.
- Smoke `legacy` đổi thành `retired`: kiểm tra các route cũ đã trả 404.
- `test:demo:browser` cần chạy khi chưa có bản build mới, vì demo chỉ tự tải lại khi phục vụ mã nguồn.

## Nguyên tắc

1. **Một dữ liệu, một bộ render.** Studio, Xem trước và trang người nhận cùng đọc `document.cardStudio` qua cùng các lớp trong `features/card-studio/render`. Studio không có giao diện demo riêng, nên chỉnh trong Studio luôn khớp với bản người nhận thấy.
2. **Lưu trong Canvas document.** `cardStudio` là một trường của Canvas document (schema v2). Vì vậy lưu nháp, phiên bản (revision), khôi phục, xem trước, xuất bản, link, QR, quyền truy cập và hồi đáp đều dùng lại backend hiện có. Không có bảng hay API riêng.
3. **Kiểm tra chặt ở cả hai phía.** `validateCardStudio` (`shared/card-studio`) chạy trong `validateDocument` của cả trình duyệt lẫn máy chủ. Nó kiểm tra:
   - trường lạ, màu `#RRGGBB`, toạ độ, ký tự điều khiển, mã trùng;
   - giới hạn: 40 element, 12 sticker trên phong thư;
   - mã sticker, mã mẫu, và ảnh phải được khai báo trong `assets`.

   Máy chủ còn kiểm tra ảnh thuộc đúng tài khoản. Không thể đổi loại trình thiết kế của một bản nháp.
4. **Không mất tài nguyên.** Hoa văn và chất liệu giấy vẽ bằng SVG (`feTurbulence`), âm thanh mở thư tổng hợp bằng WebAudio, sticker là SVG vẽ tay. Font Fraunces, Be Vietnam Pro và Bricolage Grotesque có sẵn bộ chữ tiếng Việt trong repo.
5. **Giữ CSP.** Không dùng `<style>` nội tuyến hay `eval`. Hạt hiệu ứng dùng engine PixiJS đã có (`engines/particles`). Tay cầm kéo, đổi cỡ, xoay dùng Transform Engine (Moveable).

## Mã nguồn

| Tệp | Vai trò |
|---|---|
| `web/js/shared/card-studio/model.js` | Hằng số, giới hạn, `validateCardDesign`, `cardStudioAssetIds` |
| `web/js/shared/card-studio/templates.js` | 3 bộ thiết kế hoàn chỉnh, `createCardDesign`, `applyCardTemplate` |
| `web/js/shared/card-studio/stickers.js`, `stationery-stickers.js` | 42 sticker tĩnh và 20 sticker có chuyển động riêng, dùng trên thiệp hoặc phong thư. Bộ lọc **Chuyển động** hiển thị 20 mẫu động. |
| `web/js/features/card-studio/render/envelope.js` | Phong thư 3D (CSS 3D + SVG): mặt sau, lớp lót, túi trước, nắp hai mặt, độ dày, dấu niêm; kéo để xoay 360° |
| `web/js/features/card-studio/render/card.js` | Thiệp chính: giấy SVG + element độc lập (chữ, ảnh trong khung, sticker, đường kẻ) |
| `web/js/features/card-studio/render/experience.js`, `paper-surprises.js` | Trải nghiệm mở thư, âm thanh, vật phẩm và 10 hiệu ứng bất ngờ. Có thể chọn cường độ và xem thử ngay trong Studio. |
| `web/js/features/card-studio/render/paint.js`, `sticker.js`, `sfx.js` | Hoa văn/chất liệu, vẽ sticker, âm thanh |
| `web/js/features/card-studio/player.js` | Trình phát cho Xem trước và người nhận (`mountPlayer` rẽ nhánh khi có `cardStudio`) |
| `web/js/features/card-studio/studio/*` | Studio: thanh trên, 12 nhóm công cụ, bảng trái cố định, canvas phải, chỉnh thiệp bằng Moveable |
| `web/css/card-studio.css` | Giao diện render và Studio (một khai báo mỗi dòng) |

## Lộ trình

| Giai đoạn | Nội dung | Trạng thái |
|---|---|---|
| 1. Lõi + phong thư | Mô hình dữ liệu, render dùng chung, Studio 12 nhóm, phong thư 3D và hiệu ứng mở, thiệp chính nhiều element, sticker, phông nền, hiệu ứng, thông tin sự kiện, lưu, xem trước, xuất bản (link + QR) | **Xong** |
| 2. Âm thanh, ảnh, video | Đĩa than, cassette, máy phát, music card (tải nhạc, ghi âm); polaroid, photobooth, album, film strip, scrapbook, collage (chụp ảnh, lật mặt sau, kéo thả); khung video (quay video, ảnh bìa, hiệu ứng mở) | Chưa làm |
| 3. Sticker và element mở rộng | Sticker kéo vào mọi màn hình (phong thư, vật phẩm, phông nền, thiệp phản hồi), thứ tự lớp, chuyển động; thêm sticker theo chủ đề | Chưa làm |
| 4. Thiệp mời | Các section cuộn: âm nhạc, thiệp mời chính, thông tin sự kiện (lịch tháng, đếm ngược, thêm vào lịch, bản đồ), album, video, RSVP lưu backend | Chưa làm |
| 5. Thay thế hoàn toàn | Chuyển mọi lối vào "Tạo thiệp" sang Card Studio; gỡ kho mẫu, Yêu thích, Creator, Bảng giá, mua mẫu, trình Canvas và trình phát cũ | Xong (frontend và route backend); RSVP Card Studio ở giai đoạn 4 |

## Giới hạn hiện tại

### Chuyển động của sticker

Trên mặt thiệp, chọn sticker động để mở mục **Vòng lặp**. Trên phong thư, mục này nằm ngay dưới tên sticker đã dán. **Mặc định** dùng số lượt của mẫu trong bảng dưới đây. **Chọn số lượt** nhận số nguyên từ 1 trở lên. **Vô hạn** phát lặp khi thiệp đang hiển thị. Lựa chọn được lưu riêng cho từng sticker. Có thể tắt chuyển động rồi bật lại để dùng tiếp số lượt đã chọn. Mở lại thiệp sẽ phát lại từ đầu. Khi người nhận bật giảm chuyển động, các sticker giữ hình tĩnh.

| Số lượt | Sticker và thời lượng mỗi lượt |
|---|---|
| 1 | Chong chóng tăng tốc rồi chậm dần, hết một vòng quanh ghim trong 7 giây. Đồng hồ cát chảy khoảng 4,8 giây rồi lật 180° quanh tâm, tổng cộng 6 giây. La bàn 3,2 giây. |
| 2 | Tách trà 2 giây, hộp nhạc 2,2 giây, thư trong chai 1,9 giây, máy đánh chữ 2,8 giây, vòng gõ cửa 1,5 giây, đèn bàn 0,8 giây, ấm trà 3,2 giây, hộp thư 4 giây (mở cửa, đưa kiện vào, đóng cửa, dựng cờ), bánh mì bật lên 2 giây, phím đàn 1,6 giây. |
| 3 | Máy đếm nhịp 1,25 giây, bướm 1,2 giây, mèo vẫy tay 1,65 giây, bình tưới 2,6 giây. |
| 4 | Nến 0,92 giây, máy may 0,74 giây. |
| 1 lượt cả bộ ảnh | Máy ảnh dành 2,4 giây cho mỗi lần nhả một ảnh, phát hết bộ rồi giữ ảnh cuối. Nếu chọn nhiều lượt, mỗi lượt phát lại cả bộ từ ảnh đầu. Chọn từ 1 đến 3 ảnh, sắp thứ tự hoặc gỡ ảnh trong phần **Ảnh trong máy**. Khi chưa chọn ảnh, máy dùng ba tranh minh họa. |

Sticker tĩnh trên mặt thiệp có tùy chọn **Chuyển động nhẹ** để lắc liên tục, mỗi chu kỳ 3,2 giây.

### Các giới hạn khác

- Nhóm Âm thanh, Hình ảnh, Video và Phản hồi trong Studio chỉ giới thiệu nội dung của giai đoạn 2–4; chưa có nút thao tác.
- Sticker trên phong thư thêm, ẩn, xoá được và tự dán theo nắp hoặc túi trước. Kéo thả trên phong thư thuộc giai đoạn 3.
- Thông tin sự kiện đã lưu, nhưng chỉ hiện ra trong các section của thiệp mời ở giai đoạn 4.
- Ruy băng, bong bóng xà phòng, đom đóm, nốt nhạc và suối sao đôi dùng SVG và Web Animations. Năm hiệu ứng hạt ban đầu dùng WebGL. Chế độ giảm chuyển động giữ hình sticker tĩnh và bỏ hiệu ứng bất ngờ khi mở thư.
