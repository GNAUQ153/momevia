# Gói thiệp

Gói thiệp là khoản trả một lần cho **một thiệp** (một bản thiết kế). Gói mở các tính năng mà Admin khóa và cho phép nhập danh sách người nhận. Mọi thiệp được gửi từ bản thiết kế đó dùng chung số chỗ người nhận đã mua.

## Giá mặc định

| Nội dung | Mặc định | Admin đổi được |
| --- | --- | --- |
| Gói cơ bản | 19.000đ cho 20 người nhận | Có |
| Thêm người | 9.000đ cho mỗi 10 người (từ người thứ 21) | Có |
| Người nhận tự điền tên, không mua gói | Tối đa 5 người | Có (0–100) |
| Trần mỗi thiệp | 1.000 người nhận, tối đa 100 lần thêm trong một đơn | Không |

Ví dụ: 30 người là 28.000đ, 50 người là 46.000đ, 100 người là 91.000đ.

## Flash Sale

Trong **Quản trị → Kinh doanh → Gói thiệp & Flash Sale**, bật thu phí và kiểm tra kênh thanh toán trước khi chạy. Nhập tên, giá gói và giá thêm người. Có thể nhập tỷ lệ giảm giá gói để tính giá gần nhất theo bước 1.000đ. Xem lại số tiền và tỷ lệ thực tế trước khi lưu. Nếu chỉ giảm giá mua thêm, giữ nguyên giá gói.

Giờ nhập theo máy Admin. Để trống thời điểm bắt đầu để chạy ngay. Mặc định giờ kết thúc cách lúc mở biểu mẫu khoảng 3 giờ. Các nút 1, 3, 6 và 24 giờ tính từ giờ bắt đầu đã chọn hoặc thời điểm hiện tại nếu đợt đã chạy. Mỗi đợt dài tối đa 92 ngày. Hai đợt không được trùng giờ. Khi đợt đã bắt đầu, chỉ đổi tên, đổi giờ kết thúc hoặc kết thúc ngay.

Trang chủ, Khám phá và Studio hiển thị giá, số người và số tiền tiết kiệm. Hệ thống hẹn giờ theo mốc máy chủ và kiểm tra lại thay đổi ngoài lịch khoảng 15–17 giây một lần khi trang đang hiển thị. Giá được kiểm tra lại lúc tạo đơn. Khi giá đổi, người mua cần xác nhận lại.

Khi thống kê hành trình được bật trên MySQL, thẻ sale hiển thị số phiên thấy ít nhất một nửa banner, nhấn banner và mở báo giá ưu đãi trong 30 ngày gần nhất. Mỗi loại tương tác chỉ được tính một lần mỗi phiên cho từng đợt. Tỷ lệ nhấn banner và tỷ lệ thanh toán đơn là hai chỉ số riêng. Số liệu doanh thu loại đơn thử và cấp thủ công.

## Tính năng bị khóa

- **Sticker**: Admin chọn từng sticker trong `/admin/card-plan`.
- **Hiệu ứng mở thiệp** do Admin chọn. Hiệu ứng nền cùng tên vẫn miễn phí.
- **Nhạc nền**: một công tắc. Công tắc này gồm nhạc nền, đĩa nhạc và khối nhạc trong trang chi tiết.
- **Nhập danh sách người nhận** (Excel/CSV): luôn cần gói.

Người gửi vẫn chọn và xem thử mọi thứ khi thiết kế. Những mục thuộc gói mang nhãn **Gói**. Gói chỉ được yêu cầu khi người gửi bấm **Gửi thiệp**.

Có ba cách điền tên người nhận:

- **Một người**: miễn phí.
- **Người nhận tự điền**: miễn phí cho 5 người đầu. Sau đó cần gói.
- **Nhập danh sách**: cần gói đủ chỗ cho cả danh sách.

## Khi nào khóa có hiệu lực

Khi Admin bật **Thu phí Gói thiệp**, hệ thống kiểm tra sổ lượt của thiết kế mỗi lần gửi. Trong lúc payOS gián đoạn, người gửi vẫn có thể dùng lượt đã mua, gửi bằng tính năng miễn phí hoặc lưu bản nháp. Tính năng trả phí vẫn cần đủ quyền và đủ lượt.

Máy chủ tạm dừng mua gói và mua thêm lượt khi phát hiện thiếu cấu hình, lỗi tạo link hoặc lỗi kết nối, xác thực hay dịch vụ lúc hỏi trạng thái. Thời điểm phát hiện có thể trùng với yêu cầu tạo link đầu tiên gặp lỗi. Hệ thống giữ mã đơn của yêu cầu đó để khách và Admin theo dõi. Trạng thái tạm dừng lưu trong cơ sở dữ liệu và áp dụng cho các phiên ứng dụng cùng dùng kho.

Trên `/admin/card-plan`, Admin xem nguyên nhân, kiểm tra payOS và chọn **Đã kiểm tra payOS · Mở lại mua mới** sau khi khôi phục cấu hình. Đơn cũ vẫn nhận webhook hợp lệ và có thể được đối soát trong **Đơn Gói thiệp**. Nếu thiếu khóa xác thực, khôi phục khóa trước khi hỏi lại cổng. Công tắc **Thu phí Gói thiệp** dành cho quyết định chủ động áp dụng hoặc bỏ tính phí.

Trước khi phát hành bản này, áp dụng migration đến `038_card_plan_unpaid_closure` bằng `npm run db:migrate`. Khi thiếu bảng ngân sách payOS, migration 037 hoặc 038, hệ thống tạm dừng mua và Admin thấy phiên bản cần áp dụng. Quyền đã mua và webhook cho đơn cũ vẫn hoạt động.

Tạo link và tra trạng thái của Gói thiệp và thanh toán mẫu dùng chung ngân sách theo `PAYOS_CLIENT_ID` trong MySQL. Mọi tiến trình dùng cùng cơ sở dữ liệu và cùng giá trị `PAYOS_MERCHANT_REQUESTS_PER_SECOND` (mặc định 32, cho phép 1–100). Chọn mức theo hạn mức của tài khoản và phần lưu lượng dành cho ứng dụng. Nếu chỉ đầy ngân sách nội bộ, người gửi tiếp tục thấy trạng thái đơn đã lưu. Khi payOS trả HTTP 429, hệ thống dùng `Retry-After` hoặc chờ 10 giây nếu thiếu thời hạn hợp lệ. Webhook vẫn xác nhận đơn trong lúc chờ.

## Cấu hình payOS (Railway)

Nhóm tự nhập các khóa trên Railway. Không gửi khóa qua chat hoặc lưu vào repo.

```
PAYMENT_ENABLED=true
PAYMENT_ENV=production
PAYMENT_LIVE_ENABLED=true
PAYOS_CLIENT_ID=...
PAYOS_API_KEY=...
PAYOS_CHECKSUM_KEY=...
PAYOS_MERCHANT_REQUESTS_PER_SECOND=32
PUBLIC_BASE_URL=https://momevia.io.vn
IDENTITY_STORAGE=mysql
DESIGNS_STORAGE=mysql
```

Trong trang quản lý payOS, đặt Webhook URL là `https://momevia.io.vn/api/checkout/payments/webhooks/payos`. Trang `/admin/card-plan` cũng hiển thị địa chỉ này, kèm nút sao chép.

## Luồng thanh toán

1. Người gửi bấm **Gửi thiệp**. Nếu thiệp dùng mục thuộc gói, hộp **Mở khóa Gói thiệp** hiện danh sách mục đang dùng, số người nhận (nút −/+) và tổng tiền. Giá và lượt thuộc cùng một phiên bản báo giá. Nếu Admin sửa cấu hình trước khi tạo đơn, hộp thoại hiện báo giá mới để người gửi xác nhận lại.
2. Người gửi được chuyển sang payOS. Khi quay về `/studio/card-plan/<mã đơn>`, trang tự hỏi máy chủ trạng thái đơn. Máy chủ đối soát với payOS, nên trạng thái không phụ thuộc vào tham số trên URL.
3. Khi đơn đã thanh toán, nút **Tiếp tục gửi thiệp** quay lại thiệp và gửi tiếp.
4. Trong **Studio › Đơn Gói thiệp**, người gửi có thể tìm mã đơn và mở lại trang kết quả sau khi đóng tab hoặc mất mạng.
5. Muốn thêm người nhận sau khi đã gửi, vào Studio › Thiệp đã gửi rồi chọn **Thêm người nhận**.

Một số trường hợp đặc biệt:

- Mỗi lần mở hộp thoại có một mã thao tác riêng, nên bấm thanh toán nhiều lần không tạo thêm đơn.
- Hai tab mua cùng gói sẽ theo dõi cùng mã đơn ngay cả khi link chưa được lưu. Khi kết quả chưa rõ, giữ mã đơn và kiểm tra lại trên trang kết quả.
- Khi payOS xác nhận link hết hạn hoặc đã hủy, số tiền nhận bằng 0 và danh sách giao dịch trống, hệ thống đóng đơn ở trạng thái `closed_unpaid`. Người gửi có thể mua lại bằng báo giá mới. Yêu cầu gửi lại với cùng mã thao tác vẫn trả về đơn ban đầu.
- Khoản đến sau khi đơn đã đóng được lưu tham chiếu để Admin đối soát. Khoản này và khoản vượt trần xuất hiện trong số dư tiền đã nhận chờ xử lý trên bảng điều khiển. Hoàn một phần hoặc toàn bộ làm giảm số dư tương ứng. Lịch sử của người mua hiển thị số tiền đã hoàn.
- Khách mở trang kết quả của đơn có tiền đã xác nhận, ghi lý do và gửi yêu cầu hoàn. Admin xét từng hồ sơ trong **Đơn Gói thiệp**. Nếu thực hiện hoàn qua merchant, đối chiếu mã giao dịch hoàn và số tiền trước khi ghi nhận vào hồ sơ. Admin chọn số lượt chưa dùng cần thu hồi. CSV ghi tiền thu gốc và tiền hoàn riêng.

## Việc của Admin

- **Đơn gói thiệp** (`/admin/plan-orders`): lọc *Chờ thanh toán / Đã thanh toán / Cần xem lại / Đã hủy*. Nút **Đối soát** hỏi lại payOS cho đơn chưa thanh toán; mỗi đơn hỏi được một lần trong 8 giây. **Xuất CSV** xuất theo bộ lọc hiện tại, tối đa 1.000 dòng.
- **Lịch sử đối soát** trên từng đơn payOS hiển thị nguồn yêu cầu, thời điểm và kết quả của các lần hỏi gần nhất. Khi kết nối lỗi, khách có thể tiếp tục theo dõi đơn cũ. Nếu merchant trả kết quả chưa rõ, Admin có thể tra cứu mã đơn và xem lại khi hết thời gian chờ.
- **Cấp gói thủ công**: dùng khi hỗ trợ khách hoặc bù cho sự cố. Nhập mã thiết kế, số người và lý do. Lượt cấp được ghi vào nhật ký quản trị và không tính vào doanh thu.
- **Thiệp đã gửi** (`/admin/gifts`): xem mức dùng gói của từng thiệp, chặn hoặc mở lại link kèm lý do.
- Mọi lần lưu cài đặt cần chọn lý do và được ghi vào **Nhật ký quản trị**. Nếu hai Admin cùng sửa, người lưu sau được yêu cầu tải lại.

## Thử trên máy

Chạy server ở chế độ không phải production và đặt `CARD_PLAN_DEMO_PAYMENT=true` để dùng thanh toán thử. Thanh toán thử mở khóa ngay, không trừ tiền thật và được gắn nhãn *thử* trong danh sách đơn. Biến này bị bỏ qua trong môi trường production và trên Railway.

[Bảng đánh giá 30 tiêu chí thanh toán Gói thiệp](CARD_PLAN_QA.md)
