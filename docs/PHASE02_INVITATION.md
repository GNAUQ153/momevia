# Phase 2.1B - Thông tin sự kiện của thiệp mời

## Phạm vi và quyết định tương thích

- Thí điểm với mẫu hệ thống `loi-moi-ben-hien` (Lời mời bên hiên), gồm nháp có vùng ngày và địa điểm tương ứng. Mẫu Greeting, mẫu Creator, thiệp legacy không bị ép chuyển đổi.
- Người gửi chủ động bật «Dùng thông tin sự kiện có cấu trúc» trong Editor. Không tự phân tích/ngầm đổi ngày hoặc nội dung văn bản đã lưu; cần nhập lại thời điểm. Tắt tùy chọn giữ lại văn bản trên Canvas, chỉ bỏ dữ liệu có cấu trúc.
- `document.invitation` gồm `dateElementId`, `venueElementId`, `eventAt` (ISO UTC tới phút, hoặc null ở nháp), `timeZone` (IANA). Địa điểm là văn bản của vùng Canvas liên kết, không tạo bản sao dễ lệch. Khi nhập ngày, vùng văn bản ngày được đồng bộ thành `YYYY-MM-DD HH:mm (IANA zone)`; đổi múi giờ giữ nguyên instant. Giờ DST không tồn tại bị từ chối; giờ lặp dùng lần xuất hiện đầu tiên như cơ chế đồng hồ Canvas sẵn có.
- Vùng ngày/địa điểm phải là text riêng biệt. Khi xuất bản chế độ có cấu trúc, yêu cầu cả hai vùng hiển thị, thời gian và địa điểm hợp lệ (tối đa 300 ký tự), ngày hiển thị khớp thời điểm, sự kiện tương lai và trước lúc link hết hạn theo TTL hiện có. Không áp quy tắc thời gian hiện tại lên snapshot đã xuất bản. Không cho phép tự gắn metadata vào mẫu Greeting/Creator ở API lưu nháp.
- Vẫn dùng CAS, hash, transaction và idempotency của Design/Publication. Bản sao nháp remap ID. Tặng lại xóa dữ liệu sự kiện; nếu bố cục tặng lại đã đổi ID mà không còn semantic slot map, bộ nhập có cấu trúc không hiển thị ở bản này. Không tự sửa dữ liệu thiệp đã phát hành.
- Snapshot lưu đủ metadata. API GET thiệp sau kiểm tra quyền trả `invitation: {eventAt,timeZone,venue}` khi có; `documentSnapshot` public bỏ trường metadata mới để renderer cũ đọc được văn bản. Không cung cấp thông tin sự kiện qua API danh mục hoặc trước quyền mở thiệp.
- Không đổi schema SQL, giá, thanh toán, quyền Free/Premium hoặc dependency. Dữ liệu nằm trong document/payload JSON sẵn có.

## Chạy và nghiệm thu

```bash
node --test tests/unit/phase02-invitation.test.mjs
npm run build
npm run check
npm test
npm run test:canvas:browser
```

Chạy profile demo độc lập (không dùng MySQL production). Chọn mẫu Lời mời bên hiên, bật tùy chọn, nhập ngày giờ tương lai trong TTL, múi giờ, địa điểm. Lưu, F5, preview, đổi VI/EN, đổi múi giờ, nhân bản, tắt/bật lại. Kiểm tra ngày/địa điểm trên Canvas và API đọc thiệp. Thử ngày quá hạn và ngày đã qua; xác minh preflight chặn. Kiểm tra thiệp đã phát hành trước patch vẫn mở được.

## Triển khai

Backend và frontend cần cùng phiên bản để chỉnh sửa nháp có metadata. Triển khai backend mới trước, xác minh CI/CD, sau đó build/gói và cập nhật frontend Hostinger trước khi cho phép người dùng tạo nháp có metadata mới. Viewer cũ có thể đọc public projection; **không khẳng định Editor/backend phiên bản cũ có thể mở/lưu nháp mới**. Nếu rollback sau khi đã có dữ liệu mới, không tự xóa metadata; giữ phiên bản đọc hỗ trợ trường mới hoặc lập kế hoạch phục hồi tương thích với backup. Không chạy migration.

## Đính chính sau khi phát hành

Trong Studio hoặc trang chia sẻ thành công, chủ quà đang hoạt động có thể sửa ngày, giờ, múi giờ và địa điểm trước thời điểm RSVP hiện hành. Lịch mới phải ở tương lai và trước hạn liên kết. Người nhận thấy thông báo đính chính trên quà. Lượt xác nhận, lời đáp, URL và QR đã gửi tiếp tục dùng như trước.

`POST /api/gifts/gifts/mine/:slug/event` nhận `expectedVersion`, `mutationId`, `eventAt`, `timeZone` và `venue`. Mỗi thay đổi được ghi cùng người sửa, thời điểm và phiên bản trong payload của quà. Cả MySQL và JSON dùng thao tác ghi có khóa của Gifts. Hai biểu mẫu cùng phiên bản sẽ nhận một kết quả thành công và một xung đột nếu cùng ghi các thay đổi khác nhau. Gửi lại nguyên thao tác trả phiên bản đã nhận. Để khôi phục lịch cũ, chủ quà có thể gửi một đính chính mới trong thời hạn cho phép.

API người nhận, Studio, RSVP và ảnh bìa dùng phiên bản hiện hành. Các lớp ngày, địa điểm và đồng hồ liên kết được chiếu lên bản sao của snapshot. Khi tab đang hiển thị, trình đọc kiểm tra phiên bản mỗi 15 giây và khi trở lại tab. Tệp lịch dùng ID quà làm UID và phiên bản đính chính làm SEQUENCE. Thiệp thiếu sự kiện có cấu trúc vẫn dùng luồng xem hiện có.

Khi mở biểu mẫu, `GET /api/gifts/gifts/mine/:slug/event` cung cấp thông tin hiện hành cho chủ quà. Quà mới lưu danh sách ID đồng hồ liên kết lúc xuất bản. Với quà cũ, Gifts có thể khôi phục liên kết từ bản gốc còn trong phiên bản đã phát hành, hoặc từ nháp còn khớp chủ sở hữu, phiên bản, số revision và hash thực tế của nội dung gốc. Phần phục hồi chỉ lấy ID lớp đồng hồ. Trang người nhận và ảnh bìa dùng bằng chứng bất biến hoặc danh sách đã chốt trên quà.

Nếu liên kết còn thiếu, người gửi chọn các lớp theo tên cảnh, tên lớp và thứ tự trong cảnh. Khi sửa lịch, `selectedClockIds` chứa danh sách đã chọn. Mảng rỗng thể hiện lựa chọn giữ giờ riêng cho toàn bộ các lớp được hỏi. Việc sửa riêng địa điểm vẫn lưu được khi chưa xác định liên kết. Lựa chọn và phiên bản lịch được lưu cùng một lần ghi. Các đồng hồ tình cờ chạy tới cùng một thời điểm có thể giữ các lịch khác nhau.

Các đính chính đã lưu tiếp tục giữ ngày, múi giờ, địa điểm và lịch sử. Khi một lịch cũ đã đổi giờ nhưng thiếu liên kết, chủ quà có thể xác nhận đồng hồ theo ngay lịch đó. Biểu mẫu gửi `confirmClockLinks: true` khi đã có bằng chứng từ nguồn được xác minh, hoặc `selectedClockIds` khi chủ quà tự chọn. Cho tới khi xác nhận, các lớp thiếu bằng chứng bất biến vẫn hiện giờ trong snapshot. Các thao tác xem và sửa riêng địa điểm không tự ghi lại lựa chọn cho những lớp này.

Đặt `GIFT_EVENT_CORRECTIONS_WRITE_ENABLED=false` cho tiến trình Gifts và khởi động lại để dừng ghi đính chính. Giữ phiên bản đọc hỗ trợ `eventCorrections` để các lịch đã cập nhật tiếp tục hiển thị. Email thông báo nằm ngoài luồng đính chính này.

## Ảnh bìa của quà

Ảnh bìa là hình dùng cho ảnh và video story. Từ 27/12/2026 trang chia sẻ không còn nút tải `momevia-cover.png`, vì nút Tạo ảnh đã xuất ảnh story có bìa. Với Canvas, hình lấy cảnh mở đầu của snapshot với chiều rộng và chiều cao gấp đôi artboard. Với thiệp cũ dạng HTML co giãn, dùng kích thước thẻ desktop 700 × 590 trước khi nhân đôi và ảnh đã đính kèm làm phần thư trong phong bì. Các thiệp dùng danh sách khách hoặc liên kết tự nhập tên hiển thị cách xưng hô chung.

`GET /api/gifts/gifts/mine/:slug/cover` cung cấp dữ liệu thành phẩm sau kiểm tra quyền. Ảnh riêng dùng các đường dẫn `/cover/photo` và `/cover/assets/:assetId` trên cùng quà. Trình duyệt chờ ảnh và phông chữ của bìa rồi vẽ hình trong bộ nhớ. `/cover/status` cho biết phiên bản hiện tại của quà.

## Phần tiếp theo

Loại thiệp ở cấp nháp trống và Creator, bắt buộc metadata cho mọi lượt thiệp mời, lịch trình nhiều mục và sự kiện online có URL riêng còn nằm ngoài phần đính chính. Bằng chứng chạy local và giới hạn nghiệm thu được ghi trong báo cáo của đợt triển khai.
