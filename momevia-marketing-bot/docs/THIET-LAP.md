# Thiết lập Marketing Bot theo nhu cầu

Bắt đầu ở thư mục `momevia-marketing-bot` trong dự án. Dùng Node.js 22 từ 22.13 hoặc Node.js 24 trở lên. Nếu máy mới chưa có gói, cài từ tệp khóa bằng `npm ci` khi được phép tải. Sau đó chỉ cần nhớ lệnh sau.

```powershell
npm run setup
```

## Thử ngay trên máy

Chọn **1 · Thử trên máy**. Khi thấy **MÔ PHỎNG**, gửi dòng sau.

```text
/content Thiệp mời họp lớp | cả 4 kênh | 15 giây, 2 người, không lộ mặt, 0 đồng
```

Chọn số cạnh **Xem lại yêu cầu**, **Tạo 4 nháp** rồi mở một kênh. Kiểm kết quả 4/4. Nếu thiếu một kênh, dùng nút thử lại phần thiếu. Dùng `/ideas` để mở lại bài trong phiên. Gõ `exit` để đóng và bỏ dữ liệu RAM. Không cần website, Telegram, AI hay tài khoản mạng xã hội. Đường tắt `npm run local` vẫn hoạt động.

## Bot mới

Các bước với dịch vụ thật sau đây dành riêng cho người có quyền trên đúng bot, Worker, D1 và website.

1. **Người vận hành** chọn **2**. Dùng phản hồi getMe hợp lệ hoặc chọn nhận diện qua kết nối đã có sau khi xác nhận nơi nhận. Không dán token vào lệnh hoặc câu hỏi. Đối chiếu quản trị khởi tạo, nhóm và URL HTTPS đúng đường webhook. Xem lại rồi xác nhận lưu tệp trên máy.
2. **Người quản lý hạ tầng** làm theo [hướng dẫn D1, Worker và webhook](KHOI-CHAY-BOT.md#ket-noi). Kiểm binding, UUID, tag nếu có, sổ migration và lược đồ. Hệ thống dùng `0001_initial.sql` và `0002_trend_statistics.sql`. Với kho đã chạy bộ tách cũ, dừng để đối chiếu bản sao và lịch sử. Không chạy đè hoặc hạ phiên bản DB.
3. Chọn **4 → 2** khi cần đối chiếu webhook qua Telegram. Khi đích đã đúng, giữ nguyên. Nếu chưa có, chỉ đăng ký khi được phép và đã kiểm lại. Nếu đích khác hoặc không kiểm được, dừng thao tác. Không chạy polling cạnh tranh, xóa webhook hoặc bỏ cập nhật đang chờ.
4. **Quản trị Telegram đã được duyệt** gửi `/start@TenBot` trong nhóm bằng tài khoản cá nhân. Ở chế độ xem trước, chưa có tin trả lời là bình thường. Với chủ đề riêng, dùng `/settings target here` trong đúng chủ đề. Kênh chung chưa chọn đích vẫn liên kết được. Lịch phát cần xác nhận đích riêng.
5. **Admin website** đã xác minh email chọn **Sao chép mã tài khoản của tôi** ở Quản trị. Chuyển mã riêng cho người vận hành đối chiếu. Mã là định danh. Chỉ người có thẩm quyền mới được cấp liên kết.
6. **Người vận hành** chọn **3**, kiểm bot, Worker, nhóm, tài khoản, thành viên Telegram và chủ đề. Chọn mẫu quyền ở bảng dưới, kiểm phần quyền tăng thêm rồi xác nhận. [Đối chiếu hai phía](VAN-HANH.md#kết-nối-cổng-marketing-trên-website) và kiểm dịch vụ gửi mã. Chỉ tạo phiếu trên máy chưa thay đổi dịch vụ.
7. **Admin được liên kết** vào **Quản trị → Marketing Bot**, lấy mã email 8 chữ số và nhập trong hai phút, đúng phiên. Nếu chỉ có một nhóm, nhóm được chọn sẵn. Với nhiều nhóm, chọn đúng tên. Ở **Thiết lập kết nối**, mở **Thiết lập lần đầu** hoặc **Kiểm tra thiết lập**.

| Mẫu quyền | Quyền bổ sung vào `open,status` | Phạm vi |
|---|---|---|
| Chỉ theo dõi | Không | Xem tổng quan và trạng thái. |
| Hồ sơ và nội dung | `content,profile` | Hồ sơ và kênh soạn. |
| Quản lý nguồn | `content,sources` | Nguồn và mức đọc hợp lệ. |
| Trả lời và lịch | `content,schedule` | Có thể cho phép gửi và chỉnh lịch. Mỗi việc cần lựa chọn riêng. |
| Quản lý marketing | `content,profile,sources,schedule` | Các mục trên, chưa có AI. |
| Quản trị các mục Marketing | `content,profile,sources,schedule,ai` | Thêm AI trong giới hạn đã phê duyệt. |
| Tùy chỉnh | Theo người vận hành chọn | Thiếu `content` không chỉnh được thiết lập, chỉ có `content` không mở điều khiển gửi. |

Các mẫu không gán vai trò website, Telegram hoặc quyền hạ tầng. Thành viên và biên tập viên tiếp tục dùng 16 trường hồ sơ theo [quy tắc hiện có](ideas.md).

## Bot đã chạy và nhóm thứ hai

Giữ Worker và webhook hiện có. Dùng máy đang có **đầy đủ** hai phiếu đã đối chiếu. Quản trị được duyệt gửi `/start` tại nhóm mới, xác nhận chủ đề nếu có. Vào **3**, chọn nhóm hoặc thêm ID âm mới, đặt tên dễ phân biệt. Chọn lại người và mẫu quyền. Không tự lấy tài khoản của nhóm khác. Kiểm kỹ cả hai xác nhận khi bổ sung nhóm vào danh sách Telegram và phiếu Admin.

Trước khi áp dụng cấu hình đã duyệt, so danh sách quyền, khóa của cùng Worker và hạn mức nhóm cũ. Nếu Worker hoặc bot thay đổi, xác minh lại từ đầu. Với máy thiếu phiếu chung, yêu cầu người quản lý cấu hình hợp nhất từng liên kết. Không thay tệp chung bằng mẫu một nhóm. [Xem cách thêm nhiều người](VAN-HANH.md#them-nhom).

## Sáu bước trên web

| Bước | Thao tác | Dấu hiệu đã xong |
|---|---|---|
| 1. Telegram | Xem trạng thái nhận lệnh, kiểm chế độ và chọn mục tiêu. | Biết đang xem trước hay đã cho phép trả lời. |
| 2. Nhóm và quyền | Đối chiếu nhóm, chủ đề và quyền của mình. | Đúng phạm vi, không cần chọn nhóm lần hai. |
| 3. Nguồn | Ưu tiên ghi chú, dịp hoặc RSS. Chọn nguồn sử dụng và mức đọc riêng. | Không cần mở tất cả nguồn. Chọn thử một kết nối chỉ sau khi đã lưu và chấp nhận số lượt. |
| 4. Nội dung | Chọn kênh, đối tượng, giọng văn và mục tiêu. | Ví dụ trên web chưa lưu. Dùng `/content` trên Telegram khi muốn tạo nháp. |
| 5. Lịch | Chọn quét và phát độc lập. Đối chiếu ba mốc dự kiến nếu có đủ mốc, múi giờ, chủ lịch và số phần có thể hủy. | Đã hiểu lịch nào thay đổi, lịch nào giữ nguyên. |
| 6. Hoàn tất | Kiểm trước và sau, chọn một lô tối đa 12 trường, xem trước và xác nhận. | Đọc lại nhóm sau khi lưu. Phần còn chờ vẫn cần xử lý riêng. |

**Chỉ cần Telegram** đi qua 1 → 2 → 6. Chọn cho phép gửi, kiểm lại thay đổi rồi áp dụng. Nhờ quản trị gửi một lệnh mới như `/help`. Kiểm đúng cuộc trò chuyện. ACK của Telegram và việc người nhận đã thấy tin là hai kết quả riêng. Bot không phát lại bản xem trước. **Chỉ cần soạn** chọn mục tiêu nội dung, kiểm bước 4 rồi bước 6. Bỏ qua hoặc rời hướng dẫn không xóa giá trị cũ. Trường đang gõ chỉ tồn tại trong phiên. Mục kết nối không có lưu nháp.

![Thiếu quyền trong nhóm thứ hai, dữ liệu giả](hinh/06-thieu-quyen.png)

![Kiểm tra trước khi cho phép trả lời trong nhóm thử](hinh/07-xem-truoc.png)

![Soạn trên điện thoại mô phỏng, giao diện tiếng Anh](hinh/08-noi-dung-mobile.png)

**Cấu hình nguồn.** Trong terminal chọn **4 → 3** để chuẩn bị thông số của từng kết nối hoặc Page. Đặt bí mật tại kho được cấp quyền. Trên web có thể chọn tắt, xem theo yêu cầu, quét theo lịch hoặc quét và thống kê theo giới hạn. Không dùng Mastodon để đọc tay. YouTube cần quyền bổ sung để tính chỉ số. Mở trang chưa gọi nguồn. Kiểm một nguồn có thể dùng quota chung, kể cả khi kết quả là 0. [Xem chi tiết nguồn và AI](sources.md).

## Phiếu riêng cho thay đổi cần xác nhận

1. Trên web, lưu nháp của hồ sơ, bộ lọc hoặc lịch. Kiểm lại từng trường và chọn **Chuyển sang xác nhận**. Nếu chưa cho phép trả lời, giữ nháp rồi hoàn tất kết nối trước.
2. Chọn **Sao chép lệnh xác nhận** và dùng chính tài khoản Telegram đã liên kết gửi lệnh trong đúng nhóm, đúng chủ đề. Lệnh chỉ mang tham chiếu phiếu. Không gửi OTP hoặc khóa. Muốn từ chối, dùng lệnh từ chối hoặc hủy trên web. Nháp vẫn còn.
3. Trong vòng **5 phút**, quay về đúng phiên web, kiểm lại trạng thái, so các giá trị và chọn **Áp dụng nháp đã xác nhận**. Đã xác nhận trên Telegram vẫn chưa thay đổi lịch. Lệnh `/settings apply` của Telegram không đọc nháp web.
4. Đọc lại kết quả. Khi chỉ quét, lịch phát vẫn tắt. Muốn phát, xác nhận đích trước, kiểm giờ im lặng, nhịp bù và quyền chủ lịch. Khi duyệt nội dung, mở `/delivery show ID`, đọc đủ các phần của kỳ rồi duyệt. Nếu nội dung thay đổi, mở lại để kiểm.

![Phiếu chờ xác nhận bằng Telegram giả](hinh/09-phieu.png)

![Áp dụng nháp lịch chỉ quét sau khi đối soát](hinh/10-hoan-tat.png)

## Xử lý lỗi và quay lui

| Quan sát | Người xử lý và cách kiểm lại |
|---|---|
| Thiếu nhóm, sai chủ đề hoặc mất quyền | Người vận hành xem nhóm, thành viên và grant. Quản trị Telegram kiểm đích. Không dùng `/start` để phục hồi vai trò đã thu hồi. |
| Không nhận mã email | Admin kiểm hộp thư và phiên. Người vận hành kiểm dịch vụ mail, kết nối hai phía và quyền còn hiệu lực. Dùng mã mới nhất. |
| Đổi cấu hình hoặc hết hạn phiếu | Tải lại, xác minh lại nếu cần, so phiên bản mới với nháp riêng rồi tạo phiếu khác. Không ghi đè người khác. |
| Mất phản hồi khi lưu hoặc thử nguồn | Chọn **Đối soát kết quả** của đúng thao tác, không bấm thực hiện lại. Nếu còn chưa rõ, xem nhật ký với người có quyền. |
| Tin Telegram chưa rõ kết quả | Kiểm từng phần trong đúng chủ đề, giữ `unknown`. Nếu đã nhận, đối chiếu mã tin với `/delivery received ID MÃ_TIN`. Không tự gửi lại. |
| Tệp lỗi hoặc thay đổi trong lúc nhập | Hủy, kiểm trạng thái hiện tại và bản `.bak`. Chỉ phục hồi đúng bản sau khi người có quyền đã đối chiếu. Không chia sẻ tệp riêng. |
| Cần quay lui mã | Dừng nhận webhook, cron, phát và đọc nguồn trên hệ thống được phép. Vô hiệu quyền khởi tạo ở bản cũ chưa hiểu thu hồi. Giữ DB và hàng chờ. Kiểm trên RAM trước, không chạy Worker cũ với hàng thật. Phiếu chưa chốt hết hạn sau 5 phút. |

Mục **5** trong setup chỉ kiểm kế hoạch cập nhật, không kéo Git hay chạy migration thật. [Biên bản kiểm chứng](KIEM-CHUNG-THIET-LAP.md) tách kết quả mô phỏng và điều kiện vận hành thật.
