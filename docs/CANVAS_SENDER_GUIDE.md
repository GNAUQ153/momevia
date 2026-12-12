# Thiết kế và gửi quà trên web

Canvas hỗ trợ lưu MySQL, gồm toàn bộ nội dung/bố cục element và cấu hình effect, animation, chuyển cảnh, tốc độ, độ trễ, mật độ, lặp. Quà đã xuất bản giữ snapshot riêng. Ảnh được lưu thành tệp bất biến, DB giữ metadata và các tham chiếu; sao lưu cần cả DB và thư mục ảnh. Triển khai MySQL cần migration 013 (bao gồm định dạng chính xác ở 012) và chuyển dữ liệu bằng importer canvas; xem [hướng dẫn demo](DEMO_WEB.md#hồ-sơ-đã-chuyển-mysql).

## Sender

### Thư viện mẫu

Thư viện canvas cũ trên MySQL (`canvas_library_items`, `canvas_library_history`, migration 013) và màn hình `/admin/library` đã ngừng dùng; migration 042 xoá hai bảng này. Mẫu và bộ thiết kế mới do kho Studio quản lý (`studio_catalog_items`, `studio_catalog_versions`, migration 027).

### Thao tác gửi

1. Chọn **Dùng mẫu** để điền các trường mẫu hỗ trợ. Chọn **Chỉnh bố cục** để mở editor. Studio nhớ chế độ gần nhất theo tài khoản và nháp. **Tự thiết kế** hiển thị hình của ba bố cục khởi đầu gồm Trang trống, Phong bì và lời chúc, Hộp quà sinh nhật.
2. Điền tên hai bên và lời chúc. Mẫu có khung ảnh cho thay PNG/JPEG/WebP tới 2 MiB. Vùng khóa lấy từ phiên bản đã duyệt.
3. Bấm **Lưu nháp** hoặc chờ **Đã lưu · rN**. **Xem như người nhận** mở player xem thử với hồi đáp mô phỏng.
4. Bấm **Gửi** và chọn riêng quyền mở, gửi hồi đáp và đọc hồi đáp. Có thể tắt hồi đáp. Nếu mẫu có giá, app giữ nháp qua checkout và Sender chọn xuất bản khi quay lại. Thiệp trống cần chèn lời chúc hoặc ảnh vào một cảnh trước khi gửi.
5. Sao chép link, chia sẻ qua thiết bị nếu có hoặc tải QR. Nếu clipboard bị từ chối, sao chép thủ công từ ô được chọn. URL chia sẻ lấy từ `PUBLIC_BASE_URL`.
6. Studio hiển thị thời hạn, trạng thái quà và bộ lọc **Chưa đọc** trong hộp thư. **Tặng người khác từ bố cục này** tạo nháp sạch, dùng đúng phiên bản nguồn khi còn quyền. **Lưu trữ bản nháp** cất nháp. **Ngừng chia sẻ món quà** thu hồi quyền mở link, ảnh và hồi đáp công khai.

Link mời cấp quyền cho người giữ link. Người nhận hồi đáp theo quyền đã chọn khi gửi. Quà legacy giữ quyền ban đầu đến khi hết hạn hoặc bị thu hồi. Quà đã gửi giữ bản chụp và ảnh từ thời điểm xuất bản.

### Trà chiều vườn xuân - Garden Tea

Trong **Thêm → Nhóm khối → Vườn trà Garden Tea** có 13 khối: cành lá có gân, hoa nhiều lớp, góc hoa màu nước, tách trà có hơi ấm, khay trà đôi, khung ảnh vòm, thẻ lịch, giấy thư hoa ép, cánh hoa bay, nét hoa phân cách, cửa mở đôi, RSVP và vé cào. Khối nhiều lớp được nhóm khi chèn; bạn có thể sửa từng lớp và chỉnh chu kỳ, biên độ hoặc tắt chuyển động ở bảng thuộc tính. RSVP cần mẫu thiệp mời có thông tin sự kiện. Khối cửa mở đôi cho phép chọn hành động/cảnh đích bằng bảng thuộc tính như phong bì thông thường.

Trang giới thiệu ưu tiên tiêu đề và lời mời. Ảnh tùy chọn dùng **Khi chưa có ảnh → Ẩn và thu gọn cả khối ảnh**: bản xem ẩn ảnh cùng các lớp chung nhóm và thu khoảng trống trong nội dung; khung thiệp và hàng điều hướng giữ nguyên kích thước. Thêm ảnh khôi phục vị trí gốc. Trình chỉnh sửa vẫn hiện ô ảnh để chọn và thay ảnh. Bạn có thể chọn **Kiểu nút → Nút chữ nhẹ** cho hành động phụ. Hoa lá ở các trang đọc chuyển động một lượt rồi dừng; nút mở cửa và tương tác vẫn có hiệu ứng khi chạm.

Tám trang nội dung dùng chung hàng nút quay lại/đọc tiếp. **Vị trí nút → Cố định cuối thiệp** giữ nút ở cùng vị trí, cỡ chữ và kích thước khi chuyển cảnh. Bản xem trước và thiệp gửi tự vừa phần màn hình còn lại sau các điều khiển; nội dung và RSVP không tạo thanh cuộn trong thiệp hoặc đẩy hàng nút ra ngoài. Lời chúc dài có nút đọc từng phần, giữ đủ nội dung và phần đang đọc khi đổi ngôn ngữ. Chọn **Trong nội dung** nếu cần đặt một nút tự do trên Canvas.

**Bo góc** của nút có thể chỉnh trong bảng thuộc tính; mặc định điều khiển dùng 12 px và các khối nội dung dùng 20 px. Cỡ chữ bạn nhập là cỡ thiết kế gốc; xem trước và link gửi đi dùng cùng cách co giãn theo khung thực tế. Các lưới và RSVP tự đổi bố cục theo không gian hiện có.

Chọn cảnh rồi mở **Hiệu ứng → Khi vào cảnh** để dùng **Trượt giấy dịu** hoặc **Lật giấy mềm**. Hai hiệu ứng đảo hướng khi quay lại; ở các cảnh có hàng nút cố định, phần nội dung chuyển động trong khi hàng nút đứng yên. Trong xem trước, bộ chọn **Các cảnh của món quà** cho phép nhảy trực tiếp đến cảnh cần xem mà không phải cuộn ngang dải nút.

Mẫu gồm chín cảnh và giữ các lớp chữ, ảnh, màu sắc, cánh cửa và hoa lá có thể chỉnh sửa. Bìa dùng cành lá có gân, hoa nhỏ, mặt cửa có chiều sâu và dấu mở nổi. Dấu nhả trước rồi hai cánh cửa mở cùng hoa lá; trang tiếp theo được dựng sẵn phía dưới để chuyển cảnh liền mạch. Chọn **Dùng mẫu** để nhập tên người gửi, lời mời, ngày giờ, múi giờ, địa điểm và ảnh tùy chọn; chọn **Chỉnh bố cục** để sửa tiêu đề, chương trình, trang phục hoặc lời nhắn bí mật. Không có ghi âm/video giả trong thiệp.

Mẫu mới bắt đầu ở chế độ **Người nhận tự điền tên** để mỗi người có một lượt nhận và RSVP riêng. Có thể đổi sang **Tải danh sách**. Nếu đổi sang **Điền tên trước**, RSVP theo lượt nhận không khả dụng. Khi gửi, bật quyền hồi đáp phù hợp. Cảnh RSVP nhận lựa chọn tham dự, tổng số người (gồm người xác nhận, từ 1–5) và lời nhắn tối đa 140 ký tự. Studio hiển thị các dữ liệu này theo từng người nhận. Xem thử chỉ mô phỏng RSVP, không ghi phản hồi thật. Form RSVP có hình tách trà và cành lá, bộ tăng/giảm số người, lựa chọn màu riêng cho từng câu trả lời và chuyển động nhỏ khi xác nhận. Các hiệu ứng trang trí dừng khi tắt chuyển động hoặc thiết bị bật giảm chuyển động. Chiều cao form đi theo nội dung, không giữ vùng trắng trống cố định.

Khung xem thích nghi liên tục theo cả chiều rộng và chiều cao màn hình, giữ kích thước chữ/nút có thể đọc và thao tác. Màn hình thấp hoặc nội dung dài cuộn dọc; không phóng thiệp theo toàn bộ chiều rộng của một cửa sổ cao/hẹp.

Ngày giờ trên thiệp, đồng hồ đếm ngược và tệp lịch dùng cùng thời điểm sự kiện. Thiệp đã gửi vẫn mở được khi sự kiện đã qua; đếm ngược hiện lời kết, RSVP đóng và giữ câu trả lời đã lưu. Sửa nháp sau khi gửi không đổi snapshot của quà đã xuất bản.

Vé cào của Garden Tea có nét cào liên tục. Element tự tính diện tích đã cào; khi vượt 90% và người xem thả tay, phần phủ còn lại tự biến mất. Không có thanh phần trăm hoặc câu hướng dẫn về ngưỡng trên giao diện. Nút **Mở ngay** hỗ trợ người dùng bàn phím và biến mất khi đã mở. Các vé cào cũ không đổi hành vi.

### Tớ đoán cậu sẽ chọn…

Trong thư viện, tìm **Tớ đoán** và chọn mẫu sinh nhật miễn phí của Momevia Originals. **Dùng mẫu** mở nháp trống có câu hỏi, hai lựa chọn, một dự đoán A/B, lý do và lời kết riêng cho từng lựa chọn. Có thể lưu khi đang viết dở. Khi gửi, điền đủ nội dung và giữ hai lựa chọn khác nhau. Đổi nhãn lựa chọn không đổi mã dự đoán. Người nhận chọn rồi mới thấy dự đoán; lời kết theo điều người nhận chọn. **Chơi lại** hoặc tải lại giữ nguyên dự đoán đã gửi. [Demo sinh nhật và kịch bản quay](TO_DOAN_CAU_SE_CHON_BAN_DAU.md).

### Chỉnh bố cục

- Vào **Thêm** để chọn trong 100 thẻ. Chọn **Tất cả** hoặc một trong bảy nhóm, rồi tìm bằng từ có dấu hoặc không dấu. Ví dụ, “con dau” tìm được Con dấu sáp và “anh ghep” tìm được Ảnh ghép một lớn hai nhỏ. Hình thu nhỏ hiển thị các lớp sẽ được chèn. [Danh mục 100 thẻ](CANVAS_100_ELEMENTS_PLAN.md#2-danh-mục-đích)
- Khối có nhiều lớp được nhóm ngay khi thêm vào thiệp. Kéo từ bất kỳ thành phần nào để di chuyển cả khối. Tay nắm ở góc đổi kích thước cả nhóm theo tỷ lệ. Chọn trực tiếp từng ảnh hoặc dòng chữ để sửa nội dung. Với các lớp rời đã chèn trước đây, giữ Shift khi chọn từng lớp trên thiệp hoặc trong bảng **Lớp**, rồi bấm **Nhóm các lớp đã chọn**. Fabric Studio giữ cố định vị trí từng thành phần khi sửa nội dung. Để di chuyển hoặc xoay cả nhóm, dùng canvas chính.
- Chọn một lớp trên thiệp hoặc từ **Lớp**. Với chữ, dùng **Sửa trên thiệp**, nhấp đúp vào chữ, hoặc nhấn Enter khi vùng thiệp có focus. Ctrl+Enter xác nhận, Escape hủy. Chữ liên kết dùng chung tên hoặc lời chúc trong các cảnh. Bảng **Chỉnh** có mẫu font, cỡ, màu, căn chữ, giãn dòng và độ mờ. Tọa độ, rộng, cao, xoay và căn vị trí phần tử nằm trong **Vị trí và kích thước**.
- Với ảnh, chọn **Thay ảnh**, **Lấp khung** hoặc **Vừa ảnh**, rồi kéo điểm lấy nét hoặc nhập phần trăm ngang và dọc. **Đặt lại crop** đưa điểm nét về giữa. Mô tả ảnh tối đa 240 ký tự. Chọn **Ảnh trang trí** nếu ảnh không cần đọc mô tả. Chọn từng lớp ảnh trong dải phim, bưu thiếp hay ảnh ghép để sửa riêng. Album vuốt cần ít nhất một ảnh và thanh so sánh cần đủ hai ảnh. Mỗi ô có mô tả và chú thích riêng.
- Với **Hai cửa chọn câu chuyện**, đặt một cảnh đích riêng cho mỗi cửa. Với **Đồng hồ đếm ngược**, chọn múi giờ và nhập ngày giờ theo múi giờ đó. Quà hiện lời chúc khi đến giờ. Nút **Mở ngay** trên vé cào và **Trước/Sau** trong album cũng dùng được bằng bàn phím.
- Chọn một lớp để mở **Kiểu bề mặt**, **Khi xuất hiện**, **Nhấn mạnh** và **Khi kích hoạt** theo loại lớp. Chọn cảnh để chỉnh **Khi vào cảnh** và **Không khí**. **Xem thử** phát hiệu ứng đang chỉnh. Chọn **Tắt** hoặc **Bỏ hiệu ứng** để bỏ thiết lập. Người nhận có thể tắt chuyển động cho phiên xem.
- **Cảnh** có hình thu nhỏ và menu để nhân bản, đổi thứ tự, đặt cảnh mở đầu hoặc xóa. Nút chuyển cảnh cần chọn **Cảnh đích** theo tên và hình thu nhỏ. Đổi thứ tự lớp thay đổi lớp nào nằm trước trên thiệp. Trình tự đọc và Tab theo thứ tự nội dung.
- Trên điện thoại, dùng **Thêm**, **Lớp**, **Chỉnh** và **Cảnh** ở thanh dưới. Nút đóng hoặc Escape trả focus về nút mở bảng. Mỗi lần chèn cụm, kéo phần tử hoặc kéo điểm nét là một bước hoàn tác.

## Creator và Admin

Creator vào **Mẫu của tôi** để tạo, mở, nhân bản và xem thử nháp. Khi gửi duyệt, chọn vùng chữ, khung ảnh, cảnh dùng làm bìa và ghi nguồn/quyền phân phối ảnh demo. Với lớp tên đang hiển thị, mở trường tên để Sender nhập hoặc đổi lớp đó thành chữ cố định trung tính. Lần gửi tiếp theo nạp cấu hình gần nhất, yêu cầu xác nhận nguồn ảnh mới và hiển thị thay đổi cho Creator lẫn Admin.

Ảnh đại diện, chi tiết, preview và nút dùng mẫu trỏ cùng phiên bản đã duyệt. Rút mẫu hoặc mất vai trò Creator dừng lượt dùng mới. Nháp Sender đã bắt đầu giữ quyền theo nguồn, và quà đã gửi giữ snapshot. [Thử các trạng thái bằng web demo](DEMO_WEB.md)

## Khi lưu bị gián đoạn

| Hiện tượng | Cách xử lý |
| --- | --- |
| Đang lưu | Chờ ACK khi chuẩn bị checkout hoặc xuất bản |
| Mất mạng | Mở lại bằng đúng tài khoản và chọn khôi phục bản cục bộ rồi thử lưu lại |
| Xung đột revision | Xem bản server trước khi chọn dùng bản server hay giữ bản chỉnh cục bộ |
| Ảnh lỗi | Dùng ảnh trước hoặc chọn tệp hợp lệ để thay |
| Checkout đang xác nhận | Kiểm trạng thái/biên nhận ở trang kết quả rồi quay lại đúng nháp |

[Cờ canvas, sao lưu và cập nhật ứng dụng](OPERATIONS.md)
