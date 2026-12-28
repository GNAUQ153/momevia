# Sử dụng khu quản trị Momevia

Đăng nhập bằng tài khoản có vai trò Admin rồi chọn **Quản trị** trong menu tài khoản. Bản chạy một tiến trình qua `npm start` cung cấp các màn và API trong bảng dưới đây. Trên điện thoại, mở menu chính rồi chọn **Quản trị**.

| Màn | Đường dẫn | Thao tác |
| --- | --- | --- |
| Tổng quan | `/admin` | Bảng điều khiển theo giờ Việt Nam: số tài khoản, doanh thu Gói thiệp, đơn đã thanh toán, thiệp gửi, tài khoản mới và chỗ người nhận đã dùng/đã bán trong 7, 30 hoặc 90 ngày. Hai biểu đồ cột theo ngày (rê chuột, chạm hoặc dùng phím mũi tên để xem số) kèm bảng số liệu. Danh sách **Việc cần xử lý** mở thẳng hàng đợi đã lọc. Khung **Dùng nhiều nhất** có 4 tab (bộ thiết kế, sticker, tài nguyên, chủ đề), mỗi tab là top 10 mục kho theo số thiệp đã gửi có dùng mục đó, tính trên toàn bộ thiệp đã gửi (không theo bộ chọn ngày). Mỗi thiệp tính một lần cho mỗi mục; chủ đề lấy theo bộ thiết kế của thiệp. Số liệu do server tính (`GET /api/designs/admin/dashboard/catalog-usage`) và giữ 10 phút. |
| Gói thiệp & Flash Sale | `/admin/card-plan` | Bật/tắt thu phí, đặt giá gói và giá thêm người, số người tự điền miễn phí, khóa nhạc nền, chọn hiệu ứng và sticker thuộc gói, cấp gói thủ công. Xem [CARD_PLAN.md](CARD_PLAN.md). |
| Đơn gói thiệp | `/admin/plan-orders` | Lọc theo trạng thái, tìm theo mã đơn/email/mã thiết kế, đối soát đơn payOS chưa thanh toán và xuất CSV. |
| Thiệp đã gửi | `/admin/gifts` | Bảng mỗi thiệp một hàng. Thẻ trạng thái (tất cả, đang mở, hết hạn, đã thu hồi, đã chặn) kèm số thiệp; tìm theo tiêu đề, email, mã thiệp hoặc mã thiết kế, tự áp dụng khi ngừng gõ; lọc người nhận và lượt sửa; sắp xếp theo ngày gửi, hết hạn hoặc hồi âm; chọn 20/50/100 dòng mỗi trang, phân trang có số trang. Bấm vào hàng mở chi tiết ngay bên dưới: người nhận, mã thiệp, giới hạn chỉnh sửa, chặn hoặc mở lại link kèm lý do. Lọc, sắp xếp và chia trang làm ở server (`size`, `sort`, `dir`; số đếm trả về trong `counts`). Migration `055_gift_admin_indexes` thêm cột sinh `admin_revoked`, `admin_recipient_mode` và bốn chỉ mục cho bảng này; chưa chạy migration thì trang vẫn chạy bằng biểu thức JSON, chỉ chậm hơn khi có nhiều thiệp. Tìm theo từ khóa vẫn quét từng thiệp (LIKE có `%` ở đầu không dùng được chỉ mục). |
| Tài khoản và vai trò | `/admin/accounts` | Tìm tên/email, lọc role và trạng thái, mở hồ sơ, xem lịch sử role 90 ngày, đổi role, khóa/mở khóa hoặc thu hồi phiên. Chọn lý do khi xác nhận. |
| Hỗ trợ | `/admin/support` | Lọc yêu cầu, mở chi tiết, nhận việc, phân công, lưu kết quả, đóng hoặc mở lại. Link cũ `/admin#admin-support` vẫn dẫn đến mục này. |
| Quyền riêng tư | `/admin/privacy` | Theo dõi yêu cầu và kết quả xử lý. Người dùng theo dõi yêu cầu của chính mình tại Trung tâm quyền riêng tư. Việc đóng hồ sơ hoàn tất quy trình theo dõi. |
| Báo cáo thiệp | `/admin/reports` | Mở báo cáo, xác nhận mã thiệp được liên kết, chọn lý do để tạm chặn hoặc khôi phục link. Thiệp vẫn áp dụng quyền của người gửi, hạn dùng và mật khẩu sau khi khôi phục. |
| Danh mục Card Studio | `/admin/studio-catalog` | Tạo bộ thiết kế, sticker hoặc chủ đề. Quản lý tên và mô tả VI/EN, thứ tự, bản nháp, phiên bản công bố và lịch sử. |
| Tài nguyên Card Studio | `/admin/studio-resources` | Lọc theo loại, xem thử, cập nhật metadata và nguồn/quyền sử dụng, xem nơi đang dùng và lịch sử phiên bản. |
| Nội dung nổi bật | `/admin/featured` | Chọn bộ đã xuất bản, Trang chủ hoặc Khám phá, nhóm dịp, vị trí và khoảng thời gian. Dùng **Xem trước lịch** để kiểm tra kết quả ở thời điểm dự kiến. |
| Đơn hàng lịch sử | `/admin/orders` | Lọc theo mã tài khoản, đơn, nhà cung cấp và ngày UTC. Xem tổng hợp, trạng thái quyền và lịch sử đối soát hoặc hồ sơ hoàn tiền sẵn có. |
| Giám sát thanh toán | `/admin/payments` | Xem thanh toán chờ kiểm tra, đối soát, báo cáo và hàng đợi hồ sơ hoàn tiền khi đã cấu hình MySQL cho thanh toán. |
| Hành trình sử dụng | `/admin/journey` | Xem báo cáo theo khoảng ngày và loại thiệp. Màn nêu rõ khi kho số liệu chưa cấu hình hoặc đang dừng thu thập. |
| Sức khỏe vận hành | `/admin/operations` | Xem kết nối MySQL, kho dữ liệu đang dùng, tình trạng thu thập Journey và mẫu đo hệ thống gần nhất nếu đã bật. |
| Nhật ký quản trị | `/admin/audit` | Tra theo người thao tác, hành động, đối tượng và khoảng ngày UTC. Bản ghi dùng mã lý do và trạng thái nghiệp vụ trước/sau. |

## Điều hướng

- Thanh bên chia bốn nhóm: **Kinh doanh**, **Tài khoản và yêu cầu**, **Nội dung và thiết kế**, **Giao dịch và vận hành**. Huy hiệu số cạnh Hỗ trợ, Quyền riêng tư, Báo cáo thiệp và Đơn gói thiệp cho biết việc đang chờ.
- Nhấn **Ctrl K** (hoặc ⌘ K) ở bất kỳ trang quản trị nào, hoặc bấm ô **Tìm trang…**, để mở bảng lệnh. Gõ tên trang (không cần dấu), dùng ↑ ↓ để chọn, Enter để mở, Esc để đóng.

## Tra cứu và xử lý

- Từ Tổng quan, chọn tên một mục trong khung Dùng nhiều nhất để mở danh mục đúng loại, đã lọc theo mã mục. Mục đã gỡ khỏi kho chỉ hiện mã. Tổng số hồ sơ bao gồm hỗ trợ, quyền riêng tư và báo cáo.
- Trong các hàng đợi, dùng bộ lọc bổ sung để xem hồ sơ chưa phân công, hồ sơ giao cho mình và khoảng ngày tiếp nhận UTC. Mở hồ sơ để xem người xử lý, lần cập nhật và người nhận bàn giao. Báo cáo thiệp hiển thị riêng vòng đời chia sẻ của người gửi và quyết định kiểm duyệt.
- Từ chi tiết tài khoản, mở đơn hoặc nhật ký đã lọc theo tài khoản đó. Nhật ký hiển thị các trường trước/sau thay đổi, gồm giá nháp và giá công bố. Trong lịch sử danh mục có thể đối chiếu số tiền theo phiên bản.
- Trong Giám sát thanh toán, mở đối soát từ mã đơn đầy đủ. Journey hiển thị cả số lượng quan sát và tỷ lệ. Sức khỏe vận hành có thể mở chi tiết HTTP theo dịch vụ và MySQL theo loại thao tác khi có mẫu đo.

## Xuất bản danh mục

Ở **Tài nguyên Card Studio**, bảng tách riêng tên, loại tài nguyên, giá nháp (VND), trạng thái và thao tác. Điền số tiền vào ô của dòng rồi nhấn **Lưu giá**. Nút **Cài đặt** mở thông tin, quyền sử dụng, tệp, nơi đang dùng và lịch sử của đúng tài nguyên. Khi một Admin khác vừa sửa, hệ thống yêu cầu tải lại phiên bản trước khi lưu tiếp.

Trong nhóm **Nội dung và thiết kế**, chọn bộ thiết kế, sticker hoặc tài nguyên để đặt giá bằng VND. Để trống khi chưa chốt giá, nhập `0` cho mục miễn phí hoặc nhập số nguyên dương cho mục có giá. Lưu giá vào bản nháp rồi xuất bản khi muốn chốt phiên bản danh mục. Admin có thể đối chiếu giá nháp và giá ở lần xuất bản. Cấu hình này dùng để chuẩn bị kinh doanh. Việc tạo đơn, thu tiền và cấp quyền mua cần một luồng bán hàng riêng.

Ngay trong danh sách, có thể xuất bản mục đã đủ điều kiện, ẩn mục đang hiển thị hoặc khôi phục mục đã ẩn. Chọn lý do trước khi xác nhận. Với lịch nổi bật, nút bật/tắt điều khiển lịch hiển thị theo khoảng thời gian đã cấu hình.

Trong **Tài nguyên Card Studio**, lọc theo loại để so sánh các mẫu trên cùng một bảng. Chọn tên tài nguyên để xem phiên bản, nguồn và nơi đang dùng. Có thể tải ảnh minh họa cho tài nguyên, ảnh bìa cho bộ thiết kế hoặc ảnh sticker từ tab này. Với nhạc và hiệu ứng âm thanh, có thể đính kèm đoạn nghe thử WAV PCM16 mono 44,1 kHz dài 0,1–10 giây. Điền tác giả và giấy phép, xem thử tệp, rồi lưu vào bản nháp. Xuất bản khi muốn cung cấp phiên bản đó cho người dùng danh mục. Tệp minh họa và đoạn nghe thử có phiên bản riêng theo lần công bố mục, còn Studio dựng thiệp từ định nghĩa tài nguyên đã chọn.

1. Để tạo một bộ thiết kế, lưu bản nháp Card Studio bằng tài khoản Admin của bạn. Trong **Danh mục Card Studio**, tạo mục **Bộ thiết kế**, lưu metadata rồi dùng **Lấy bố cục từ bản nháp**. Hệ thống chuẩn hóa bố cục sang bản mẫu và bỏ nội dung cá nhân cùng tham chiếu ảnh riêng.
2. Tải ảnh bìa có quyền công bố, điền thông tin tác giả và giấy phép, kiểm tra bản xem trước máy tính và điện thoại. Chọn lý do rồi nhấn **Xuất bản**. Có thể nhân bản một bộ để tạo phiên bản độc lập.
3. Với sticker, chọn các vị trí được phép, tải PNG, JPEG hoặc WebP từ nguồn có quyền sử dụng rồi chọn **Tĩnh** hoặc **Lắc nhẹ**. Card Studio dùng cùng bản công bố với trang người nhận. Mỗi lần xuất bản chốt phiên bản ảnh để bản nháp và thiệp cũ tiếp tục đọc được sau khi ẩn sticker.
4. Lịch nổi bật dùng múi giờ Việt Nam hoặc UTC. Mốc bắt đầu được tính vào lịch và mốc kết thúc đóng lịch. Khi hai mục cùng vị trí, lịch có mốc bắt đầu gần nhất được ưu tiên. Mỗi bộ xuất hiện một lần trên một trang. Khi bộ bị ẩn, lịch bỏ qua bộ đó và thư viện tiếp tục hiển thị các bộ hợp lệ.

## Quyền, dữ liệu và giới hạn

- Role Admin hiện tại có quyền truy cập các mục nghiệp vụ trên. Sender và khách dùng các luồng hiện hành. Role Creator đã gỡ: migration `032_retire_creator_role` chuyển tài khoản Creator cũ về Sender. Hệ thống kiểm tra quyền trên từng API và xác thực role đang lưu mỗi lần dùng phiên.
- Khóa tài khoản chấm dứt hiệu lực phiên đã mở. Mở khóa cho phép đăng nhập mới. Hai thao tác khóa hoặc hạ quyền đồng thời vẫn phải giữ một Admin hoạt động. Khóa, đổi role, thu hồi phiên và thao tác công bố yêu cầu lý do.
- Yêu cầu quyền riêng tư là hồ sơ xử lý. Việc xóa dữ liệu thật cần được thực hiện theo quy trình riêng. Các màn lịch sử tài chính đọc đơn và quyền đã ghi, rồi nối sang quy trình rà soát hoàn tiền sẵn có.
- Danh mục hỗ trợ các mã nền, hoa văn, khung, font, âm thanh và hiệu ứng mà Card Studio có thể dựng. Tệp âm thanh có mã nằm ngoài bộ dựng của Studio dùng để kiểm tra trong trang tài nguyên. Loại định nghĩa mới cần được hỗ trợ bởi renderer trước khi công bố.
- Mục **Nơi đang dùng** báo số liệu trong tối đa 500 bản nháp, 500 phiên bản thiệp và 100 bộ thiết kế được kiểm tra. Khi đạt giới hạn, đọc số đếm cùng cỡ mẫu được hiển thị.
- JSON phù hợp với một tiến trình. MySQL quản lý phiên bản và khóa giao dịch theo từng bản ghi. Các chế độ theo dõi thanh toán và Journey có thể báo chưa cấu hình. Giá trị 0 xuất hiện khi nguồn đã đọc thành công.

## Nâng cấp và QA

Các migration `025`–`032` thêm nhật ký, trạng thái tài khoản, phiên bản danh mục, quy trình hỗ trợ, kiểm duyệt, lịch nổi bật, Gói thiệp (`031_card_plans`) và gỡ role Creator (`032_retire_creator_role`). Chạy `npm run db:migrate` trên schema QA để đối chiếu trước khi dùng quy trình nâng cấp của môi trường triển khai. Lưu bản dump của schema và dữ liệu cùng kho media tương ứng để thử phục hồi. Fixture MySQL trong `tests/integration/admin-mysql-upgrade.mjs` hỗ trợ ba lượt `seed`, `verify`, `restore` với schema QA loopback được chỉ định rõ.

`node tests/integration/admin-workspace.mjs` mở backend và trình duyệt tại cổng QA độc lập. Có thể đặt `ADMIN_QA_PORT` để chọn cổng khác và `BROWSER_CHANNEL=msedge` để dùng Edge đã cài. `--baseline` chỉ chạy các luồng dữ liệu đối chiếu của tài khoản, thiệp chúc, thiệp mời/RSVP, sticker cũ và đơn lịch sử.
