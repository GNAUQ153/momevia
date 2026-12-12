# Đo hành trình MVP

Tự động đo các mốc tạo nháp, công bố và tương tác của người nhận trên ứng dụng một tiến trình. Dùng kết quả để tìm bước có nhiều lượt dừng. Người quản trị chọn kỳ pilot và tiêu chí thành công kinh doanh riêng.

## Đơn vị và công thức

Mỗi tỷ lệ trả về số đạt, mẫu số và thương số từ 0 đến 1. Mẫu số bằng 0 trả tỷ lệ `null`. Cửa sổ UTC lấy cả điểm đầu và loại điểm cuối. Cả đơn vị vào nhóm và mốc kết quả phải nằm trong kỳ. Một nháp tạo trước kỳ có thể đóng góp cho số quà công bố trong kỳ, nhưng không thuộc mẫu số nháp mới. Báo cáo có tổng và ba nhóm `greeting`, `invitation`, `unspecified`. Phân loại từ mẫu hệ thống hoặc thông tin lời mời trong thiết kế. Lượt ghé chung chưa chọn thiệp thuộc nhóm chưa xác định.

| Chỉ số | Mẫu số | Tử số hoặc giá trị |
| --- | --- | --- |
| Lượt tạo thiệp | Mã thiệp riêng biệt có sự kiện `card_started` trong kỳ | Khi khách đăng nhập để lưu, máy chủ dùng lại mã lượt tạo ban đầu. Thử lại cùng mã chỉ tính một lần. |
| Truy cập → chỉnh (Tổng) | Mã phiên riêng biệt có sự kiện `visit` trong kỳ, gồm cả phiên ghé rồi rời | Trong các phiên đó, số phiên có ít nhất một `trial_edited` hoặc `edit_started` trong cùng kỳ |
| Trial → nháp | Mã trial đã sửa | Trial có máy chủ xác nhận tạo nháp từ cùng mã mutation sau đăng nhập |
| Nháp → chỉnh/lưu/hoàn thành | Nháp Sender mới | Sửa nội dung, lưu thành công, hoặc vượt kiểm tra nội dung khi yêu cầu preflight. Thiếu riêng quyền Premium vẫn đủ tiêu chí nội dung |
| Nháp → xuất bản | Nháp Sender mới | Ít nhất một quà công bố từ nháp. Thời gian dùng trung vị từ tạo nháp đến lần công bố đầu |
| Xuất bản → mở tương tác | Quà công bố | Có ít nhất một phiên người nhận thao tác thật |
| Mở → phản hồi | Cặp quà và phiên đã tương tác | Cặp có reply hoặc RSVP được lưu từ lần mở trở đi. Hai tỷ lệ thành phần dùng cùng mẫu số |
| Copy, mở chia sẻ, chia sẻ hoàn tất, tải PNG | Quà công bố | Quà có thao tác tương ứng. Hoàn tất là hệ điều hành trả thành công. Tải là trình duyệt phát lệnh tải sau khi kết xuất được ảnh. Các thao tác này không xác nhận người nhận đã nhận thiệp |
| Thanh toán đã xác minh | Đếm đơn riêng theo môi trường | Sau khi giao dịch commit, đối chiếu trạng thái, phạm vi, số tiền và tham chiếu qua receipt cùng intent. Chỉ lưu mốc và mã đơn đã biến đổi. Không thu giá trị tiền vào bảng hành trình |

Trình duyệt sinh mã phiên ngẫu nhiên trong tab, xoay sau 30 phút không hoạt động. Hai khách dùng chung một trình duyệt/tab trong khoảng này có thể dùng chung mã. Tải lại không đổi phiên. Mất storage có thể bắt đầu phiên khác. Dữ liệu đã xác nhận không được diễn giải thành số người duy nhất.

### Phạm vi của tỷ lệ truy cập → chỉnh

Lượt ghé được ghi trước khi biết khách sẽ chọn loại thiệp nào. Loại thiệp gắn với sự kiện chỉnh tại thời điểm chỉnh. Một phiên ghé rồi chỉnh cả thiệp chúc mừng và thiệp mời vẫn chỉ đóng góp **1/1** vào Tổng. Nếu một phiên khác ghé rồi rời trong cùng kỳ, Tổng là **1/2 (50%)**. Quy tắc này áp dụng cả khi đọc lại dữ liệu đã thu.

| Trường hợp | Giá trị API | Nội dung Admin |
| --- | --- | --- |
| Tổng, có lượt ghé nhưng chưa có phiên chỉnh | `overall.visitToEdit` có tử số 0, mẫu số dương, `rate: 0` | Hiện số đếm và 0% |
| Tổng, không có lượt ghé trong kỳ | `{numerator: 0, denominator: 0, rate: null}` | Chưa có mẫu số |
| Lọc `greeting`, `invitation` hoặc `unspecified` | `byCardType[loại].visitToEdit` trả `{scope: "overall_only", numerator: null, denominator: null, rate: null}` | Chỉ tính ở mức tổng. Lượt ghé trang chưa ghi loại thiệp. |

Các chỉ số như **nháp → chỉnh** vẫn dùng mẫu số của chính loại đang lọc. Trường `visits` trong nhóm đếm các mã phiên ghé riêng biệt theo nhãn lúc ghi. Lượt ghé chung mang nhãn `unspecified`. Báo cáo giữ nhãn đã ghi kể cả khi khách chỉnh nhiều loại thiệp trong một phiên.

## Nguồn và chống trùng

Endpoint thống kê chờ kết quả ghi cho sự kiện hợp lệ. Khi thu thập tắt, endpoint trả header `X-Momevia-Journey: disabled` và trình duyệt dừng gửi trong trang hiện tại. Nếu bị giới hạn (429), hàng đợi đầy hoặc ghi lỗi (503), trình duyệt thử lại tối đa hai lần theo `Retry-After`, giữ nguyên mã sự kiện và phiên. Mỗi tiến trình giới hạn 600 yêu cầu mỗi phút và tối đa 60 theo phiên. Đóng trang sớm có thể làm mất lần thử lại. Số lần ghi lỗi hoặc bị bỏ trong báo cáo có thể gồm cả lần gửi được khôi phục sau đó. Không dùng số này để cộng bù lượt tạo thiệp.

Một phiên chỉ được tính một lần khi sửa cùng một nháp hoặc bản dùng thử. Hai phiên chỉnh cùng một nháp có thể đóng góp hai lượt vào tỷ lệ truy cập → chỉnh. Mẫu số của tỷ lệ nháp → chỉnh vẫn tính một nháp. Với dữ liệu cũ, báo cáo chỉ tính được các phiên chỉnh mà hệ thống đã ghi lại.

Trình duyệt phát truy cập, sửa có thay đổi, thao tác chia sẻ/tải và tương tác trong trang người nhận. Endpoint dành cho client nhận đúng danh sách trường và kiểm quyền sở hữu khi có ID nháp/quà của Sender. Endpoint mở thiệp kiểm quyền đọc hiện tại, token người nhận nếu cần, loại chủ quà đã đăng nhập và yêu cầu có nguồn trình duyệt cùng origin. Trình phát chỉ ghi tương tác từ thao tác trình duyệt tin cậy. Trình thu loại WebDriver; GET, preview, bot tải trang và nguồn thiếu Fetch Metadata không sinh lượt mở. Một client chủ ý giả dạng trình duyệt vẫn có thể làm sai tín hiệu tự khai.

Máy chủ phát nháp đã tạo/lưu, preflight hoàn thành, công bố, reply/RSVP đã lưu và settlement đã đối chiếu. Nhập thay bởi chủ quà dùng luồng riêng. Một trial giữ mã qua đăng nhập và liên kết khi mã ở header khớp dữ liệu trial của thao tác tạo nháp đã xác nhận. Khóa lưu của tài khoản có thể khác mã trial. Retry cùng nháp, quà, reply, bản cập nhật RSVP hoặc đơn thanh toán dùng khóa chống trùng tại nơi lưu. Mở lại cùng quà/phiên chỉ tính một. Tải mẫu lên và duyệt phiên bản thuộc công cụ pilot cũ.

## Quyền truy cập, lưu trữ và vận hành

Sau khi được duyệt áp migration `022_mvp_journey` vào schema local hiện hữu, đặt `MVP_JOURNEY_STORAGE=mysql` và `MVP_JOURNEY_ENABLED=true` trên cấu hình Canvas/MySQL đồng nhất. Mặc định tắt. Đổi cấu hình có hiệu lực khi tiến trình được khởi động lại theo quy trình vận hành.

Admin mở mục **Hành trình tạo và nhận thiệp** trong trang Kiểm duyệt, chọn 1, 7 hoặc 30 ngày gần nhất và loại thiệp. Thời gian hiển thị theo UTC. Phiên đăng nhập hiện hành xác thực quyền đọc `GET /api/designs/admin/journey`. Mặc định báo cáo 30 ngày gần nhất. API nhận `days=1|7|30` hoặc cặp `from`, `to` theo ISO UTC kết thúc bằng Z. Nếu kỳ vượt 100.000 mốc, chia thành khoảng ngắn hơn. Endpoint chỉ trả thống kê. Không có API xuất dòng hoặc bộ lọc tra cứu theo người, quà hay phiên.

Bảng đo lưu khóa chống trùng, loại sự kiện, loại thiệp, mã đối tượng/liên hệ/phiên đã biến đổi bằng HMAC phân miền và UTC. ID gốc, khóa mời, token nhận, slug, URL, tên, nội dung, ghi chú RSVP, ảnh, email, danh sách khách, OTP, IP, giá và thông tin nhà thanh toán không được ghi vào bảng này. Khóa HMAC dẫn xuất từ bí mật server; khi xoay bí mật trong kỳ, các mốc trước và sau có thể mất liên kết.

Để ngừng thu nhưng tiếp tục xóa dữ liệu cũ, giữ `MVP_JOURNEY_STORAGE=mysql` và đặt `MVP_JOURNEY_ENABLED=false`. Việc dọn chạy khi khởi động và mỗi phút trong lúc tiến trình hoạt động. Mốc ngoài 30 ngày bị loại ngay khi đọc. Nếu tiến trình dừng, bản ghi hết hạn được xóa khi chạy lại. Hàng đợi ghi trong bộ nhớ có giới hạn 128 tác vụ. Khi lỗi hoặc quá tải, mốc có thể thiếu. Báo cáo cho biết số mốc bị bỏ và có lỗi dọn kể từ lúc khởi động. Hỏng nơi đo không làm hỏng nghiệp vụ. Thời hạn giữ bản sao lưu do quy trình sao lưu quản lý.

Năm sự kiện pilot thủ công vẫn dùng bộ đọc và công thức trong `scripts/quality/beta-metrics.mjs`. Đối soát trên báo cáo riêng, không cộng tay vào báo cáo tự động. Bộ test `node --test tests/unit/mvp-journey.test.mjs tests/unit/beta-metrics.test.mjs` dùng kho và nguồn thanh toán giả trong tiến trình. Hai thử nghiệm thuộc môi trường thanh toán khác nhau đều là dữ liệu tổng hợp.
