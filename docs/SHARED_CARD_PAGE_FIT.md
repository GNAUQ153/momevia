# Thiệp vừa khung nhìn trên link nhận

## Chiều cao của trang

Trên `/g/:slug`, shell người nhận lấy chiều cao của `visualViewport` ở mức zoom mặc định, với `100dvh` làm dự phòng. Header và safe area chiếm diện tích một lần. `main` nhận phần còn lại. Player đo khung chứa và chừa phần dành cho thông báo đính chính, công cụ sự kiện, điều hướng và nút soạn hồi đáp. Preview dùng cùng renderer bên trong trang xem thử; Catalog, Studio và editor có bố cục và hành vi cuộn riêng.

Ở 390×844, header thực cao 53 CSS px. Trên Make a Wish và thiệp demo, section bắt đầu ở y=53 và cao 791 px. Lần lượt hai thiệp này có và không có `data-screen-fit`. Document kết thúc tại y=844 và giữ nguyên vị trí sau vuốt lề. Trước R1, section cao 844 px, document kết thúc ở y=897. Cập nhật bố cục sau khi đổi cảnh, tải font/ảnh và thay đổi kích thước trong cùng tab.

## Đọc thiệp và mở quà

Player giữ tỉ lệ minh họa và đo lại nội dung sau reflow. Phần văn bản dài có điều hướng phần trước/tiếp. Ngưỡng chia phụ thuộc chế độ phát và chiều cao màn hình. Các phần ghép lại phải khớp chuỗi gốc, gồm cả khoảng trắng và xuống dòng. Cấu hình màu, sticker và chuyển động của mẫu thuộc dữ liệu thiết kế; việc vừa khung không sửa tọa độ trong snapshot đã phát hành.

Nút hộp quà đơn dùng chung một `button` cho biểu tượng và nhãn. Khi nút thấp, hai thành phần xếp cạnh nhau. Ở preview 390×844 và link nhận 568×320, trước R2 lớp lời dẫn nhận sự kiện khi chạm chữ. Sau R2, chạm chữ, tâm, mép trong và kích hoạt bằng Enter/Space đều mở đúng một cảnh. Link nhận 390×844 là ca đối chứng. Khi ghi kết quả, tách số đo vùng chạm sau scale khỏi việc chạm đúng một tọa độ.

Trên điện thoại, khi một nút điều hướng đơn bị co nhỏ, player dành một hàng thao tác cao 48 px trong cảnh cho chính nút đó. Bản xem thử nằm trong trang chỉnh thử tự tính chiều cao theo bề rộng tranh và khung nhìn; cuộn trang đến bản xem thử không ép sân khấu xuống còn vài chục pixel.

Khi chữ trong tranh nhỏ, **Đọc nội dung** mở lớp văn bản dễ đọc của cảnh hiện tại. Người nhận chuyển phần nếu văn bản dài và có thể quay lại cảnh cũ. Garden Tea giữ nguyên tương tác cào, mở ngay và phân trang của lời nhắn bí mật trong bước riêng. Việc đóng rồi mở bước này vẫn giữ trạng thái đã mở. Hãy kiểm các nút trước *và sau khi lộ nội dung*, kể cả phần đầu, phần cuối và khoảng cách giữa các nút.

## Sự kiện, hồi đáp và thu hồi

- Garden Tea có lịch đính chính. Trên màn ngang thấp, **Thông tin sự kiện** mở bước riêng với ngày giờ, địa điểm, đếm ngược, chỉ đường và lưu lịch. Nút **Quay lại thiệp** giữ đúng cảnh. Ở 568×320, sân khấu sau mở bìa tăng từ 56 lên 164 px. Khi địa điểm dài vượt phần nhìn thấy, người đọc có thể xem tiếp từng phần. Đối chiếu đích bản đồ, thời điểm, địa điểm, mã sự kiện và phiên bản đính chính trong lịch.
- **Viết lời hồi đáp** mở form ở kích thước màn hình. Một textarea giữ bản nháp theo giới hạn 1.000 đơn vị của `maxlength`; phần hiển thị dựa trên số dòng thực. Kiểm chọn qua ranh giới phần, dán, xóa, hoàn tác, dấu tiếng Việt, đổi chiều và quay lại cảnh. Ở 568×320 và 844×390 nút gửi cao 44 px. Ở 390×490, cùng đoạn 900 ký tự từng làm ô soạn dư 1.078 px, sau sửa ô soạn dư 0 px. Phần nhập được kiểm trong tab, không cần gửi form.
- Link đã thu hồi hoặc hết hạn dùng thông báo gọn và đường về trang chủ. Khi lần kiểm trạng thái trả HTTP 410 trong lúc người nhận đang soạn, ứng dụng đóng form và dỡ player. Kiểm riêng link đã thu hồi từ đầu và việc phát lại 410 trong tab đang mở link còn hiệu lực. Bản nháp nằm trong bộ nhớ của lần mở thiệp.

## Bằng chứng và cách chạy hồi quy

Ma trận link thật gồm Make a Wish, Garden Tea, thiệp demo và link thu hồi ở 320×568, 360×640, 390×844, 393×852, 412×915, 568×320, 844×390. Dùng browser context riêng cho mỗi link và cỡ, thêm xoay trong cùng tab và trạng thái focus 390×490. Đo document và panel theo cả hai trục, vị trí sau vuốt, clipping bởi tổ tiên, tâm/nhãn/mép nút và cảnh thực sau thao tác. Lưu ảnh viewport và JSON với tên fixture thay cho slug.

| Bài kiểm | Nội dung |
|---|---|
| [Player cô lập](../tests/browser/card-page-fit.mjs) | Dựng section tối giản và kiểm các cảnh của thư viện cùng tài liệu tương lai. |
| [Trang nhận thật](../tests/browser/recipient-public-fit.mjs) | Qua header và shell công khai, so sánh thiệp có/không có screen-fit. |
| [Điểm chạm mở quà](../tests/browser/open-gift-hit-test.mjs) | Ghi hit-test, đích pointerdown thật, số lần click và chuyển cảnh. |
| [Bước sự kiện](../tests/browser/recipient-event-step.mjs) | Mở, quay lại, lịch, địa điểm dài và trạng thái RSVP. Tách link thật khỏi dữ liệu mô phỏng trong tab. |
| [Bước soạn và thu hồi](../tests/browser/recipient-reply-step.mjs) | Form thật, vùng chọn/caret, giới hạn ký tự, từ chối quyền gửi và hai đường 410. |
| [Ảnh PNG khi tải lần đầu](../tests/browser/published-cover-fonts.mjs) | Kiểm màu chữ trong vùng tiêu đề và so sánh pixel giữa hai lần xuất. Bộ xuất chờ sự kiện load và giải mã ảnh SVG trước khi vẽ lên canvas. |

Dùng bộ đo trên cổng ứng dụng đã xác minh, với fixture đã phát hành và các yêu cầu ghi bị chặn. Smoke QR giải mã tệp tải về rồi mở lại đúng link ở phiên khách mới. Kiểm tải PNG cả trong phiên mới và khi font đã được tải. Một tệp có đuôi PNG và kích thước đúng vẫn có thể thiếu tiêu đề.

Các số đo trên lấy từ Edge mobile emulation. Khoảng cách giữa các nút, kịch bản nút nhỏ trong tranh, khả năng đọc trên điện thoại thật, Safari iOS, Chrome Android, Zalo in-app, notch/safe area, bàn phím hệ điều hành và screen reader cần được đánh giá theo thiết bị.

### Lượt bàn giao ngày 30/11/2026

Trên build `9d0b6c1dadc2` ở 4110, cả 28 tổ hợp link/kích thước đạt. Bộ đo chụp 196 trạng thái viewport và thực hiện 105 lần chuyển hoặc mở lại cảnh. Các nút điều khiển đang hoạt động được đo trong ma trận có cạnh ngắn nhất từ 44 CSS px. Ở bước lời nhắn bí mật, chữ được đọc đến phần cuối, ghép lại khớp nội dung đã phát hành. Bản nháp 1.000 ký tự giữ nguyên sau xoay máy và quay lại cảnh.

QR tải về giải mã đúng link và mở được trong phiên khách mới. Sau sửa đồng bộ tải ảnh, PNG 780×1688 trong phiên mới và PNG tải lần hai đều đủ tiêu đề, vùng chữ trùng từng pixel. Hai thao tác chia sẻ này dùng giao diện chủ thiệp thật với phản hồi API chủ thiệp mô phỏng trong tab. Các ca trên link nhận dùng dịch vụ local và snapshot đã phát hành. Lượt kiểm không gửi RSVP hoặc lời đáp.
