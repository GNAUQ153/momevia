# Bảng đánh giá thanh toán Gói thiệp

Cập nhật ngày 06/12/2026. Số thứ tự dưới đây tương ứng với 30 tiêu chí của đợt rà soát ban đầu. “Đạt” áp dụng trong môi trường hoặc phạm vi nêu ở từng dòng.

| STT | Tiêu chí | Kết luận | Bằng chứng và phần còn mở |
| ---: | --- | --- | --- |
| 1 | Phạm vi mua mới | Phạm vi xác định | Gói thiệp thu theo thiết kế. Báo cáo này theo dõi đơn gói, lượt người nhận và hoàn tiền liên quan. Biên nhận mẫu cũ xuất hiện ở mục riêng của Studio. |
| 2 | Tính giá và số lượt | Đạt · unit | Công thức mặc định 19.000đ cho 20 lượt, 9.000đ cho mỗi 10 lượt thêm. Có ca làm tròn, cấu hình sai và yêu cầu vượt trần. |
| 3 | Giá hiển thị khớp giá tạo đơn | Đã sửa P2 · Edge, SQL, unit | Hai tab đang hiện 17.000đ khi Admin đổi thành 19.000đ. Cả hai phải xác nhận lại. Trước khi đồng ý giá mới, số đơn và lần tạo link đều bằng 0. Unit kiểm thêm thay đổi số lượt khi giá giữ nguyên và thay đổi sát thời điểm ghi. |
| 4 | Quyền sở hữu đơn và thiết kế | Đạt · kiểm quyền | Đơn được lọc theo chủ tài khoản trước khi trả lịch sử hoặc tra cứu. Trong fixture SQL, tài khoản thứ hai tìm theo đúng mã của người gửi vẫn nhận danh sách rỗng. |
| 5 | Quyền Admin tài chính | Đã chốt chính sách | Giữ vai trò Admin chung theo quyết định của chủ sản phẩm. Có kiểm quyền phía máy chủ khi xem lịch sử đối soát và khi quyết định hoàn. |
| 6 | Bảo vệ phiên và yêu cầu từ website khác | Đã kiểm ở đợt trước | Cookie phiên và kiểm tra nguồn yêu cầu được bao phủ trong bộ unit. Đợt này tập trung vào trạng thái đơn và quyền truy cập theo chủ đơn. |
| 7 | Xác minh webhook và chuyển hướng | Đạt · tích hợp cục bộ | Hai lần gửi cùng webhook ký bằng SDK payOS đi qua PaymentService. Trang quay về đọc trạng thái từ máy chủ. Callback từ tài khoản merchant thật còn chờ nghiệm thu. |
| 8 | Đối chiếu số tiền, tiền tệ và mã giao dịch | Đạt trong fixture | Máy chủ kiểm tra số tiền, VND, tham chiếu và liên kết với mã đơn. Unit từ chối sự kiện sai số tiền. |
| 9 | Webhook lặp và cấp quyền một lần | Đạt · MySQL và phục hồi sau COMMIT | Sau khi khởi động lại, hai webhook ký hợp lệ gửi lặp đồng thời với thao tác đối soát trả về đúng đơn. Mã giao dịch, thời điểm ghi nhận, tổng tiền và số lượt trong DB giữ nguyên. Bài tải 10 phút cũng đối chiếu đúng tiền và lượt của cả 480 đơn đã trả khi tra cứu và webhook chạy đồng thời. |
| 10 | Bấm mua lại, nhiều tab và đơn trùng | Đạt · hai tab Edge | Hai mã thao tác, một mã đơn và một lần gọi tạo link. Gửi lại từ từng tab trả về đúng đơn ban đầu. Trong ca tra cứu trên ứng dụng local, hai tab cùng đọc đơn `64606330375`. Tải lại vẫn chỉ có 20 lượt. |
| 11 | Dùng lại đúng quyền lợi đã báo giá | Đã sửa · kiểm mã và unit | Việc ghép đơn kiểm phần cơ bản, số khối, số lượt, giá và cổng thanh toán. Yêu cầu mới mang phiên bản báo giá. Thử lại thao tác đã ghi nhận dùng đơn ban đầu. |
| 12 | Mất phản hồi trong lúc tạo link | Đạt · dừng tiến trình thật trong QA | Tiến trình Node dừng sau khi payOS mô phỏng nhận yêu cầu, trước khi ứng dụng lưu link. Sau khi khởi động lại, đơn còn đúng mã và link vẫn rỗng. Gửi lại ý định mua trả về đúng đơn, Admin đối soát và cấp đúng 30 lượt. |
| 13 | Khoản chuyển nhiều lần hoặc cần rà soát | Đạt · tích hợp cục bộ | Trạng thái đã trả có nhiều giao dịch thành phần đưa đơn sang đối soát. Người gửi thấy hướng dẫn kiểm tra và liên hệ hỗ trợ. |
| 14 | Ghi tiền và cấp lượt trong một giao dịch | Đạt · MySQL 8.0.44 | Đã cắt kết nối ở hai phía COMMIT, sau khi cả hai lệnh cập nhật đơn và sổ lượt chạy. Kết nối độc lập quan sát trạng thái trước và sau sự cố. Sau khi khởi động lại MySQL và tiến trình ứng dụng, đối soát bằng mã cũ cho kết quả ở bảng bên dưới. |
| 15 | Trần 1.000 lượt khi nhiều đơn cùng tồn tại | Đạt · MySQL | Từ chối cấp 990 lượt khi đã giữ 20 lượt chờ. Khoản đến muộn của đơn lịch sử vượt trần giữ bằng chứng để Admin xét, không cộng vượt mức. |
| 16 | Trừ lượt khi gửi và khôi phục sau sự cố | Đã sửa P2 · MySQL | Giữ lượt khi xuất bản theo danh sách và xác nhận tên tự điền đi chung transaction với thao tác ghi. Kiểm tra rollback cả hai nhánh. Kho JSON dùng cơ chế bù lượt trong một tiến trình. |
| 17 | Cấp lượt thủ công | Đã sửa P2 · MySQL | Hai yêu cầu cấp thủ công cùng mã từ hai pool trả về cùng mã cấp. Sức chứa tăng đúng 4. Dùng lại mã với số lượt khác bị từ chối. |
| 18 | Khi cổng thanh toán hoặc cấu hình gói không khả dụng | Đã sửa P2 · unit, Edge và MySQL | Mất phản hồi tạo link hoặc thiếu khóa payOS dừng mua mới, kể cả trên phiên ứng dụng thứ hai. Người gửi dùng hết 2 lượt đã mua, lần gửi quá sức chứa bị chặn. Admin tìm lại được đơn bằng mã gốc và mở lại mua mới sau khi khôi phục cổng. |
| 19 | Giới hạn truy vấn payOS và khả năng chịu tải | Đạt trên app local cổng 4100 · chờ staging và hạn mức merchant | 8 người gửi, 96 đơn thử qua hai ca HTTP 429. Đỉnh chung 32 cuộc gọi/giây. Trong 384 yêu cầu tra ở hai khoảng chờ 12 giây, số lần gọi thêm tới payOS mô phỏng bằng 0. MySQL ghi đúng 96 đơn đã trả, 2.688.000đ và 2.880 lượt. Xem số liệu từng ca bên dưới. |
| 20 | Thông báo hủy và hướng dẫn trả lại | Đạt · Edge | Kết quả chưa rõ và giao dịch cần rà soát hiển thị đang đối soát. Khách có mã đơn, thao tác kiểm tra lại và hỗ trợ. |
| 21 | Màn chờ quá hạn | Đã sửa P2 · Edge | Tự kiểm tra tối đa 60 lần hoặc khoảng 3 phút. Kiểm tra bằng đồng hồ trình duyệt cho thấy không phát sinh lần hỏi tiếp sau hạn, khách có thể chủ động kiểm tra đơn cũ. |
| 22 | Màn cần rà soát và mất mạng | Đã sửa P2 · Edge | Đã thử lỗi kết nối, yêu cầu HTTP treo và phản hồi báo provider gián đoạn. Yêu cầu có hạn 12 giây. Trang hiện thông tin khôi phục, tự hỏi lại sau sự kiện có mạng và cho tra cứu thủ công. |
| 23 | Hiển thị trên điện thoại, desktop và trợ năng | Đạt một phần · Edge | Màn mất mạng với CSS ứng dụng hiển thị vừa chiều rộng 375 và 1.280 px. Cây trợ năng có tiêu đề và tên hai nút. Ở 375 px đã dùng Tab, Shift+Tab và Enter để chọn Kiểm tra lại và xác nhận có phát sinh yêu cầu mới. Chưa nghiệm thu VoiceOver, trình đọc màn hình thực tế hoặc iOS thật. |
| 24 | Biên nhận và lịch sử của người mua | Đã sửa P2 · SQL và Edge | Kiểm tra trên Edge xác nhận danh sách của người gửi trỏ tới đúng mã đơn đã mua. SQL lọc theo chủ tài khoản và từ khóa. Link biên nhận mẫu cũ gọi API biên nhận theo chủ đơn. Chưa thử biên nhận lịch sử trên merchant thật. |
| 25 | Hoàn tiền và khiếu nại | Đạt · luồng nội bộ | Admin xét từng hồ sơ. Đã thử hoàn một phần sau khi dùng lượt, từ chối thu hồi vượt số còn lại, lặp quyết định và webhook sau hoàn. Việc chuyển tiền hoàn thực hiện qua merchant. |
| 26 | Doanh thu, khoản demo, Creator và payout | Phạm vi đã xác định | Admin theo dõi tiền gốc, hoàn và cấp thủ công. Báo cáo Creator, phí nền tảng và payout của mẫu cũ có nguồn dữ liệu riêng. Tổng tiền về ngân hàng chưa được xác nhận. |
| 27 | Đối soát vận hành và dấu vết kiểm toán | Đạt đối chiếu nội bộ · còn sao kê merchant | Đã đối chiếu từng mã đơn, tham chiếu và số tiền với chứng từ payOS mô phỏng được lưu ngoài MySQL trước sự cố. Có đúng 3 tham chiếu riêng và 84.000đ cho 3 đơn. Đối chiếu tiền về ngân hàng cuối ngày vẫn cần sao kê merchant. |
| 28 | Dữ liệu cá nhân và xuất CSV | Đã sửa P2 · Edge và rà mã | Đã tải tệp CSV do Edge xuất, kiểm tra mã đơn, cột mã chủ đơn và việc loại email cùng link thanh toán. Danh sách Admin trả các trường được chọn. CSV dùng hàm mã hóa ô chung cho báo cáo tài chính, giới hạn 1.000 dòng. Tìm kiếm trong giao diện Admin vẫn hỗ trợ email. |
| 29 | Tách demo, live và lưu trữ | Đạt ở QA cục bộ | Đã áp các migration 031, 033, 034, 036 và 037 liên quan đến Gói thiệp trên MySQL thử nghiệm. Bản có giới hạn merchant cần migration 037 trước khi phát hành. |
| 30 | Khả năng phục hồi và bằng chứng nghiệm thu | Đạt ca phục hồi cục bộ | Khởi động lại tiến trình Node và buộc máy chủ MySQL thử dừng rồi khởi động lại trên cùng thư mục dữ liệu InnoDB. Cả ba mã đơn và UUID đơn giữ nguyên, sổ lượt có đúng 90 lượt và 84.000đ. Sau khi khởi động lại, số lần gọi tạo link mới bằng 0. |

## Mua Gói thiệp trên cổng 4100 và tra cùng đơn từ hai tab

Ngày 06/12/2026, Edge mở hai tab chung phiên của người gửi `card-plan-qa@momevia.test`. Bài thử tạo một thiệp mới bằng API, mở hộp báo giá của ứng dụng cho thiệp đó và nhấn nút mua. Hai tab tải trang kết quả từ ứng dụng đang chạy. Bộ mô phỏng thay phía payOS, trả trạng thái chờ trước khi xác nhận chuyển tiền sau ít nhất 12 giây. Các yêu cầu từ trình duyệt đi qua HTTP của ứng dụng và ghi vào MySQL `momevia_dev` ở cổng 3307.

| Thời điểm | Quan sát | Kết quả |
| --- | --- | --- |
| Bật thu phí | API người gửi trả `active=true`, `purchasePaused=false`, `payment=payos`, `simulated=true`. API Admin xác nhận đã bật, kho khả dụng và cho phép mua. | Báo giá trên hộp thoại là 19.000đ cho 20 lượt. |
| Tạo đơn `64606330375` | HTTP 201. MySQL có một đơn cho thiết kế, trạng thái `pending`, giá 19.000đ, sổ gói ghi 0đ và 0 lượt. | Đơn mang cờ `is_test=1`. |
| Hai tab tra đơn | Mỗi tab đọc API 8 lần, tính cả lần tải lại. Hai tab đều hiển thị chờ rồi đã trả cho cùng mã. MySQL ghi 3 lần hỏi bộ mô phỏng, theo thứ tự `pending`, `pending`, `paid`. | Đơn có một tham chiếu `local-test-64606330375`. Sổ gói ghi 19.000đ, 20 lượt được cấp, 0 lượt đã dùng. |
| Tải lại và đối chiếu phía Admin | Tải lại cả hai tab giữ nguyên mã, tham chiếu, thời điểm thanh toán, số tiền, số lượt và lịch sử tra cứu. API Admin tìm theo mã trả đúng một đơn đã trả, 19.000đ, 20 lượt, có cờ thử. | Đạt tiêu chí cấp đúng một lần trên ứng dụng local. |

Có thể chạy lại bằng `node tests/integration/card-plans/card-plan-local-tabs.mjs` khi ứng dụng đang chạy với cấu hình trên. Mỗi lần chạy tạo thiệp riêng. Hai lần chạy hoàn chỉnh cho cùng kết quả trên các đơn `98889491783` và `64606330375`. Lần đầu công cụ kiểm thử mất quyền đọc nội dung phản hồi sau chuyển trang. Đơn thử riêng `47835063282` của lần đó đã được tra lại theo mã cũ và ghi nhận 20 lượt. Cả ba đơn thử được giữ để Admin đối chiếu. Bộ unit Gói thiệp đạt 11/11 và `db:verify` xác nhận migration 037.

Cấu hình local dùng MySQL cho Identity, Catalog, Checkout, Gifts, Designs và Support. `CARD_PLAN_LOCAL_PAYOS=true`, `PAYMENT_ENV=sandbox` và `PAYMENT_LIVE_ENABLED=false`. Tài khoản thử gốc có vai trò Admin trong MySQL. Tài khoản người gửi riêng dùng các biến `CARD_PLAN_QA_SENDER_EMAIL` và `CARD_PLAN_QA_SENDER_PASSWORD` trong `.env` local. Dữ liệu JSON cũ vẫn ở kho JSON. Hạn mức merchant thật và staging vẫn là hai mục mở ở bảng bên dưới.

## Mục 19 trước khi phát hành

Đối chiếu ngày 06/12/2026 trên local. **Mục 19 còn chờ nghiệm thu staging và xác nhận hạn mức merchant trước khi lên production.**

| Phạm vi | Bằng chứng | Việc còn mở |
| --- | --- | --- |
| Nhiều đơn và HTTP 429 trên app cổng 4100 | Hai đợt tra qua gateway, mỗi đợt 8 phiên người gửi và 48 đơn riêng. SDK nhận HTTP 429 từ máy chủ mô phỏng. Đã kiểm việc tạm dừng mua, chặn Admin mở sớm, phục hồi tra cứu, mở lại mua và mua mới sau kiểm thử. | Chạy trên staging với hạn mức merchant đã xác nhận. |
| Ứng dụng đang chạy trên cổng 4100 | Đã bật thu phí Gói thiệp trên MySQL local. Admin thấy đúng đơn thử `64606330375`. Hai tab phía người gửi cùng thấy đã trả và sổ gói ghi 20 lượt đúng một lần. | Kiểm tra lại trên staging với cấu hình merchant đã được xác nhận. |
| MySQL local của dự án, cổng 3307 | Lần kiểm tra đầu, lịch sử migration kết thúc ở 030. Sau khi khởi động MySQL 8.4.13 để tiếp tục làm việc, `db:migrate` báo `momevia_dev` đã ở 037. `db:ping` và `db:verify` đạt. Đã đọc trực tiếp metadata xác nhận bảng InnoDB, khóa chính `merchant`, kiểu dữ liệu của ba cột, hai kết quả `deferred`/`backoff` và 0 marker dở dang. Đã lưu bản sao SQL ở phiên bản 037 và giữ MySQL chạy. | Kiểm tra cùng các thuộc tính trên DB staging và DB đích khi phát hành. Nếu MySQL local dừng, từ gốc dự án có thể khởi động bằng `.\local\mysql-dev\start.cmd`. |
| Diễn tập nâng schema trên MySQL 8.4.13 riêng | Khởi tạo schema thử đến 030 bằng các migration của dự án. Trình migration áp đủ 031–037, không còn marker dở dang. Đã kiểm tra InnoDB, khóa chính `merchant`, cột JSON `slots`, cột `blocked_until_ms` và hai giá trị `deferred`, `backoff` của lịch sử tra cứu. Chạy lần hai báo đã ở 037. | Xác minh các thuộc tính này trên DB staging và đối chiếu phiên bản backend đang chạy. Migration 037 và tệp giới hạn merchant đang chưa được Git theo dõi trong bản làm việc đã kiểm tra. Nếu phát hành từ Git, cần đưa chúng cùng các thay đổi liên quan vào bản phát hành. |
| Tải 10 phút chạy lại trên QA local | 128 người gửi, 32 tab phụ, 32.000/32.000 lượt tra thành công. Cổng mô phỏng nhận 5.623 cuộc gọi, đỉnh 32/giây và khoảng cách ngắn nhất giữa hai lần hỏi cùng đơn là 8,272 giây. P95 của API là 874 ms. Cả 480 đơn đã trả được xác nhận trong tối đa 10,490 giây, khớp 13.440.000đ và 14.400 lượt. Không có đơn kẹt hoặc cấp trùng. 160 đơn đối chứng vẫn đang chờ. | Đo lại trên bản staging sau khi xác định hạn mức merchant. |
| HTTP 429 trên QA local | 32 lần tạo link cùng 32 lần tra cứu đạt đỉnh chung 32 lần/giây. SDK nhận một HTTP 429 có `Retry-After: 11`, sau đó số lần gọi thêm trong thời hạn bằng 0. Webhook xác nhận 16 đơn trong lúc chờ, 128/128 đơn khôi phục đúng tiền và lượt. Admin mở mua lại thành công sau thời hạn. | Kiểm tra qua gateway của bản staging bằng đơn thử và đối chiếu số lần gọi, mã đơn, tiền và lượt. |
| Hạn mức thực tế của payOS | 32 lần/giây là mức mặc định của ứng dụng. Tài liệu công khai mô tả HTTP 429 khi gọi dồn. Chưa có số liệu riêng cho kênh merchant này. [Tài liệu payOS](https://payos.vn/docs/#rate-limits) | Xác nhận số yêu cầu, cửa sổ tính và phạm vi chung hay riêng của tạo link/tra cứu. Tính cả lưu lượng hệ thống khác dùng cùng merchant trước khi chốt `PAYOS_MERCHANT_REQUESTS_PER_SECOND` cho các tiến trình. |

### Hai ca HTTP 429 trên ứng dụng cổng 4100

Ngày 06/12/2026, 8 tài khoản người gửi đăng nhập qua HTTP. Trong mỗi ca, mỗi tài khoản mua gói cho 6 thiết kế khác nhau. Báo giá lần lượt có các mức 19.000đ/20 lượt, 28.000đ/30 lượt và 37.000đ/40 lượt. Số lần gọi bên dưới lấy từ máy chủ payOS mô phỏng trên loopback. Đỉnh tải tính trên cửa sổ trượt 1.000 ms, gộp cả tạo link và tra đơn của cùng merchant.

| Chỉ số đo | 429 trước đợt tra đồng thời | 429 giữa đợt tra đồng thời |
| --- | ---: | ---: |
| Mã đơn nhận 429 | `27595684317` | `99604095025` |
| Yêu cầu tra qua app nhận HTTP 200 | 353 | 384 |
| Cuộc gọi tới bộ mô phỏng, tạo link / tra đơn | 48 / 65 | 48 / 68 |
| Đỉnh cuộc gọi trong 1.000 ms | 32 | 32 |
| HTTP 429 từ bộ mô phỏng | 1 | 1 |
| Các lượt tra khác đã tới bộ mô phỏng và đang xử lý khi trả 429 | 0 | 2 |
| Yêu cầu tra qua app trong thời gian chờ / cuộc gọi mới tới bộ mô phỏng | 192 / 0 | 192 / 0 |
| Từ 429 đến cuộc gọi mới đầu tiên, với `Retry-After: 12` | 12,066 giây | 12,066 giây |
| Thời gian xác nhận đủ 48 đơn, tính từ đợt tra đầu tiên sau thời hạn chờ | 1,241 giây | 1,364 giây |
| Tra lại các đơn đã trả / cuộc gọi bổ sung tới bộ mô phỏng | 96 / 0 | 96 / 0 |
| Đơn còn kẹt / gói sai số lượt | 0 / 0 | 0 / 0 |

Trong cả hai ca, ứng dụng chặn mua mới với HTTP 503 và trả HTTP 429 khi Admin thử mở mua sớm. Người gửi vẫn tra được đơn gốc. MySQL giữ sổ lượt ở 0 trong thời gian chờ. Sau phục hồi, đối chiếu theo chủ đơn và thiết kế xác nhận cả 96 đơn thử đều đã trả, có 96 mã đơn, 96 tham chiếu riêng và 96 gói. Tổng ghi nhận là 2.688.000đ và 2.880 lượt. Sau khi tra lại mỗi đơn hai lần, mã giao dịch, thời điểm thanh toán và sổ lượt đều giữ nguyên.

Admin đã mở lại mua sau từng ca. Sau khi tắt chế độ tiêm lỗi, một giao dịch đối chứng trên bộ mô phỏng mặc định, mã `68431496039`, đã đi từ chờ tới đã trả trên hai tab Edge và cấp 20 lượt cho 19.000đ. Giao dịch này được tính riêng với 96 đơn ở bảng. Một lần khởi chạy ca thứ hai gặp `ECONNREFUSED` trước khi đăng nhập. Đã chạy lại sau khi cổng 4100 lắng nghe.

Bộ thử nằm tại `tests/integration/card-plans/card-plan-local-429.mjs`. Để lặp lại trên local, bật `CARD_PLAN_LOCAL_PAYOS_HTTP_FIXTURE=true` cùng cấu hình payOS mô phỏng, cho app nạp lại cấu hình, rồi chạy script bằng Node lần lượt với tham số trống và `--in-flight`. Bộ thử tự mở máy chủ mô phỏng ở `127.0.0.1:44191`. Sau đợt thử, bỏ biến này và cho app nạp lại cấu hình để dùng tiếp bộ mô phỏng mặc định.

## Nhiều người gửi cùng tra trạng thái đơn

Trong 10 phút, 128 tài khoản thử tra đơn qua HTTP cứ 3 giây một lần. Mỗi đợt có thêm 32 yêu cầu từ tab thứ hai của cùng người gửi. Sau mỗi 2 phút, mỗi người gửi chuyển sang đơn kế tiếp. Bộ thử duy trì nhịp đọc cả với đơn đã trả để kiểm tra việc đọc lại. Tải đi qua hai bộ xử lý HTTP và hai pool MySQL độc lập, mỗi pool 5 kết nối, trong cùng một tiến trình Node. Người gửi dùng phiên có chữ ký. MySQL chạy trên máy thử, còn payOS trả lời mô phỏng sau 55–195 ms. Phép đo không bao gồm trình duyệt, gateway, mạng Internet hoặc hạn mức merchant thực tế.

Mỗi đơn có số tiền và số lượt dự kiến riêng. Khi kiểm tra cuối kỳ, bộ thử đối chiếu mã đơn, chủ đơn, thiết kế, tham chiếu giao dịch, tiền ghi nhận và lượt theo từng đơn trong MySQL. Thời gian xác nhận tính từ lúc khoản thanh toán có hiệu lực tại cổng mô phỏng đến lần đầu người gửi đọc được trạng thái đã trả. Ngưỡng chậm của bài thử là 15 giây.

### Số liệu lần chạy 10 phút ngay sau khi sửa

| Chỉ số | Kết quả |
| --- | --- |
| Phản hồi trạng thái | 32.000/32.000 phản hồi đúng, trung bình 53,33 lần/giây. P50 184 ms, P95 833 ms, P99 2.611 ms, chậm nhất 4.668 ms. Trước khi sửa, P95 là 254 ms. Thời gian xếp lượt để hỏi cổng làm tăng độ trễ dưới tải đồng bộ. |
| Xác nhận thanh toán | 480/480 đơn đã trả hiện đúng trạng thái. Có 160 đơn xác nhận qua tra cứu, 160 qua webhook và 160 nhận đồng thời cả hai. P95 là 8,359 giây, chậm nhất 11,414 giây. Số đơn vượt ngưỡng 15 giây là 0. Số đơn kẹt cuối kỳ là 0. |
| Đơn đối chứng | 160/160 đơn chưa chuyển tiền vẫn đang chờ, số tiền ghi nhận và lượt đã cấp đều bằng 0. |
| Đối chiếu sổ | 640 webhook ký hợp lệ cho 320 đơn, gửi hai bản cho mỗi đơn. 320 phản hồi ghi nhận sự kiện đã được xử lý. Có 480 tham chiếu giao dịch riêng. Tổng 13.440.000đ và 14.400 lượt khớp theo từng đơn. Số đơn cấp dư lượt hoặc ghi dư tiền là 0. |
| Cuộc gọi tới cổng | 5.645 trong 10 phút, trung bình 9,41 lần/giây. Đỉnh 32 trong cửa sổ trượt một giây, trước khi sửa là 128. Tối đa 31 cuộc gọi đang xử lý. Cùng một mã đơn, khoảng cách thực đo tại cổng ít nhất 8,154 giây, không chồng lần hỏi. |
| Nhịp tải | 200 đợt, mỗi đợt 160 yêu cầu. Có 5 đợt trả xong muộn hơn chu kỳ 3 giây. Số yêu cầu HTTP hết hạn 12 giây là 0. Số lần chỉ trả trạng thái đã lưu do hết thời gian chờ hạn mức nội bộ là 0. Nhật ký MySQL khớp số lần gọi cổng theo từng đơn. |

### Khi cổng giới hạn tần suất

Bài thử chạy hai dịch vụ trên cùng MySQL. Một tiến trình Node khác thử tạo link thanh toán mẫu bằng cùng mã merchant. Phản hồi HTTP 429 và tiêu đề `Retry-After: 11` đi qua SDK payOS thật với lớp truyền tải HTTP giả lập.

| Kiểm tra | Kết quả quan sát |
| --- | --- |
| Tạo link và tra trạng thái cùng lúc | 32 lần tạo link từ thanh toán mẫu và 32 lần tra Gói thiệp cùng dùng một ngân sách. Đủ 64 cuộc gọi hoàn thành, đỉnh chung là 32 lần trong một giây. |
| Chỉ đầy hạn mức nội bộ | Đặt mức thử là 1 và giữ một lần tạo link đang xử lý. Người gửi đọc được mã đơn đang chờ và link cũ. Thao tác mua phải thử lại, không sinh yêu cầu mua hoặc link mới. Admin vẫn thấy mua mới đang mở. Lịch sử đối soát ghi rõ lần tra đang chờ hạn mức. |
| SDK nhận HTTP 429 | Đúng 1 yêu cầu đến cổng bị từ chối. Trong thời hạn 11 giây, 128 người gửi cùng tra đơn và một tiến trình khác thử tạo link. Có 0 lần gọi thêm tới cổng, kể cả khi một người gửi tra lại sau hơn 8 giây. Admin thấy mua mới đang tạm dừng. Yêu cầu mở lại trước khi hết `Retry-After` cũng bị chặn. |
| Webhook và phục hồi | Webhook ký hợp lệ xác nhận 16 đơn ngay trong thời gian chờ. Sau khi cổng hoạt động lại, đủ 128/128 đơn đã trả giữ đúng UUID, mã đơn, tham chiếu, số tiền và lượt. Đọc lại các đơn đã trả phát sinh 0 lần gọi cổng. Mua mới vẫn chờ Admin xác nhận. Sau thời hạn, Admin mở lại thành công. |

Trước khi sửa, cùng một đợt 128 người gửi có thể phát sinh 128 cuộc gọi trong một giây. Với cổng giả lập chỉ cho phép 40 lần/giây, 88 lần bị từ chối ở mỗi đợt. Cấu hình mới mặc định 32 lần/giây cho các dịch vụ của ứng dụng dùng cùng mã merchant và cùng MySQL. Khi phát hành, đối chiếu giá trị này với hạn mức merchant thực tế và lưu lượng của các hệ thống khác dùng cùng tài khoản. [Giới hạn truy cập của payOS](https://payos.vn/docs/#rate-limits)

Chạy lại từ thư mục dự án bằng `.\tests\integration\card-plans\card-plan-commit-recovery.ps1 -StatusLoad` cho bài 10 phút và `.\tests\integration\card-plans\card-plan-commit-recovery.ps1 -StatusQuotaProbe` cho bài giới hạn tần suất. Mỗi lần chạy tạo một MySQL tạm riêng.

## Mất kết nối, khởi động lại và đối soát

Bài thử dùng MySQL 8.0.44 thật trên loopback, InnoDB với `innodb_flush_log_at_trx_commit=1`, và cổng payOS mô phỏng. Ở hai ca COMMIT, cả hai lệnh cập nhật đã chạy trong transaction khi socket bị ngắt. Một kết nối độc lập đọc trạng thái đã ghi. Sau đó bộ thử dừng cưỡng bức tiến trình MySQL tạm, khởi động lại trên cùng dữ liệu và chạy đối soát trong tiến trình Node mới.

| Mã đơn QA ở lần chạy thứ hai | Điểm xảy ra sự cố | MySQL sau sự cố, trước đối soát | Kết quả sau khởi động lại và gửi lặp |
| --- | --- | --- | --- |
| `90459812123` | Mua gói 19.000đ, 20 lượt. Ngắt TCP trước khi lệnh COMMIT rời ứng dụng. | Đơn còn chờ, giá đơn vẫn 19.000đ. Sổ lượt ghi 0đ, 0 lượt. | Admin đối soát mã gốc, đơn chuyển sang đã trả. Sổ lượt ghi 19.000đ và 20 lượt đúng một lần. |
| `93192117067` | Mua gói 37.000đ, 40 lượt. Chặn ứng dụng đọc phản hồi COMMIT, chờ kết nối khác thấy dữ liệu đã ghi rồi ngắt TCP. | MySQL đã ghi đơn đã trả, 37.000đ và 40 lượt. Ứng dụng nhận lỗi kết nối. | Đơn giữ mã giao dịch và thời điểm thanh toán ban đầu. Đối soát và hai webhook gửi lại vẫn cho 37.000đ, 40 lượt. |
| `66748121796` | Mua gói 28.000đ, 30 lượt. Dừng Node sau khi cổng nhận yêu cầu tạo link, trước khi link được lưu. | Đơn còn chờ, giữ mã đơn, chưa có URL thanh toán và chưa cấp lượt. | Khách gửi lại thao tác mua nhận đúng đơn. Admin đối soát theo mã gốc, ghi 28.000đ và 30 lượt đúng một lần. |

Các lần kiểm thử phục hồi đều dùng một máy chủ MySQL tạm và ba đơn mới. Lần kiểm tra sau migration 037 đạt cả ba ca ngắt kết nối. Lần chạy cùng đợt kiểm thử tải cũng khôi phục đúng ba mã, tổng tiền, số lượt và không tạo thêm link. Ở lần thứ hai, MySQL đổi PID từ 25280 sang 26436 và giữ nguyên UUID máy chủ. Bài thử so sánh từng UUID, mã đơn, giá đơn, mã giao dịch, số tiền ghi nhận và sức chứa với dữ liệu mong đợi lưu ngoài MySQL. Tổng mỗi lần chạy là **3 đơn, 84.000đ, 90 lượt**. Các ca này kiểm chứng sổ nội bộ. Việc xác nhận tiền đã về tài khoản merchant cần sao kê thật.

Có thể chạy lại từ thư mục gốc của dự án trên Windows bằng `.\tests\integration\card-plans\card-plan-commit-recovery.ps1`. Bộ thử tạo máy chủ MySQL tạm riêng và dọn dữ liệu khi kết thúc. Tham số `-MySqlBin` nhận đường dẫn thư mục `bin` nếu MySQL 8 được cài ở vị trí khác.

## Khi payOS gián đoạn

**Chính sách đã áp dụng.** Khi phát hiện payOS lỗi hoặc thiếu cấu hình, hệ thống lưu trạng thái tạm dừng mua mới. Người gửi dùng quyền đã mua và tra cứu các đơn cũ. Khi cấu hình hợp lệ trở lại, Admin xác nhận payOS hoạt động và mở lại mua mới.

| Tình huống | Người gửi | Admin |
| --- | --- | --- |
| Đã mua và còn lượt | Tiếp tục gửi trong số lượt còn lại, kể cả lúc cổng gián đoạn. | Theo dõi số lượt theo thiết kế, có thể tra lại giao dịch gốc. |
| Chưa mua, cần tính năng trả phí | Tiếp tục sửa, lưu bản nháp hoặc gửi bằng lựa chọn miễn phí. Có thể quay lại để nhận báo giá tại thời điểm mua. | Thấy trạng thái tạm dừng tự động và có thể chủ động tạm dừng từ trang quản lý. Nút mở lại có hiệu lực khi cổng đã được cấu hình. |
| Đã chuyển tiền, kết quả chưa rõ | Theo dõi cùng mã đơn trong Studio. Khi webhook đến, hệ thống cập nhật quyền. | Tra lịch sử hỏi, đối chiếu giao dịch rồi xử lý trên chính đơn đó. Sau khi payOS xác nhận thanh toán, đối soát lặp trên cùng mã ghi nhận quyền một lần. |
| Admin chủ động mở miễn phí | Thấy điều kiện miễn phí khi gửi. | Có quyết định riêng và ghi lý do. Việc mất cấu hình cổng không đủ căn cứ để tự kích hoạt miễn phí. |

## Kết quả kiểm thử ngày 06/12/2026

Bộ unit test ghi nhận 1.002 đạt, 3 bỏ qua và 0 thất bại. Bản build web hoàn tất. Ca tích hợp chạy trên Edge với hai kết nối ứng dụng độc lập tới MySQL thử nghiệm. Cổng payOS được mô phỏng tại máy, webhook đi qua bước xác minh chữ ký SDK. Không dùng tài khoản merchant để thu hoặc hoàn tiền thật.

Kiểm tra mã nguồn, bản dịch và thứ tự migration đều đạt. Đã áp dụng liền nhau migration 035 và 036 trong MySQL thử nghiệm. Khi Admin tạm dừng sau lúc báo giá đã được đọc nhưng trước lúc ghi đơn, kiểm tra trong transaction cho kết quả 0 đơn mới. Sau khi khôi phục khóa, Admin đối soát lại đúng mã đơn trong lúc mua mới vẫn tạm dừng. Đối soát lặp giữ nguyên 20 lượt được cấp.

## Bằng chứng có thể chạy lại

- [Giới hạn payOS cho các dịch vụ chung merchant](../src/modules/payments/payos-budget.mjs) và [migration 037](../database/migrations/037_payos_merchant_budget.sql)
- [Bộ thử tải trạng thái đơn, webhook trùng và giới hạn tần suất payOS](../tests/integration/card-plans/card-plan-status-load.mjs)
- [Bộ thử ngắt kết nối và khởi động lại MySQL](../tests/integration/card-plans/card-plan-commit-recovery.ps1) và [các điều kiện kiểm tra giao dịch](../tests/integration/card-plans/card-plan-commit-recovery.mjs)
- [Kiểm thử tính giá, phiên bản báo giá và quyền mua](../tests/unit/commerce/card-plan.test.mjs)
- [Kiểm thử MySQL và trình duyệt cho thanh toán Gói thiệp](../tests/integration/card-plans/card-plan-checkout.mjs)
- [Migration lưu trạng thái tạm dừng mua mới](../database/migrations/036_card_plan_purchase_pause.sql)
- [Migration lưu lịch sử đối soát và lý do cấp thủ công](../database/migrations/034_card_plan_operations.sql)
- [Hướng dẫn vận hành Gói thiệp](CARD_PLAN.md)
