## Unreleased - Danh mục Card Studio: lịch sử phiên bản dạng bảng, lọc, xem thay đổi và khôi phục bản cũ (2027-01-02)

- Tab Lịch sử phiên bản là bảng: phiên bản, hành động (nhãn màu), người thực hiện (tên, không hiện email), thời gian, lý do. Đánh dấu bản hiện tại và bản đang công bố. Màn hẹp hiện thành từng thẻ.
- Lọc theo hành động và người thực hiện, có chia trang.
- Nút Xem thay đổi liệt kê các trường khác so với phiên bản trước (tên, mô tả, chủ đề, thứ tự, giá, bộ sưu tập, vị trí, thiết kế, ảnh bìa, nhạc, bản quyền); trường ngắn hiện giá trị cũ → mới.
- Nút Khôi phục bản này hỏi lại rồi tạo bản nháp mới từ phiên bản cũ, không tự xuất bản; bản đang công bố giữ nguyên. Nhật ký quản trị ghi hành động Khôi phục bản cũ.
- Máy chủ: thêm đường `POST /api/designs/admin/studio-catalog/:kind/:id/history/:revision/revert`, lịch sử trả thêm tên người thực hiện, lý do và thay đổi. Cần cập nhật Railway trước Hostinger.

## Unreleased - Danh mục Card Studio: trang chi tiết chia tab, xem trước bên cạnh và thanh lưu ở đáy (2027-01-02)

- Trang chi tiết chia tab Nội dung (tên, mô tả, bản quyền), Phân loại (thứ tự, giá, chủ đề, loại thiệp, bộ sưu tập, vị trí), Thiết kế & ảnh bìa (hoặc Ảnh sticker, Tệp tài nguyên) và Lịch sử phiên bản. Lịch sử chỉ tải khi mở tab.
- Đầu trang gom mã (sao chép được), trạng thái, phiên bản, bản công bố, nhãn chỉnh sửa chưa công bố và bộ sưu tập Tết.
- Màn rộng: thông tin bên trái, khung xem trước bên phải đứng yên khi cuộn. Hai nút Máy tính và Điện thoại gộp thành một nút gạt.
- Chủ đề chọn từ danh sách gợi ý (gõ tên hoặc mã), hiện thành nhãn bỏ được, thay cho ô gõ mã cách nhau bằng dấu phẩy. Báo khi chủ đề không có hoặc đã gắn.
- Thanh thao tác luôn ở đáy trang: báo có thay đổi chưa lưu (kèm chấm trên tab có thay đổi), Hủy thay đổi, Ẩn hoặc Khôi phục, Lưu bản nháp, Xuất bản. Xuất bản khi còn thay đổi thì lưu bản nháp trước. Ô lỗi ở tab đang ẩn thì tự mở tab đó.
- Hỏi lại trước khi bỏ thay đổi chưa lưu: về danh sách, đổi loại mục, rời trang, tải lại trang, hoặc dùng thao tác ảnh bìa, nhân bản, lấy bố cục.
- Sticker có mã không còn trong bộ có sẵn không hiện chữ "null" ở khung xem trước.
- Chỉ đổi giao diện: cập nhật Hostinger (sau khi Railway đã có đợt danh sách).

## Unreleased - Danh mục Card Studio: danh sách gọn hơn, lọc nâng cao và thao tác hàng loạt (2027-01-02)

- Mỗi hàng chỉ còn nút Chi tiết và menu ba chấm (Thiết kế thiệp, Xuất bản, Ẩn hoặc Khôi phục, Thêm hoặc bỏ khỏi bộ sưu tập Tết), nên mọi hàng cùng một bố cục.
- Phân trang nâng cao giống Tài nguyên Studio: trang đầu, trang cuối, số trang, ô nhảy tới trang, chọn 10, 25, 50 hoặc 100 dòng mỗi trang. Thanh phân trang nay là mô-đun dùng chung của hai trang.
- Nút Bộ lọc nâng cao: lọc theo chủ đề (kèm số mục), loại thiệp, bộ sưu tập, giá (khi bán lẻ) và có chỉnh sửa chưa công bố. Máy chủ lọc và trả danh sách chủ đề.
- Ô tích chọn đầu mỗi hàng và chọn cả trang. Thanh thao tác hàng loạt cho Xuất bản, Ẩn, Khôi phục (hỏi lý do) và Thêm hoặc bỏ khỏi bộ sưu tập Tết. Hộp xác nhận liệt kê các mục, báo mục bị bỏ qua và mục lỗi.
- Mã UUID chỉ hiện 8 ký tự đầu (rê chuột xem đủ), mã đặt tay hiện nguyên; nút bên cạnh sao chép mã.
- Cần cập nhật Railway (bộ lọc mới, API bộ sưu tập hàng loạt) trước Hostinger.

## Unreleased - Bộ sưu tập Tết trên trang chủ xoay vòng liền mạch (2027-01-02)

- Băng chuyền Bộ sưu tập Tết không còn nhảy ngược về mẫu đầu: tới mẫu cuối thì trượt tiếp sang mẫu đầu, bấm lùi ở mẫu đầu thì sang mẫu cuối. Hai mũi tên luôn bấm được.
- Ít mẫu (ví dụ 3 mẫu trên máy tính) vẫn tự trượt vì danh sách được nối thêm bản sao phía sau. Bản sao ẩn với trình đọc màn hình và phím Tab.
- Chỉ đổi phía web, cập nhật Hostinger là đủ.

## Unreleased - Dễ chỉnh và mở bao lì xì hơn (2027-01-02)

- Chạm vào lời nhắc để lật bao rồi mở nắp, hoặc kéo nắp lên. Bao có nhiều món cho phép chọn từng món theo tên. Hoa mờ dần để dễ nhìn vật phẩm.
- Khi đổi từ hộp sang bao, Studio hiển thị đúng hình dán và hiệu ứng. Quay lại cùng kiểu hộp sẽ khôi phục màu và mẫu hộp đã chọn. Thiệp pop-up bật lên từ miệng bao.
- Tiêu đề đổi màu theo giấy và thu phóng cùng bao. Khi sửa chữ, Studio hiển thị mặt có tiêu đề. Vùng soạn chừa thêm chỗ để kéo thiệp lên.

## Unreleased - Thêm chủ đề sticker Chữ cái (2027-01-02)

- Card Studio có thêm 188 sticker trong chủ đề Chữ cái, gồm 47 mẫu xanh lá, 64 mẫu đỏ vintage, 25 mẫu giấy báo và 52 mẫu nhiều màu. Mỗi mẫu có tên tiếng Việt và tiếng Anh.
- Cập nhật Railway trước Hostinger để máy chủ nhận các mã sticker mới khi lưu thiệp.

## Unreleased - Admin chỉ xem thiệp, không gửi phản hồi thay người nhận (2027-01-02)

- Khi mở thiệp bằng tài khoản quản trị (ví dụ từ nút Mở thiệp trong Admin > Thiệp đã gửi), trang thiệp vẫn xem và đọc lời hồi đáp được, nhưng biểu mẫu gửi lời hồi đáp hoặc xác nhận tham dự được thay bằng dòng báo "Bạn đang xem bằng tài khoản quản trị nên không gửi phản hồi được".
- Máy chủ từ chối gửi lời hồi đáp, sửa lời hồi đáp và gửi xác nhận tham dự từ phiên admin (403). Khách và người gửi dùng như cũ; nếu không đọc được phiên đăng nhập, máy chủ coi như khách.
- Cần triển khai Railway trước Hostinger.

## Unreleased - Gỡ hẳn chủ đề sticker Pixel art (2027-01-02)

- Gỡ chủ đề "Pixel art" cùng 25 sticker đồ ăn pixel khỏi Studio và Danh mục Card Studio của Admin; xóa 25 ảnh PNG (khoảng 280 KB) và câu chữ đi kèm. Tra cứu production ngày 02/01/2027: không bản nháp, thiệp đã gửi hay mẫu thiết kế nào dùng các sticker này.
- Nếu kho dữ liệu còn bản ghi cũ của các sticker hoặc chủ đề này, máy chủ bỏ qua; mã cũ không dùng lại được cho sticker mới.
- Bản nháp khách lưu trong trình duyệt có sticker Pixel art tự bỏ các sticker đó khi mở lại, để vẫn mở và lưu được.
- Cần triển khai Railway trước Hostinger. Upload Hostinger không tự xóa file cũ: có thể xóa tay thư mục `public_html/assets/card-studio/style-stickers/pixel/`.

## Unreleased - "Không gian của tôi" trở lại là link chữ trong header Tết (2027-01-02)

- Sửa lỗi từ PR #115: nút màu Tết tô nền đỏ cho cả "Không gian của tôi". Mục này trở lại là link chữ như các mục menu khác, ở cả chế độ sáng và tối. "Tạo mẫu" và "Đăng nhập" vẫn là nút đỏ.
- Chỉ cần cập nhật Hostinger.

## Unreleased - Bỏ ảnh dê ẩn ở đầu trang chủ (2027-01-02)

- Trang chủ không còn thẻ ảnh dê luôn bị ẩn trong phần đầu trang Tết. Trước đây trình duyệt vẫn tải ảnh này (khoảng 28-64 KB mỗi lượt) dù không hiện.
- Giữ nguyên các file `tet-hero-goat-*.webp`. Bản 800 vẫn là ảnh xem trước khi chia sẻ link trang chủ.
- Chỉ cần cập nhật Hostinger.

## Unreleased - Admin chọn mẫu cho bộ sưu tập Tết trên trang chủ (2027-01-02)

- Trong Danh mục Card Studio > Bộ thiết kế, admin có ô "Đưa vào bộ sưu tập Tết" trong form sửa mẫu, và lệnh đưa vào/bỏ khỏi trong menu ba chấm của từng hàng. Hàng có mẫu đã chọn hiện nhãn "Bộ sưu tập Tết".
- Lựa chọn lưu vào bản nháp. Trang chủ chỉ đổi sau khi admin Xuất bản mẫu đó.
- Bộ sưu tập Tết trên trang chủ hiện các mẫu admin đã chọn (tối đa 8, theo Thứ tự), chỉ hiện mặt thiệp chính. Nếu chưa có mẫu nào được chọn, trang chủ hiện hai bộ Tết cũ. Bỏ các ô trống viền nét đứt; khi ít mẫu thì canh giữa.
- Cần triển khai máy chủ (Railway) trước Hostinger. Không cần chuyển đổi dữ liệu.

## Unreleased - Cải thiện cỡ chữ trong Card Studio (2027-01-02)

- Với chữ thẳng tự thêm, kéo cạnh ngang hoặc dọc để đổi khung và giữ cỡ chữ đã đặt. Kéo góc để phóng to hoặc thu nhỏ cả chữ và khung.
- Khi tăng cỡ chữ, nội dung tự xuống dòng theo chiều rộng hiện có và khung nới cao nếu còn chỗ. Khi giảm cỡ chữ, khung giữ nguyên kích thước và vị trí. Nếu chữ phải hiển thị nhỏ hơn, bảng thuộc tính cho biết cả cỡ đã đặt và cỡ thực tế.
- Trên giấy chữ nhật, chữ tự thêm trong khung thấp có thể dùng khoảng trống xung quanh. Mở mẫu cũ không tự ghi lại bố cục. Bạn có thể chọn Nới khung chữ để chỉnh khung.

## Unreleased - Tối ưu tải trang và trình tạo thiệp (PR #116, 2027-01-02)

- Khám phá ưu tiên dựng các mẫu gần vùng đang xem. Trang chủ dùng lại danh mục mẫu và giữ chỗ cho bộ sưu tập Tết để giảm xê dịch bố cục.
- Trình tạo thiệp tải danh mục song song với mã giao diện. Người dùng có thể chỉnh nội dung trong lúc bộ chọn nhãn dán chờ danh sách chủ đề.
- Biểu mẫu đăng nhập, danh sách trong Studio và thống kê quản trị có thể hiển thị trước khi các phần phụ tải xong.
- Máy chủ hỗ trợ gzip cho danh mục công khai. Không cần chuyển đổi dữ liệu.

## Unreleased - Sửa lỗi giao diện Tết 2027 (PR #115): màu nút, hộp thoại Tạo mẫu, phát nhạc (2027-01-02)

- Màu nút Tết (đỏ, viền vàng) chỉ bật trong khung Tết như nền Tết: tự tắt sau 21/2/2027, ngày 22/2 nút trở về màu thường. Trước đó quy tắc không gắn ngày nên hết Tết vẫn giữ.
- Nút nằm trong thiệp (trang hồi đáp, xác nhận tham dự, khung thiết kế, phong thư, xem thiệp) giữ màu theo thiệp, không bị màu Tết đè. Trước đó khách mở thiệp mời thấy nút xác nhận tham dự màu kem/đỏ thay vì màu của thiệp.
- Viền vàng chỉ áp cho nút của app (.btn, .app-button, .landing-button, nút nổi), không áp cho mọi nút (ô màu, ô lựa chọn, nút Thêm trang trong Studio giữ viền riêng).
- Hộp thoại Tạo mẫu của admin hiện lại tên loại thiệp và gợi ý "Bắt đầu với thiệp chúc/thiệp mời trắng", thay cho lời chào của người gửi.
- Nhạc công khai: Range sai dạng hoặc xin nhiều đoạn được bỏ qua và trả cả tệp (200) thay vì lỗi 416; chỉ trả 416 khi đoạn xin nằm ngoài cỡ tệp. Áp dụng chung cho tệp riêng tư.
- Giữ nguyên độ ưu tiên CSS của màu nút Tết như bản gốc: nút Đăng nhập/Đăng ký ở chế độ tối mùa Tết vẫn dùng nền chuyển màu (sửa lỗi CI auth-dark-style).
- Triển khai: có sửa máy chủ (src/shared/asset-response.mjs), deploy Railway trước rồi Hostinger.

## Unreleased - Studio: tab Lời hồi đáp trên canvas, nút Vừa khung, ô nhập nhẹ hơn (2027-01-02)

- Thanh Phong thư / Thiệp chính phía trên canvas có thêm tab "Lời hồi đáp" khi thiệp đã bật lời hồi đáp (thiệp mời: đã bật xác nhận tham dự). Bấm là mở thẳng trang hồi đáp và mục soạn bên trái.
- Ở trang Lời hồi đáp: thanh thu phóng, dải trang và nút Chọn nhiều ẩn đi vì không dùng được ở đây; dòng gợi ý ghi trang tự co vừa khung. Sửa lỗi quay lại trang hồi đáp bị lệch xuống và hụt mép dưới: Studio căn lại đến khi bố cục đứng yên, dừng ngay khi người dùng tự cuộn.
- Thanh thu phóng có nút "Vừa khung" luôn thấy cạnh ô phần trăm (màn lớn); màn nhỏ vẫn chọn Vừa trong danh sách mức.
- Thống nhất tên gọi "Lời hồi đáp" trong trình soạn: nút "Cài đặt lời hồi đáp" ở tiện ích Xác nhận tham dự, danh sách phần của thiệp mời ở màn chọn loại thiệp.
- Trạng thái lưu chỉ ghi "Đã lưu"; chú thích khi rê chuột ghi giờ lưu, không còn số phiên bản (r85).
- Trang hồi đáp người nhận thấy: ô nhập thành dòng viết trên nền giấy nhạt với nét kẻ dưới, không còn khung viền bao quanh như biểu mẫu. Cỡ ô giữ nguyên nên thiệp có hình (tim, tròn…) không đổi bố cục.
- Triển khai: chỉ đổi frontend, upload Hostinger.

## Unreleased - Studio: mục Lời hồi đáp gọn hơn, chia tab Nội dung và Giao diện (2027-01-01)

- Tiện ích: khi đang sửa một mục, hàng nút các mục thu thành một dòng "‹ Tiện ích / Lời hồi đáp"; bấm dòng đó để mở lại và đổi mục. Vào Tiện ích từ thanh bên thì hàng nút vẫn mở sẵn. Điện thoại vẫn dùng ô chọn như cũ.
- Lời hồi đáp chia hai tab Nội dung và Giao diện thay cho hai mục gập dài; tab đang mở được giữ khi quay lại.
- Ô chữ không còn để trống: chưa sửa thì hiện mờ đúng chữ đang có trên thiệp (Lời hồi đáp, Tên của bạn, Lời đáp, Gửi lời đáp; thiệp mời dùng chữ xác nhận tham dự) kèm nhãn "Mặc định"; đã sửa thì có nút "Khôi phục". Chữ mặc định không được lưu vào thiệp, nên người nhận xem tiếng Anh vẫn thấy bản tiếng Anh.
- Thiệp mời: ba nhãn lựa chọn tham dự gộp vào mục gập "Nhãn lựa chọn tham dự", tự mở khi đã có nhãn riêng.
- Màu giấy, màu chữ, màu nhấn thành ba ô màu trên một hàng, hiện màu đang dùng (kể cả màu lấy theo thiệp chính, viền nét đứt); bấm ô nào mới mở bảng màu của ô đó, có nút "Theo thiệp chính".
- Đầu tab Giao diện ghi rõ đang dùng font, màu, họa tiết của thiệp chính hay đã có giao diện riêng, kèm nút "Dùng lại thiết kế thiệp chính".
- Triển khai: chỉ đổi frontend, upload Hostinger.

## Unreleased - Giao diện Tết Đinh Mùi và trải nghiệm tạo thiệp (2027-01-01)

- Cập nhật trang chủ Tết với phần giới thiệu thiệp mời, thiệp chúc, thiệp tương tác dùng thử và hướng dẫn tạo thiệp trong ba bước.
- Làm mới trang Về chúng tôi, hộp thoại chọn loại thiệp và màu sắc thanh điều hướng ở chế độ sáng và tối.
- Thêm viền hồi văn trong Card Studio. Trình phát đĩa than gọn hơn, hỗ trợ tua lùi hoặc tiến 5 giây. Máy chủ hỗ trợ tải từng phần tệp nhạc để tua khi phát.

## Unreleased - Studio trên màn hình thu gọn (2027-01-01)

- Khi xoay ngang, thu gọn bảng để chuyển công cụ sang cạnh thiệp. Tab đang chọn vẫn hiện khi thay đổi chiều rộng. Thư viện sticker chừa vùng thao tác và giữ nút thêm trang trong tầm nhìn.
- Có thể nhấn giữ phần tử để mở menu. Kéo lớp hoặc trang sát mép sẽ tự cuộn tới các mục ngoài khung.
- Thu gọn hộp xem trước và biểu mẫu công khai. Trên màn hình hẹp, người quản trị chọn loại thiệp và ảnh bìa ở nút tùy chỉnh bên cạnh tiêu đề.

## Unreleased - Chỉnh lớp, trang và thao tác trên thiệp (2027-01-01)

- Chọn lớp bị che bằng Alt và nhấp chuột, mở menu bằng chuột phải hoặc Shift + F10. Đường căn mép, tâm và khoảng cách đều hiện khi kéo. Có thể giữ Alt để bỏ căn tự động.
- Thu phóng quanh điểm đang xem bằng hai ngón tay hoặc Ctrl/⌘ và con lăn. Có thể nới khung chữ, đổi tên lớp, xem trước và sắp xếp các lớp và trang. Tên lớp chỉ dùng trong bản nháp.
- Chuyển hình dán phù hợp giữa mặt gói và sticker mở riêng. Studio hỏi trước khi bỏ ghi chú.
- Từ biểu mẫu công khai, có thể thêm trường còn thiếu trên thiệp rồi trở lại biểu mẫu. Đóng Xem trước giữ vị trí và vùng chọn của trình soạn.
- Cập nhật trình soạn và máy chủ cùng nhau để lưu tên lớp và loại chúng khỏi bản gửi, bản tặng lại và mẫu công khai.

## Unreleased - Chỉnh sửa và lưu thiệp trong Studio (2027-01-01)

- Khi chạm vào chữ, Studio giữ trạng thái bảng công cụ và chặn thao tác xóa nhầm. Thanh chỉnh sửa và thư viện hình dán vừa hơn trên màn hình nhỏ.
- Studio cảnh báo khi dán quá giới hạn, tự căn chữ trong khung, tôn trọng khóa lớp và hoàn tác theo từng lượt nhập. Ảnh thu nhỏ của trang đầu giữ đúng nội dung khi đổi trang.
- Chọn thiệp trong gói rồi bấm Sửa thiệp để chỉnh, hoặc kéo để đổi vị trí. Mỗi kiểu gói chỉ hiện tùy chọn thiết kế phù hợp.
- Bản đã sửa có thể lưu lại sau khi máy chủ từ chối dữ liệu. Công khai mẫu nằm trong Thao tác khác, báo sớm phần còn thiếu và nhắc trước khi bỏ thông tin chưa lưu.

## Unreleased - Cấu trúc 3D của các kiểu gói thiệp (2027-01-01)

- Hộp, sổ, cuộn thư, gói có tem xé và thiệp hai cánh có cạnh khi xoay ngang. Bìa sổ mang theo hình dán khi lật, cuộn giấy có tiết diện tròn và chuyển động theo chiều kéo.
- Chỉnh nếp gập bao lì xì, giữ vị trí thiệp đã xoay khi kéo và che nội dung ở mặt sau phong thư.

## Unreleased - Kéo sticker giữa hai mặt và đóng mở gói thiệp (2027-01-01)

- Khi mở ngăn kéo, cuộn thư, phong bì hoặc bao lì xì, người soạn có thể kéo sticker qua lại giữa hai mặt đang lộ. Thả hình để đổi mặt, giữ nguyên góc xoay và hoàn tác trong một bước.
- Khay, tay nắm và vật phẩm trượt cùng nhau. Khi đóng phong bì trong trình soạn, thiệp thu vào trước khi nắp gập lại.

## Unreleased - Sắp xếp mặt trong gói và giữ trạng thái bảng công cụ (2027-01-01)

- Trên máy tính, nút ở chân thanh công cụ đóng và mở bảng chỉnh sửa. Chuyển tab giữ trạng thái người dùng đã chọn.
- Thiệp mời có nhóm Vật phẩm. Người soạn kéo hoặc dùng phím mũi tên để di chuyển các món bên trong gói, kể cả qua gáy sổ. Sticker trang trí được dán vào mặt đang xem.
- Tặng lại hay chuyển bản nháp thành mẫu sẽ bỏ tiêu đề riêng trên bao lì xì. Mẫu soạn trực tiếp và bản gốc giữ tiêu đề.
- Trình soạn, trình xem và máy chủ cần cập nhật cùng nhau để lưu vị trí tương đối và nhận diện sticker mặt trong.

## Unreleased - Nhiều sticker kèm theo và cách mở vật phẩm (2027-01-01)

- Thiệp chúc có nhóm Vật phẩm. Thêm sticker mới giữ lại các sticker trước đó, mỗi hình có ghi chú, góc xoay, kích thước và thứ tự lớp riêng. Người nhận có thể mở từng hình hoặc dùng mũi tên để xem lần lượt.
- Bao lì xì có sticker cho người nhận chọn từng món. Các kiểu gói hiển thị đúng kích thước và góc xoay sticker, đồng thời chừa chỗ cho tay kéo ngăn kéo. Sửa hiện tượng nắp phong thư, nắp hộp và bìa sổ che nội dung trên WebKit.
- Cập nhật đồng bộ trình soạn, trình xem và bộ kiểm tra dữ liệu phía máy chủ. Thiệp cũ tiếp tục dùng vị trí sticker đầu tiên. Các sticker bổ sung được lưu riêng theo mã của từng vật phẩm trong phong thư.

## Unreleased - Hiển thị và xoay sticker tự tải trong Card Studio (2027-01-01)

- Khi mở sticker kèm theo do người gửi tải lên, ảnh nổi trực tiếp trên nền thiệp. Ghi chú nằm ngang dưới ảnh nếu có.
- Ảnh thu nhỏ, vật phẩm trong gói, bản xem trước và trang người nhận cùng dùng góc xoay đã chọn. Người soạn có thêm thanh Góc xoay cho sticker tải lên trên bì và có thể sử dụng tay nắm khi bị dấu niêm che.

## Unreleased - Chỉnh phong thư và công khai mẫu trong Card Studio (2027-01-01)

- Chuyển bảng giữ phong thư đang mở. Bấm một lần để chọn sticker trên bì, bấm hai lần để mở thư, hoặc bấm một lần vào vùng trống.
- Các mục giấy và chất liệu chia đều theo hàng. Admin mở mẫu có sẵn qua liên kết chọn loại thiệp cũng vào trình soạn mẫu.
- Creator có thể gửi duyệt bản nháp từ thiệp trống hoặc mẫu hệ thống. Danh sách bản nháp và nút Công khai mẫu dùng cùng quy tắc nguồn. Ảnh đi kèm mẫu hệ thống được loại khỏi danh sách ảnh cá nhân gửi duyệt.

## Unreleased - Kéo phần tử và hiển thị lời hồi đáp theo dáng giấy (2027-01-01)

- Khi kéo ảnh, chữ, sticker hoặc cả nhóm trên giấy có hình, các lớp còn lại giữ vị trí và kích thước. Người soạn có thể tận dụng hai cánh và phần chóp của giấy trái tim.
- Nền làm dịu họa tiết của lời hồi đáp bám theo đường cắt giấy và chừa viền in.
- Cập nhật cùng lúc trình soạn, trình xem và bộ kiểm tra dữ liệu trên máy chủ. Trường tùy chọn `paperLayout` đánh dấu các trang đã lưu theo tọa độ giấy.

## Unreleased - Tài nguyên Card Studio trong admin: chọn nhiều mục, kiểm tra nơi đang dùng trước khi ẩn (2027-01-01)

- Bảng `/admin/studio-resources` có cột ô chọn và ô "chọn cả trang". Mục đã chọn vẫn giữ khi chuyển trang; đổi bộ lọc hoặc tab loại thì bỏ chọn hết để không thao tác nhầm trên mục không còn thấy.
- Khi có mục được chọn, hiện thanh "Đã chọn N tài nguyên" với các nút Xuất bản / Ẩn / Hiện lại kèm số mục phù hợp từng thao tác, và nút "Bỏ chọn". Mục không hợp với thao tác được bỏ qua và báo trước.
- Bảng xác nhận liệt kê các mục sẽ đổi. Không còn ô chọn lý do: bấm "Xác nhận" thì hỏi lại "Chắc chắn ẩn N tài nguyên?" để admin chốt lần hai, có nút "Quay lại". Nhật ký audit ghi lý do "Điều chỉnh vận hành" cho thao tác hàng loạt.
- Trước khi ẩn (cả hàng loạt lẫn nút Ẩn trên từng hàng) trang kiểm tra nơi đang dùng và hiện số mẫu thiệp, bản nháp, thiệp đã gửi cho từng tài nguyên. Kèm ghi chú: chỉ gỡ khỏi danh sách chọn trong Card Studio, thiệp đã tạo, bản nháp và mẫu thiệp đang dùng không bị ảnh hưởng. Nút xác nhận ẩn chỉ bật sau khi kiểm tra xong (lỗi kiểm tra vẫn cho tiếp tục).
- Sau khi chạy, trang báo kết quả từng mục. Mục đã bị người khác sửa trước đó được bỏ qua và báo lại, không ghi đè.
- Trang chi tiết tài nguyên thêm "Người cập nhật cuối" và "Nguồn và giấy phép"; lịch sử phiên bản hiện tên người sửa (không xem được danh sách quản trị viên thì hiện mã tài khoản).
- API mới: `POST /api/designs/admin/studio-catalog/bulk/resource/{publish|hide|restore}` (tối đa 100 mục, mỗi mục có `expectedRevision` riêng, một lý do audit, trả kết quả từng mục) và `POST /api/designs/admin/studio-resources/usage` (đếm nơi đang dùng cho nhiều tài nguyên trong một lần đọc).
- Test: ẩn hàng loạt không chặn thiệp và bản nháp đã dùng tài nguyên đó, chỉ chặn lần chọn mới.
- Triển khai: đổi cả backend và frontend, không có migration. Deploy Railway trước, rồi upload Hostinger.

## Unreleased - Trang Tài nguyên Card Studio trong admin: bảng phẳng, tab theo loại, phân trang đầy đủ (2027-01-01)

- `/admin/studio-resources` chuyển từ danh sách thẻ bo góc sang bảng phẳng (chỉ đường kẻ mảnh giữa các hàng), mỗi hàng còn khoảng 45px; tên và mã tài nguyên cùng một dòng, tiêu đề trang nhỏ lại, bộ lọc gọn trên một hàng.
- Tab theo loại kèm số đếm (Tất cả, Nền, Hoa văn, Khung ảnh, Phông chữ, Nhạc, Âm thanh, Hiệu ứng) thay cho ô chọn loại; đang xem một loại thì bỏ cột Loại.
- Tìm kiếm và lọc trạng thái tự áp dụng (bỏ nút "Tìm"), có nút "Xóa lọc".
- Phân trang: hiện "1–25 trên 239 tài nguyên", chọn 10/25/50/100 dòng (mặc định 25), có trang đầu/cuối, số trang và ô "Đến trang".
- Sắp xếp theo tên (theo ngôn ngữ admin đang dùng) hoặc ngày cập nhật bằng cách bấm tiêu đề cột; bấm lần ba về thứ tự mặc định.
- Trạng thái dạng huy hiệu màu: "Đã xuất bản" xanh, "Bản nháp" xám, "Đã ẩn" cam; phiên bản hiện gọn "v3"; nhãn "Có chỉnh sửa chưa công bố" khi bản nháp khác bản đang xuất bản.
- Bộ lọc, sắp xếp, cỡ trang và trang hiện tại nằm trên URL, tải lại hoặc gửi link vẫn giữ cách xem.
- API `GET /api/designs/admin/studio-catalog` nhận thêm `size` (10/25/50/100) và `sort=name-asc|name-desc`, trả `typeCounts` khi `kind=resource`. Không gửi `size` thì giữ 10 dòng như cũ, nên các trang quản trị khác không đổi.
- Dark mode: số trang đang xem trên thanh phân trang admin (cả `/admin/gifts`) dùng màu tương phản rõ hơn.
- Triển khai: đổi cả backend và frontend, không có migration. Deploy Railway trước, rồi upload Hostinger.

## Unreleased - Form lời đáp trên thiệp tim không còn đè lên viền (2027-01-01)

- Thiệp tim có hoa văn (chấm bi, kẻ...) lót một lớp nền nhạt dưới form lời đáp cho dễ đọc. Lớp nền này trước đây là hình chữ nhật kéo xuống tận nút "Gửi lời đáp", nên ở mũi tim (chỗ hẹp dần) nó đè lên viền tim, rõ nhất với viền da báo.
- Lớp nền giờ chỉ phủ phần rộng có các ô nhập; nút Gửi ở mũi tim vẫn có nền riêng. Thiệp chữ nhật và các hình khác không đổi.
- Triển khai: chỉ đổi frontend, đi cùng đợt upload Hostinger.

## Unreleased - Trang SEO có hàng mẫu gợi ý và nút sao chép lời chúc (2027-01-01)

- Ngay dưới đầu trang thêm hàng "Mẫu gợi ý": 3 mẫu thật từ thư viện khớp loại thiệp và dịp của trang (Thiệp cưới → thiệp mời cưới, Lời chúc sinh nhật → thiệp chúc sinh nhật, Hướng dẫn → 3 mẫu đầu thư viện), thẻ giống Khám phá với "Dùng bộ này" và "Xem thử"; link "Xem tất cả mẫu" tới đúng bộ lọc.
- Hàng này ẩn trong HTML dựng sẵn và chỉ hiện khi tải được mẫu; thư viện lỗi hoặc không có mẫu khớp thì trang vẫn hiển thị như cũ.
- Mỗi lời chúc mẫu có nút "Sao chép": bấm là chép lời chúc, nút đổi thành "Đã chép" trong 2 giây; trình duyệt không cho chép thì nút không hiện.
- Bỏ link "English"/"Tiếng Việt" trong đầu trang `/thiep-sinh-nhat` và `/en/birthday-cards`; hai bản vẫn nối nhau qua hreflang trong `<head>` cho Google, người dùng đổi bằng nút VI/EN trên đầu trang (mở đúng bản kia của trang).
- Triển khai: chỉ đổi frontend, đi cùng đợt upload Hostinger.

## Unreleased - Logo chân trang ngang với tiêu đề các cột (2027-01-01)

- Chữ "momevia." ở chân trang được kéo lên 0,2em (khoảng 9px) để thân chữ ngang mép trên các tiêu đề "Khám phá", "Thông tin"…; trước đó chữ viết thường không có nét cao nên trông thấp hơn.
- Triển khai: chỉ đổi frontend, đi cùng đợt upload Hostinger.

## Unreleased - Trang theo dịp và bài viết SEO dùng giao diện Tết và bố cục mới (2027-01-01)

- 6 trang `/thiep-sinh-nhat`, `/thiep-moi-sinh-nhat`, `/thiep-cuoi`, `/en/birthday-cards`, `/huong-dan-tao-thiep-online`, `/loi-chuc-sinh-nhat` dùng nền Tết như Trang chủ, Khám phá, Về chúng tôi (cả HTML dựng sẵn cho Google); hết 21/2/2027 tự về nền hồng tím.
- Đầu trang: đường dẫn trang nằm trong khối đầu trang, thêm nhãn nhỏ "… · Momevia", nút chính và 3 ý ngắn (Thêm ảnh và nhạc, Gửi bằng một đường link, Người nhận không cần tài khoản); trang bài viết cũng có khối đầu trang kèm hình phong thư.
- Các bước làm thiệp thành 3 thẻ đánh số; lời chúc mẫu thành thẻ trích dẫn 2 cột; trang hướng dẫn chia 5 thẻ; trang lời chúc chia 4 nhóm người nhận; lời khuyên cuối bài thành ô gợi ý.
- Câu hỏi thường gặp thành khung mở/đóng có mũi tên; "Xem thêm" thành thẻ link; cuối trang thêm khối "Bắt đầu với một lời chúc thật riêng." với nút tới đúng thư viện mẫu của trang.
- Nội dung chữ, tiêu đề H1/H2 và link nội bộ giữ nguyên cho SEO; chế độ tối thường (sau Tết) chỉnh màu biểu tượng cho đủ sáng.
- Triển khai: chỉ đổi frontend, đi cùng đợt upload Hostinger.

## Unreleased - Bỏ link "Tạo thiết kế mới" ở đầu trang Khám phá (2027-01-01)

- Đầu trang Khám phá chỉ còn tiêu đề và câu phụ đề; link "Tạo thiết kế mới" trùng với nút "Tạo mẫu" trên thanh đầu trang (cùng mở `/design/new`) nên được bỏ. Chân trang vẫn giữ link này trong cột "Khám phá".
- Triển khai: chỉ đổi frontend, đi cùng đợt upload Hostinger.

## Unreleased - Chuyển link theo dịp xuống chân trang (2027-01-01)

- Bỏ hàng link "Thiệp chúc sinh nhật · Thiệp mời sinh nhật · Thiệp mời cưới" ở mục "Hôm nay có dịp gì?" của Trang chủ, và hai hàng link dịp/bài viết dưới tiêu đề trang Khám phá.
- Chân trang thêm cột "Thiệp cho các dịp" (sau cột "Khám phá") gồm 3 trang dịp và 2 bài viết hướng dẫn; khổ 901–1100px chân trang chia 3 cột × 2 hàng cho chữ khỏi xuống dòng.
- Trang dựng sẵn cho Google (Trang chủ, Khám phá, Về chúng tôi, các trang dịp và bài viết) có sẵn cột này trong HTML nên vẫn giữ link nội bộ khi chưa chạy JS; trang chạy JS dựng lại đủ chân trang như cũ.
- Triển khai: chỉ đổi frontend, đi cùng đợt upload Hostinger.

## Unreleased - Gỡ Studio khỏi tài khoản admin (2027-01-01)

- Tài khoản admin không còn Studio (`/studio`): mở `/studio` hoặc trang con (`/studio/inbox`, `/studio/card-plan/...`, `/studio/creator`) đều tự chuyển về Quản trị (`/admin`). Đăng nhập xong (email, Google, Zalo) admin vào thẳng `/admin`, trừ khi đang quay lại một trang cụ thể.
- Bỏ link Studio trong menu tài khoản ("Món quà của tôi") và menu điện thoại của admin; trang Khám phá không hiện mục "Thiệp đang chỉnh sửa" cho admin; nút quay lại trong Studio thiết kế của admin, trang "Đã đăng nhập", trang xác minh email và trang Phiên đăng nhập dẫn về Quản trị.
- Thiệp nháp và thiệp đã gửi admin tự tạo trước đây vẫn còn trong dữ liệu, chỉ không có chỗ xem trên giao diện. Tài khoản người gửi không đổi.
- Triển khai: chỉ đổi frontend, đi cùng đợt upload Hostinger.

## Unreleased - Đăng nhập và Đăng ký đồng bộ giao diện Tết với Trang chủ, Khám phá, Giới thiệu (2027-01-01)

- Trong mùa Tết (đến hết 21/2/2027), `/login` và `/register` dùng chung header kem có viền hoa văn, thanh thông báo đỏ có mây vàng và nút "Đăng nhập" đỏ như Trang chủ, Khám phá, Giới thiệu; trước đó hai trang này dùng header Tết phụ và nền hồng tím.
- Giao diện sáng: nền kem Tết (bỏ họa tiết dấu sao), khung hiển thị bên trái chuyển từ hồng oải hương sang kem vàng, tiêu đề và link đỏ sẫm, chữ nâu, ô nhập viền nâu vàng, nút "Đăng nhập"/"Tạo tài khoản" và nút "Khám phá" trong khung hiển thị màu đỏ. Tương phản chữ từ 6,6:1 đến 12,5:1, viền ô nhập 3,7:1.
- Giao diện tối: dùng bảng sơn mài của mùa Tết, tiêu đề biểu mẫu vàng kem như các trang Tết.
- Từ 22/2 hai trang tự về giao diện cũ.
- Triển khai: chỉ đổi frontend, đi cùng đợt upload Hostinger.

## Unreleased - Chế độ tối mùa Tết dùng tông sơn mài, không dùng màu tím đến hết 21/2 (2027-01-01)

- Chế độ tối ở Trang chủ, Khám phá, Giới thiệu và Studio dùng một bảng màu sơn mài: nền nâu đỏ sẫm, tiêu đề và link vàng kem, nút đỏ. Trước đó header dùng gradient tím của chế độ tối chung nằm trên nền nâu, tiêu đề hồng cam và link hồng tím nên lệch tông.
- Header tối cùng màu với nền trang, viền hoa văn dưới header chuyển sang vàng nhạt; dòng chữ nhỏ trên tiêu đề, link chữ (Tạo thiết kế mới, các link dịp và bài viết), nút Bỏ lọc, lời chào trong Studio và ô avatar theo vàng kem của Tết.
- Các cặp chữ/nền mới đạt tương phản từ 6,5:1 (chữ kem trên nút đỏ) đến 14:1.
- Trong mùa Tết (cờ `data-tet-home`, tắt sau 21/2/2027 giờ Việt Nam) chế độ tối ở mọi trang còn lại (Đăng nhập, Đăng ký, Khôi phục tài khoản, trang lỗi, chân trang, Admin, công cụ Studio…) cũng bỏ tông tím: nền, khung, ô nhập, nút chính, nút hỗ trợ nổi, số trang đang chọn, khung hiển thị bên trái trang đăng nhập và thẻ số liệu nổi bật của Admin chuyển sang nâu đỏ, vàng kem và đỏ. Màu thanh trình duyệt trên điện thoại (`theme-color`) cũng theo nền sơn mài.
- Từ 22/2 bảng màu tím của chế độ tối tự dùng lại, không cần sửa code; trang đang mở qua nửa đêm cũng đổi theo. Hình minh họa phong bì và thiệp giữ màu gốc.
- Triển khai: chỉ đổi frontend, đi cùng đợt upload Hostinger.

## Unreleased - Gỡ 9 ảnh Tết không còn dùng khỏi web/assets (2027-01-01)

- Xóa `tet-collection-cloud.webp`, `tet-collection-longevity.webp`, năm ảnh dáng dê `tet-hero-goat-blink/cheer/pull/ready/relaxed.webp`, `tet-hero-ingots.webp` và `tet-hero-kumquat.webp` (khoảng 266 KB): không trang, script hay test nào còn gọi tới; ảnh hero dê `tet-hero-goat-360/520/800/1100.webp` và ảnh header Tết vẫn giữ.
- Triển khai: chỉ đổi frontend. Upload Hostinger giải nén chồng nên không tự xóa file cũ; muốn gỡ hẳn thì xóa tay 9 file này trong `public_html/assets/` (để lại cũng không ảnh hưởng).

## Unreleased - Header Tết đồng bộ cho Trang chủ, Khám phá, Giới thiệu và Studio (2027-01-01)

- Header Tết ở trang chủ, Khám phá và Giới thiệu: logo giữ hình gradient gốc (bỏ bộ lọc tô đỏ), chữ "momevia" màu mận và dấu chấm đỏ như header Tết ở các trang khác, ở cả chế độ tối.
- "Không gian của tôi" là link chữ như các mục khác, không còn khung nền đỏ với chữ đỏ sẫm khó đọc, và nằm trên một dòng; chỉ nút Đăng nhập vẫn là nút đỏ.
- Chế độ tối: con chim cạnh mục đang mở ("Trang chủ") không còn bị thay bằng ô vuông hồng.
- Hàng menu chỉ chừa chỗ cho con chim ở mục đang mở (trước chừa cả ba mục), nên cụm nút bên phải không còn tràn ra ngoài khung 32px: lề phải bằng lề trái như header ở các trang khác.
- Trang tổng quan Studio (`/studio`) dùng cùng header Tết với Trang chủ, Khám phá và Giới thiệu. Các trang con `/studio/...` giữ header cũ vì nội dung dùng khung `.section` mà giao diện Tết sẽ đổi nền.
- Nội dung trang tổng quan Studio dùng nền kem Tết như Khám phá và Giới thiệu (bỏ nền tím và hoa văn dấu sao): tiêu đề đỏ sẫm, nút "Tạo thiết kế mới" đỏ, nút phụ và nút "Thử lại" nền kem viền vàng, mục đang chọn ở thanh bên và ô đếm chuyển sang đỏ/kem, ô tìm kiếm, khung trống và đường kẻ dòng dùng màu Tết, ở cả chế độ tối.
- Thanh thông báo đỏ có mây vàng (trước chỉ ở Trang chủ) dùng chung cho mọi trang Tết; Khám phá và Giới thiệu không còn thanh tím sẫm. Chữ thông báo vẫn theo từng trang.
- Nền Tết chỉ bật đến hết 21/2/2027 (giờ Việt Nam); từ 22/2 Trang chủ, Khám phá, Giới thiệu và Studio quay về nền hồng tím như cũ, thanh thông báo về câu thường. Khung ngày nằm một chỗ ở `web/js/shared/marketing/tet-theme.js`, dùng chung cho màu header, mùa "tet", class nền `is-tet-public` và trang dựng sẵn; trang đang mở qua nửa đêm cũng tự đổi.
- Trang dựng sẵn cho Hostinger lấy nền Tết theo ngày build: build trước 22/2 thì từ 22/2 trình duyệt vẫn tự gỡ nền Tết sau khi tải, nên nên build lại Hostinger sau 22/2 để khỏi chớp màu Tết lúc mở trang.
- Triển khai: chỉ đổi frontend, đi cùng đợt upload Hostinger.

## Unreleased - Form hồi đáp gọn trong thiệp có hình, mỗi người nhận một lời đáp, các trang thiệp bằng nhau (2027-01-01)

- Trang hồi đáp và xác nhận tham dự của thiệp có hình (tim, tròn, bầu dục, vuông, sao, tam giác) giữ đúng hình thiệp, form nằm trong vùng an toàn của từng hình thay vì chừa lề như thiệp chữ nhật (trước đây ô nhập và nút tràn ra ngoài viền tim). Khi thiệp có hình, nhãn ô chuyển thành chữ gợi ý trong ô (trình đọc màn hình vẫn đọc nhãn), nút lựa chọn tham dự bỏ biểu tượng; riêng thiệp tim, nút Gửi lời đáp nằm thấp ở mũi tim, dưới các ô nhập; form vẫn cao hơn thì thu nhỏ đều tới 75%, còn dài nữa thì cuộn bên trong hình với lớp mờ ở đáy. Cỡ chữ ô nhập vẫn 16px nên iPhone không tự phóng to. Thiệp chữ nhật không đổi.
- Hộp thư lời đáp của người gửi: lời đáp dài hơn 4 dòng được thu gọn, có nút "Xem tiếp" / "Thu gọn"; lời đáp ngắn giữ nguyên. Người nhận vẫn viết tối đa 1000 ký tự như trước.
- Thiệp nhiều trang có trang chi tiết hoặc hồi đáp: mọi trang trong trình xem dùng cùng một khung và cùng vị trí (thiệp sát trên, hàng nút ngay dưới), trang đầu không còn to hơn hay nằm thấp hơn trang cuối.
- Trang người nhận thiệp nhiều trang: trang cuối có phần hồi đáp nối bên dưới cũng giữ hàng nút "Chia sẻ" + mũi tên tròn như các trang trước, thay vì đổi sang nút chữ "Trang trước" và hiện lại nút nổi "Chia sẻ lên story" ở góc.
- Mỗi người nhận chỉ gửi được một lời đáp cho mỗi thiệp: người nhận có tên trong danh sách (đường link riêng) và thiệp gửi một người. Máy chủ từ chối lời đáp thứ hai (409, `errors.gift.replyAlreadySent`) ở cả kho JSON, MySQL và đường gửi cũ; trang thiệp trả thêm `replied` để form đóng sẵn với lời nhắn đã gửi. Link dùng chung không định danh người nhận nên chỉ giới hạn mỗi trình duyệt một lần.
- Trước khi gửi, người nhận được hỏi lại qua hộp thoại xác nhận (lời đáp không sửa được sau khi gửi; xác nhận tham dự vẫn đổi được trước giờ sự kiện). Bản xem trước trong Studio không hỏi. CSS hộp thoại xác nhận chuyển từ `admin-console.css` sang `components.css` để trang người nhận dùng được.
- Triển khai: cần deploy Railway (luật một lời đáp ở máy chủ) rồi mới upload Hostinger.

## Unreleased - Sửa ngôn ngữ trang SEO sinh nhật và nút Tạo thiệp ở trang chủ sau PR #112 (2026-12-31)

- Trang SEO cố định ngôn ngữ (`/thiep-sinh-nhat`, `/en/birthday-cards`) không còn kéo cả app theo: rời trang đó (bấm logo, Khám phá, Studio) thì giao diện về lại ngôn ngữ người dùng đã chọn. Trước đây người đang dùng tiếng Việt mở trang tiếng Anh thì các trang sau vẫn tiếng Anh tới khi tải lại. Khách mới vào thẳng trang tiếng Anh (chưa từng chọn ngôn ngữ) vẫn giữ tiếng Anh trong phiên; bấm liên kết "English" / "Tiếng Việt" trên trang được tính là chọn ngôn ngữ, như ô ngôn ngữ trên header.
- Đang xem tiếng Anh thì liên kết trang sinh nhật (trang chủ, đầu trang Khám phá, các trang dịp và bài viết) mở `/en/birthday-cards` thay vì trang tiếng Việt. HTML dựng sẵn vẫn trỏ bản tiếng Việt; đổi đích khi bấm trong app.
- Hai nút Tạo thiệp ở trang chủ chỉ chờ kiểm tra đăng nhập tối đa 2 giây (trước đây chờ tới khi `/api/auth/me` trả về, có thể tới 45 giây khi Railway chậm qua relay Hostinger), và không còn bị khóa mãi nếu yêu cầu đó lỗi. Phiên đăng nhập chỉ quyết định admin có thêm lựa chọn tạo mẫu trong popup.
- Triển khai: chỉ đổi frontend, đi cùng đợt upload Hostinger.
## Unreleased - Tối ưu trang chủ và mở rộng nội dung SEO (2026-12-30)

- Trang chủ tải CSS dành cho nội dung công khai và trì hoãn ảnh trang trí, bản xem trước dưới màn hình để giảm tải trước khi ảnh hero hiện ra.
- Thêm hướng dẫn tạo thiệp có ảnh và nhạc, lời chúc sinh nhật viết riêng và bản tiếng Anh `/en/birthday-cards` với canonical và hreflang theo từng URL.

## Unreleased - Trang công khai có nội dung HTML và sitemap (2026-12-30)

- Dựng sẵn HTML cho trang chủ, Khám phá, Giới thiệu và ba trang về thiệp chúc sinh nhật, thiệp mời sinh nhật, thiệp mời cưới. Các trang theo dịp dẫn vào đúng bộ lọc của Khám phá.
- Máy chủ Node và gói Hostinger phục vụ robots.txt, sitemap.xml, URL chuẩn và tài liệu 404. Trang ứng dụng và thiệp nhận tiếp tục tải từ HTML nền riêng, cùng chính sách riêng tư của từng luồng.

## Unreleased - Đơn Gói thiệp ở Không gian của tôi: lọc theo trạng thái, sắp xếp, tên gói và tên thiệp (2026-12-31)

- Khi mở riêng nhóm Đơn Gói thiệp có hàng chip lọc trạng thái (Tất cả, Chờ thanh toán, Đã thanh toán, Đang xác minh, Đã hủy, Đã hoàn tiền) và ô chọn thứ tự Mới nhất trước / Cũ nhất trước. Lọc và sắp xếp chạy ở máy chủ nên đúng trên mọi trang, kể cả khi đang tìm theo mã đơn. Ở chế độ Tất cả thanh lọc ẩn đi; quay về Tất cả hoặc xóa tìm kiếm thì bộ lọc trở về mặc định. Lọc không còn đơn nào thì hiện khung trống riêng có nút "Xem tất cả đơn". Số đơn ở cột bên trái luôn là tổng chưa lọc.
- API `GET /api/studio/card-plan-orders` nhận thêm `status` (pending, paid, review, closed_unpaid, refunded) và `sort` (newest, oldest); giá trị khác trả 400. Đơn hoàn đủ tiền chỉ thuộc nhóm Đã hoàn tiền (không nằm trong Đã thanh toán), Đang xác minh gồm cả đơn `cancelled` như nhãn hiện có.
- Mỗi đơn lấy tên gói làm tiêu đề ("Gói 20 người nhận", "Thêm 10 người nhận", "Được tặng 5 người nhận" cho lượt admin cấp) kèm tên thiệp của đơn; mã đơn chuyển xuống dòng thông tin cùng số tiền và ngày tạo. Tên thiệp lấy theo chủ thiệp, có cả thiệp trong thùng rác; thiệp đã xóa hẳn không còn tên thì bỏ dòng này. Đơn cũ thiếu số người nhận vẫn hiện mã đơn làm tiêu đề.
- Trên điện thoại nút Xem đơn chỉ còn mũi tên (tên đầy đủ kèm mã đơn nằm ở aria-label) để dòng đơn bớt cao.
- Migration `056_card_plan_owner_orders_index`: thêm chỉ mục `card_plan_orders (owner_id, created_at, id)` để đọc đơn của một người theo thời gian không phải sắp xếp toàn bộ. Chỉ thêm chỉ mục, không đổi dữ liệu; mã mới chạy đúng cả khi chưa chạy migration.
- Triển khai: Railway trước (API mới), rồi upload Hostinger. Migration 056 chạy sau khi sao lưu, trước hay sau khi deploy Railway đều được.
## Unreleased - Không gian của tôi gọn hơn: phần đầu nhỏ, danh sách phẳng, Tất cả chỉ xem trước (2026-12-31)

- Phần đầu trang (Không gian của tôi) thành thanh gọn khoảng 160px trên desktop thay vì banner 270px: lời chào và tiêu đề nhỏ bên trái, hàng nút bên phải; thẻ "Bản nháp gần nhất" lớn thu thành một dòng chữ có nút Tiếp tục. Trên điện thoại cả hàng nút nằm một dòng: Tạo thiết kế mới giãn hết chỗ, Khám phá mẫu và Hộp thư ẩn danh chỉ còn biểu tượng (tên vẫn có trong title và cho trình đọc màn hình).
- Mục Tất cả chỉ xem trước 3 mục đầu của mỗi nhóm (Bản nháp, Thiệp đã gửi, Đơn Gói thiệp) kèm số mục và nút "Xem tất cả" để mở riêng nhóm đó; phân trang, chọn nhiều, thống kê và mục lưu trữ chỉ có khi mở riêng một nhóm. Khi tìm kiếm ở Tất cả vẫn hiện đủ kết quả. Trang desktop với dữ liệu mẫu ngắn từ 4592px còn 1746px, điện thoại từ 6564px còn khoảng 2600px.
- Bỏ khung lồng khung: danh sách mục bên trái và từng nhóm không còn khung riêng, mỗi dòng chỉ cách nhau một đường kẻ mảnh (cả chế độ tối).
- Dòng bản nháp gọn từ 135px còn 80px: ảnh thu nhỏ nhỏ hơn, chỉ còn Tiếp tục và menu ba chấm trên hàng; nút Xóa màu đỏ chuyển vào menu ba chấm cùng Nhân bản. Thanh xóa hàng loạt chỉ hiện khi đã chọn ít nhất một bản nháp và bám dưới header khi cuộn. Trên điện thoại nút Tiếp tục chỉ còn mũi tên.
- Đơn Gói thiệp hiện ngày giờ tạo đơn và nhãn trạng thái dạng chip: Chờ thanh toán, Đã thanh toán, Đang xác minh, Đã hủy (thay cho "Đã đóng đơn chưa thanh toán"), Đã hoàn tiền. Nhãn trong Studio tách khỏi nhãn của trang Quản trị.
- Đang tải hiện khung chờ (vài dòng xám) thay cho dòng chữ, câu trạng thái vẫn đọc được bằng trình đọc màn hình.
- Đợt 2 (lọc đơn theo trạng thái phía server, tên gói trên từng đơn, sắp xếp theo thời gian, chỉ mục) ở mục ngay trên.
- Triển khai: chỉ đổi frontend, chỉ cần upload Hostinger.

## Unreleased - Hero Tết cân bố cục tablet, thay cành mai bằng chậu quất và thỏi vàng (2026-12-30)

- Tablet 761–1023px (iPad 768/820, Galaxy Z Fold 6 mở): tiêu đề không còn rớt chữ "online." xuống dòng thứ ba. Cột chữ rộng hơn cột hình (tỷ lệ 1,1 : 0,9), tiêu đề luôn nằm trên hai dòng ở mọi cỡ từ 344px đến 1920px, cả VI và EN.
- Cụm phong thư và linh vật canh giữa theo chiều dọc với khối chữ thay vì bám đáy, hết khoảng trống lớn phía trên hình ở tablet; desktop cũng cân hơn.
- Thay cành mai bằng chậu quất: dù đã gắn vào cụm hình, cành mai vẫn như mọc ra từ sau phong thư và phong cách vẽ khác linh vật. Chậu quất (ảnh `tet-hero-kumquat.webp`, lấy từ sticker `tet-2027-kumquat-pot` của bộ Tết 2027) đứng cùng mặt đất với linh vật ở góc trái phía trước, cụm hình thành một cảnh bày Tết cân hai bên phong thư; cạnh chân chậu xếp ba thỏi vàng (ảnh `tet-hero-ingots.webp`, ghép từ sticker `sheet-88-golden-tet-ingot`, giảm độ chói cho hợp nét màu nước). Đáy chậu, thỏi vàng và chân linh vật cùng nằm trên một đường (đã trừ phần trong suốt dưới đáy từng ảnh, lệch dưới 1px ở mọi khổ). Hiện ở mọi khổ màn hình, cả khi chưa có thiệp mẫu. Gỡ ảnh `tet-hero-branch.webp` và CSS của cành mai.
- Khi trang chưa có thiệp mẫu của hero (danh mục chưa xuất bản mẫu hoặc tải lỗi, ví dụ máy local), linh vật đứng giữa và to hơn trong cụm hình thay vì lệch phải.
- Triển khai: chỉ đổi frontend, chỉ cần upload Hostinger.

## Unreleased - Tinh chỉnh hero Tết và header theo hướng lễ hội tối giản (2026-12-30)

- Thiết kế lại cành mai ở hero: trước đây hai cành bám góc trang nên quá to trên desktop, bị cắt mép trên điện thoại và tách rời cụm hình ở tablet. Giờ chỉ còn một cành gắn vào cụm hình: gốc cành giấu sau phong thư và đầu linh vật, hoa vươn lên khoảng trống góc trên bên phải, nằm sau phong thư nên không che thiệp. Kích thước theo khung cụm hình nên cùng một bố cục ở desktop và tablet; điện thoại (đến 600px) không hiện cành mai để hero gọn.
- Phong thư chứa thiệp mẫu (sản phẩm thật) to hơn; linh vật dê nhỏ lại, đứng sát cạnh phong thư làm điểm nhấn.
- Nội dung chữ nói thẳng giá trị sản phẩm: tiêu đề "Gửi lời chúc Tết bằng một tấm thiệp online.", lời dẫn "Chọn mẫu có sẵn, thêm lời chúc, ảnh hoặc nhạc rồi gửi bằng một liên kết. Người nhận mở thiệp ngay trên điện thoại." (có bản tiếng Anh). Tiêu đề desktop nhỏ lại một chút để luôn nằm trên hai dòng.
- Thứ bậc nút: "Tạo thiệp ngay" là nút chính duy nhất; "Khám phá mẫu" viền nhạt hơn. Trên điện thoại hai nút chia đều một hàng.
- Điện thoại: hero gọn hơn (iPhone 16 từ khoảng 740px còn 600px), bỏ dòng cam kết và liên kết "Xem cách hoạt động" vì lời dẫn đã nói đủ, hình phong thư nhỏ lại, nhìn thấy phần đầu mục kế tiếp ngay màn hình đầu.
- Cánh hoa rơi: 10 cánh trên desktop (trước 15), 6 cánh trên điện thoại, mờ hơn.
- Thanh thông báo trong mùa Tết đổi lời: "Đón Tết Đinh Mùi 2027 cùng thiệp chúc Tết online" (EN: "Celebrate Tết 2027 with an online card"); hết khung Tết tự về câu cũ, đổi ngôn ngữ vẫn dịch đúng.
- Nút "Quản trị" của admin trên header Tết dùng màu mận như nút Đăng nhập, không còn tím.
- Header 1000–1150px (iPad Pro 13, laptop nhỏ): nút Đăng nhập không còn xuống hai dòng (bản EN ở 1000px trước cao 148px), logo không dính sát menu; khoảng cách menu siết lại, giữ nguyên logo.
- Đã chụp thử desktop 1920/1440/1280, iPad Pro 13, iPad 820, iPad Mini, Galaxy Z Fold 6 (mở và gập), Pixel 10, iPhone 16, sáng/tối, VI/EN. Phong cách vẽ của linh vật, phong thư và thiệp mẫu vẫn khác nhau: cần vẽ lại ảnh, chưa xử lý được bằng code.
- Triển khai: chỉ đổi frontend, chỉ cần upload Hostinger.

## Unreleased - Header và thanh thông báo mang màu Tết theo hero trang chủ (2026-12-30)

- Trên trang chủ và các trang khách (Khám phá, Về chúng tôi, đăng nhập, tài khoản, Studio của tôi…), thanh thông báo chuyển sang nền đỏ Tết chữ vàng kem; header dùng nền giấy kem ấm nối liền với hero, chữ menu nâu đỏ, gạch chân mục đang mở đỏ chuyển vàng, nút "Tạo mẫu" màu đào, nút Đăng nhập màu mận như viền nút "Khám phá mẫu". Chế độ tối có bộ màu riêng theo nền rượu vang của hero.
- Đổi tạm theo lịch: `season-theme.js` bật cờ `data-tet-home` từ 01/12/2026 đến hết 22/02/2027 (giờ Việt Nam, trùng ngày kết thúc mùa Tết). Hết khung, header và thanh thông báo tự quay về màu tím hiện tại, không cần sửa code hay deploy lại. Không áp cho trình soạn thiệp, khu Admin (header riêng) và trang người nhận xem thiệp (thiệp có thể không phải thiệp Tết).
- Máy phát triển xem trước bằng `?seasonPreview=tet` (bật) hoặc mùa khác, ví dụ `?seasonPreview=everyday` (màu sau Tết).
- Triển khai: chỉ đổi frontend, chỉ cần upload Hostinger.

## Unreleased - CSP trên Hostinger chuyển sang chặn thật, tạm cho phép thuộc tính style (2026-12-30)

- Trang trên momevia.io.vn giờ chặn thật script, style, font, ảnh, khung nhúng và kết nối không nằm trong danh sách cho phép (`Content-Security-Policy`). Riêng thuộc tính `style` tạm được phép: Safari iOS vẫn báo vi phạm `style-src-attr` mà chưa tái hiện được ở máy, chặn có thể làm lệch định dạng trên iPhone. Thuộc tính style không chạy được script.
- Header chỉ báo cáo giữ chính sách đầy đủ, không có ngoại lệ: mọi thứ bị chặn thật vẫn được báo về log Railway như trước, kèm các thuộc tính style để theo dõi trước khi bỏ ngoại lệ. Header chặn thật không gửi báo cáo, để không báo trùng.
- Log 28–30/12 (253 báo cáo) không có nhóm mới từ code của Momevia: phần còn lại là Facebook/Instagram, tiện ích Safari, Kaspersky và `style-src-attr` trên Safari iOS. Đã thử Chromium và WebKit giả lập iPhone với đúng cặp header mới (trang chủ, Khám phá, Về chúng tôi, Studio và sửa chữ trên thiệp): 0 vi phạm, 0 lỗi; script chèn vào bị chặn, thuộc tính style vẫn áp dụng và được báo cáo.
- Triển khai: chỉ đổi `.htaccess`, chỉ cần upload Hostinger. Máy chủ Node vẫn chặn thật đầy đủ như trước.

## Unreleased - Admin thêm mẫu thiệp từ file JSON (2026-12-30)

- Trang mẫu thiệp Admin (tab Mẫu thiệp) có nút "Thêm từ file JSON". Nhận file danh mục mẫu (kết quả `/api/designs/studio-catalog?kind=set`, nhiều mẫu thì hỏi chọn mẫu nào), một mẫu đơn lẻ (cả file lưu từ trang chi tiết mẫu Admin, dùng được cho mẫu chưa xuất bản), hoặc tài liệu thiệp có phần thiết kế `cardStudio`. File tối đa 600 KB.
- Máy chủ kiểm tra file bằng đúng bước kiểm khi lưu mẫu trong Studio (sticker, tài nguyên, nội dung thiệp). File thiếu thiết kế thiệp, ví dụ chỉ có lời chúc và các cảnh, hoặc bộ dựng sẵn trong mã, bị từ chối với câu báo rõ ràng.
- Mẫu giữ mã gốc trong file nếu máy chủ chưa có mã đó, nhờ vậy trang chủ đang trỏ tới mã của bộ thiệp Tết sẽ hiện thiệp ngay khi mẫu được xuất bản. Nếu máy chủ đã có mã đó thì mẫu mới được cấp mã khác, mẫu cũ giữ nguyên.
- Mẫu nhập vào dạng bản nháp đang ẩn; Admin mở "Thiết kế thiệp" kiểm tra rồi mới xuất bản. Ảnh hoặc nhạc tự tải lên không đi kèm file JSON: mẫu dùng chúng bị từ chối, kèm số tệp còn thiếu.
- Sửa lỗi có từ trước: trang mẫu thiệp Admin hiện "[object Object]" thay cho câu báo lỗi từ máy chủ (ví dụ sticker đang ẩn khi xuất bản mẫu). Giờ hiện đúng câu báo theo ngôn ngữ đang chọn.
- Triển khai: có sửa máy chủ (`src/`), cần deploy Railway trước Hostinger. Không có migration.

## Unreleased - Test phiên làm việc cắt lần ghi thiết kế ngay tại máy chủ khi bỏ phần chưa lưu lúc ngoại tuyến (2026-12-29)

- Bản sửa trước (rời sang `about:blank` thay vì gỡ tab) vẫn fail trên CI ở commit merge PR #110: máy chủ đã nhận tiêu đề "Bỏ phần chưa lưu" ngay khi trang rời đi. Khi chuyển trang, Playwright cũng gỡ giả lập ngoại tuyến lúc trang cũ còn đóng dở, nên trang nhận sự kiện `online` và lưu tiếp. Trình duyệt thật không làm vậy.
- Ở bước này, máy chủ test cắt kết nối của mọi lần ghi thiết kế cho tới khi đọc xong, như lúc mất mạng thật, thay vì chỉ dựa vào giả lập ngoại tuyến của trình duyệt. Đã thử cố ý bật mạng lại giữa bước: lần lưu bị chặn và test vẫn đúng. Hành vi của app không đổi.

## Unreleased - Hero Tết Đinh Mùi 2027 ở trang chủ, sticker Tết 2027 và độ trong suốt trong Studio (2026-12-29)

- Trang chủ: hero mới cho Tết Đinh Mùi 2027 với chú dê, cành mai, pháo hoa và cánh hoa rơi. Khi kho có bộ thiệp Tết mẫu, hero mở sẵn phong thư của bộ đó; nút "Chạm để mở thiệp" mở lại khi thiệp đã đóng. Nút "Tạo thiệp" ở hero mở popup chọn loại với bộ Tết `tet-homecoming` được chọn sẵn; nút cuối trang vẫn bắt đầu từ thiệp trắng.
- Studio: thêm chủ đề sticker "Tết 2027" (89 hình: mai, hoa Tết, dê, pháo hoa, bánh, lì xì…), đứng đầu danh sách chủ đề. Ô tìm sticker tìm được theo cả tên chủ đề. Chủ đề sticker Tết cũ và các sticker Tết đã ngừng không còn chọn mới được, cũng không hiện trong Admin; thiệp cũ đang dùng chúng vẫn giữ nguyên hình.
- Studio: thanh "Độ trong suốt" cho sticker (trên thiệp, trên phong thư, trang trí và đồ kèm), họa tiết của thiệp, phong thư và lót phong thư, và viền thiệp. Ảnh bìa tác phẩm Creator do máy chủ dựng (tính năng đang tắt cờ) cũng thể hiện độ trong suốt của sticker, họa tiết và viền.
- Admin: mẫu mới (không dựng từ bộ có sẵn) bắt đầu từ trang trắng nền trắng; thiệp mời mới không có sẵn khối thông tin và tắt RSVP.
- Test: cập nhật test trang chủ, popup tạo thiệp và Studio theo hero mới; sửa lỗi lint `document` trong test trình duyệt trang chủ.
- Triển khai: có sửa máy chủ (`src/`), cần deploy Railway trước Hostinger. Không có migration.
- Trang chủ: carousel bộ sưu tập thiệp Tết có tám vị trí, bản xem trước tương tác và nút dùng đúng mẫu đã chọn. Nền có hoa văn mây cuộn và chữ Thọ.
- Hero dùng mẫu Chúc mừng năm mới khi có trong danh mục công khai, hỗ trợ giảm chuyển động. Quản trị viên mở mẫu trắng từ CTA Tết, còn người gửi vẫn thấy mẫu Tết chọn sẵn.
- Studio: độ trong suốt được giữ khi lưu và xuất bản. Tạo mẫu từ bộ có sẵn giữ nội dung của bộ đó.

## Unreleased - Dọn nốt biến CSS, class chỉ được tìm mà không được gán và test audit chập chờn (2026-12-29)

- Gỡ khoảng 300 dòng CSS trên 19 file: 50 biến CSS khai báo mà không nơi nào đọc (nhóm `--hz-*` của hero cũ, alias cũ như `--yellow`, `--peach`, `--cream-deep`, `--layout-hero-*`, `--layout-card-gap*`, `--editor-ux-*`, `--resource-*`), `@keyframes gentle-float` và `gift-image-loading`.
- Gỡ CSS cho class mà code chỉ tìm (`querySelector`, `closest`) chứ không bao giờ gán: runtime thiệp cũ (`gift-runtime-interaction`, `gift-runtime-photo-frame`, `gift-candle-flame`, `gift-control-illustration`, `gift-scene-body`) và hộp hồi âm cũ `cs-reply-dialog`. Gỡ rule `[data-event-equivalent]` vì không còn phần tử nào mang thuộc tính này.
- Xóa `role-workspace.css` (chỉ còn khai báo hai biến không ai đọc), cùng link trong `index.html`, tên trong danh sách gói CSS và test chỉ đọc một đoạn đã không còn trong file đó. Class `.role-workspace` vẫn được các file khác dùng.
- Giữ các token thuộc thang của hệ thiết kế dù chưa trang nào dùng (`--color-pink`, `--color-peach`, `--type-caption`, `--type-line-display`, `--radius-xl`, `--space-16`, `--space-18`) vì test hệ token khóa chúng.
- Header: bỏ class đã gỡ `explore-nav__toggle` khỏi selector link menu. Thay đổi nhìn thấy duy nhất: link loại thiệp trong menu Khám phá trên desktop chuyển màu nền mượt 170ms khi rê chuột như ở menu mobile (trước đây khai báo này bị rule chung của menu đè). Đã so style mọi link và nút trong header ở trạng thái thường, khi rê chuột, khi mở menu Khám phá và menu mobile.
- Audit tài nguyên bỏ qua tệp bị xóa giữa lúc duyệt `web/assets`, tránh lỗi lúc có lúc không khi `static-compression.test.mjs` chạy song song ghi tệp tạm vào đó.

## Unreleased - Test phiên làm việc rời trang thay vì gỡ tab khi xác nhận bỏ phần chưa lưu (2026-12-29)

- Chặn API thiết kế bằng route (mục ngay dưới) vẫn chưa đủ: CI lại fail ở cùng bước. Khi gỡ tab, Playwright bỏ cả giả lập ngoại tuyến lẫn chặn route trong lúc trang còn đóng dở, nên trang nhận sự kiện `online` và lần lưu vẫn tới server.
- Bước "xác nhận bỏ phần chưa lưu" giờ cho tab rời sang `about:blank`: vẫn qua cùng hộp `beforeunload` của trình duyệt, nhưng tab còn sống và ngoại tuyến tới khi đọc xong server. Sau đó mới đóng tab trống và bật mạng lại. Hành vi của app không đổi.

## Unreleased - Test phiên làm việc chặn mạng thật khi đóng tab có phần chưa lưu (2026-12-29)

- `session-activity.mjs` vẫn fail lúc có lúc không trên CI (lần gần nhất ở commit merge PR #108): server đã nhận tiêu đề "Bỏ phần chưa lưu" ngay khi tab vừa đóng. Nguyên nhân: lúc gỡ tab, Playwright tắt giả lập ngoại tuyến khi tab còn đóng dở, nên tab nhận sự kiện `online` và tự lưu. Trình duyệt thật không phát `online` khi đóng tab, và khi mất mạng thật thì lần lưu cũng không đi được, nên người dùng không gặp.
- Ở bước này, test chặn API thiết kế ở tầng mạng (như lúc mất mạng thật) cho tới khi tab đóng hẳn, rồi mới đọc server. Bỏ hai lần chờ cố định của bản sửa trước vì không còn cần.

## Unreleased - Gỡ CSS còn sót của trình sửa cũ, hộp đăng nhập cũ và các biến thể không còn được tạo (2026-12-29)

- Gỡ khoảng 1.050 dòng CSS (171 rule) trên 27 file: trình sửa trước Card Studio (`editor-workspace`, `editor-sheet-open`, `is-quick`), runtime thiệp cũ (`gift-runtime`, `gift-detail-popup`, `envelope-scene`), hộp đăng nhập dạng modal (`auth-modal`, `auth-tabs`), Library Admin cũ, thanh bên Studio dạng nhóm gập (`cs-rail__group`, `cs-rail__more`), carousel mẫu nổi bật, cùng các biến thể không có code nào tạo ra (`cs-viewer__photo--circle`, `cs-insert__window--*`, `cs-font-sample--*`, `cs-rsvp-summary`).
- Bỏ đối số chết khỏi danh sách `:is()`/`:where()` còn đối số đang dùng, chỉ khi độ ưu tiên của selector không đổi. Danh sách mà việc bỏ đối số làm giảm độ ưu tiên (ví dụ `:is(a, .explore-nav__toggle)`) giữ nguyên; `:not()` không đụng tới.
- Xóa `drive-player.css`, `featured-carousel.css` và `editor-desk.css` vì không còn rule nào, cùng link trong `index.html` và tên trong danh sách gói CSS.
- Cách chọn chặt hơn đợt trước: class ghép động chỉ được giữ khi phần còn lại của tên có trong code (ví dụ `cs-paper--${group}-${value}` vẫn giữ vì `material`/`texture` và các giá trị có trong `model.js`); tiền tố chỉ dùng để tạo id (`auth-${name}`, `` `cs-${prefix}-${n}` ``) không còn giữ class; tên file CSS trong danh sách build không còn bị tính là class đang dùng.
- Kiểm tra: so style tính toán của mọi phần tử trên 45 trang và trạng thái của app thật (sáng/tối, 390px/1440px) trước và sau khi gỡ.
- `perf:marketing` chờ tiêu đề trang chủ hiện tại (`#home-title`) thay cho hero cũ đã gỡ. Test `brand-layout` bỏ khẳng định về CSS carousel đã gỡ.

## Unreleased - Quản trị Marketing và kiểm tra trước khi phát hành (2026-12-29)

- Admin có email đã xác minh và được cấp quyền nhóm có thể mở Marketing Bot từ Quản trị. Website dùng mã xác minh gửi qua email và kiểm tra lại quyền của nhóm khi thao tác.
- Cấu hình kết nối một lần bằng `npm run setup -- --admin` trong thư mục bot. Khi phát hành cần cập nhật Worker, backend và phần chuyển tiếp trên Hostinger.
- Người nhận có thể chạm để mở lại hộp quà sau khi kéo đóng trên màn hình cảm ứng.
- Kiểm tra CHANGELOG trước commit dùng cùng quy tắc với PR. Bộ kiểm CSS bao gồm cả các kiểu mở thiệp trong thư mục con.

## Unreleased - Test phiên làm việc không bật mạng lại khi tab còn đang đóng (2026-12-29)

- `session-activity.mjs`: ở bước đóng tab có phần chưa lưu khi đang mất mạng, test từng bật mạng ngay sau khi tab báo đã đóng. Trên máy CI, tab đóng dở vẫn kịp nhận sự kiện có mạng và tự lưu phần đã bỏ, làm job test độc lập hỏng hai lần liền. Nay test đọc server lúc còn ngoại tuyến, chờ tab huỷ hẳn rồi mới bật mạng và đọc lại.

## Unreleased - Gỡ CSS của trình sửa, runtime và trang tạo thiệp đời trước (2026-12-29)

- Gỡ khoảng 7.800 dòng CSS (1.353 rule, 15 `@keyframes`) trên 32 file. Đây là CSS cho markup không còn được tạo ở đâu: trình sửa thiệp trước Card Studio (`editor-*`), runtime thiệp cũ (album, bánh kem, nến, lật thư, hộp quà `gift-drive-*`), trang tạo thiệp và bảng điều khiển cũ (`builder-*`, `dashboard-*`, `live-preview`), quản trị chợ mẫu đã gỡ (`library-admin__*`) và một số thẻ marketing cũ. Code tạo các phần này đã gỡ từ 01/12; dữ liệu thiệp cũ đã xóa 08/12.
- Xóa `drive-soft.css` và `moments.css` vì không còn rule nào, cùng link trong `index.html` và tên trong danh sách gói CSS. Những file chỉ còn vài dòng vẫn giữ nguyên chỗ để không đổi thứ tự cascade.
- Cách chọn: class không xuất hiện trong JS, HTML, server, locale, migration hay thư viện vendor do build sinh ra. Class có thể được ghép động (tiền tố `'abc-' + x` hoặc hậu tố `` `${x}__label` ``) được giữ lại.
- Kiểm tra: chạy app thật (kho JSON) với tài khoản người gửi, admin và một thiệp đã xuất bản. So style tính toán của mọi phần tử trên 45 trang và trạng thái: trang công khai, Studio từng nhóm thanh bên ở thiệp chính và phong thư, Studio của tôi, trang người nhận trước và sau khi mở, trang gửi thành công, 15 trang quản trị. Mỗi trang chụp ở sáng/tối và 390/1440px. Không có khác biệt sau khi trừ nhiễu (cổng server, mã thiệp ngẫu nhiên).
- Test: bỏ các khẳng định chỉ kiểm tra CSS vừa gỡ trong `brand-layout`, `brand-tokens`, `css-style-quality`.

## Unreleased - CI chạy các test độc lập trước đây không ai gọi tới (2026-12-28)

- Lệnh mới `npm run test:standalone` chạy lần lượt 11 file test tự dựng fixture riêng mà trước đây không nằm trong `npm test` hay bộ browser: chia sẻ mạng xã hội, phiên làm việc và khôi phục bản nháp, bản tạm của khách, sticker lưu niệm (kích thước và cử chỉ), hộp thư hỗ trợ (giao diện và kho JSON), quy trình hỗ trợ, kiểm duyệt thiệp, chế độ tối của đăng nhập/đăng ký, trình đọc thiệp. Mỗi file chạy trong tiến trình riêng, tối đa 10 phút; một file lỗi không dừng các file sau.
- CI có job mới **Standalone browser and store checks** chạy song song với các job cũ (khoảng 4–5 phút). Job đóng gói release chờ cả job này.
- Job MySQL chạy thêm 2 unit test trước đây luôn bị bỏ qua: tài khoản admin qua HTTP trên MySQL thật, và đếm tham chiếu tài nguyên Card Studio ngay trong MySQL. Mỗi test dùng một schema mới đã chạy migration.
- `auth-dark-style.mjs`: mở sticker qua nhóm Thành phần (thanh bên đã gộp từ 24/12), chờ màu "điều kiện mật khẩu đã đạt" đổi xong rồi mới so, chạy bằng Chromium của Playwright thay vì Chrome cài sẵn.
- `adaptive-viewer.mjs`: theo bố cục trang người nhận từ 23/12 (nút Chia sẻ đứng đầu hàng chuyển trang, trang chưa đặt tên ghi "Trang 1/4"). CI chạy bản đo ngắn và các tình huống xấu trên Chromium; bản đo đầy đủ vẫn chạy tay.
- Sửa đường dẫn test trong `docs/SUPPORT_INBOX.md`. Unit test `standalone-tests.test.mjs` giữ danh sách test độc lập khớp file đang có và khớp CI.

## Unreleased - Gỡ CSS mồ côi của hero trang chủ cũ và hiệu ứng mùa (2026-12-28)

- Gỡ khoảng 2.700 dòng CSS chỉ còn áp cho markup đã gỡ: hero phong thư cũ (`mkt-hero`, `mkt-stage`, `open-me-hero`, `open-me-stack`), hành trình và Hỏi đáp kiểu cũ của trang chủ (`mkt-journey`, `hz-hero`), khu Moments cũ và hiệu ứng lễ hội (cây thông, pháo hoa, xe tuần lộc, mở hộp quà). Ảnh hưởng 8 file: `festival.css`, `horizon.css`, `marketing.css`, `marketing-immersive.css`, `moments.css`, `open-me-system.css`, `open-me-website.css`, `brand-system.css`. Gỡ kèm 13 `@keyframes` không còn ai dùng.
- Chỉ gỡ selector có class không còn xuất hiện ở JS, HTML, server hay locale (kể cả class trong `:is()`/`:has()` khi mọi đối số đều mồ côi). Selector có class đang dùng vẫn giữ nguyên, kể cả khi đứng chung `:is()` với class mồ côi, để không đổi độ ưu tiên CSS.
- Kiểm tra: so computed style của mọi phần tử (cả `::before`/`::after`) trước và sau khi gỡ trên 13 trang (trang chủ và 4 chế độ xem trước mùa, Khám phá, đăng nhập, đăng ký, hỗ trợ, chính sách, trang thiệp, trang gửi thành công, trang mở thiệp), sáng/tối, 390px và 1440px: không có khác biệt.
- Test: bỏ các khẳng định chỉ kiểm tra CSS của hero cũ trong `marketing-hero-art`, `brand-layout`, `brand-tokens`, `marketing-depth`, `marketing-motion`. Kiểm tra reveal và reduced motion chuyển sang `landing.css`, nơi đang chứa hiệu ứng reveal của trang chủ.

## Unreleased - Dọn test và code chỉ còn test giữ lại (2026-12-28)

- Gỡ khối chiến dịch theo mùa (`season-campaign.js`, `season-particles.js`): từ khi bỏ mục Tháng 12 khỏi trang chủ (27/12), không còn trang nào gọi tới. Gỡ cùng các hàm chỉ khối này dùng trong `season-theme.js` (`christmasCountdown`, `adventDay`, `upcomingOccasions`) và 21 chuỗi `festival.*`, `moments.season.*`. Lịch mùa và chế độ xem trước mùa vẫn chạy như cũ; test của chúng chuyển sang `season-theme.test.mjs`.
- Xóa `mysql-schema.test.mjs`: chỉ đọc lại nội dung migration 001/004 của chợ mẫu đã gỡ, trong khi checksum migration đã được `mysql-migration-audit.test.mjs` khóa.
- Xóa `local-video-off.mjs` (gọi `/designs/library` đã không còn, không bộ chạy nào gọi tới); `local-video.test.mjs` đã kiểm video mặc định tắt. Cập nhật `docs/LOCAL_VIDEO_QA.md`.
- Sửa `recipient-replies.mjs` theo bố cục từ 23/12: nút Chia sẻ nằm cùng hàng chuyển trang thay vì nằm dưới. Test này chưa nằm trong bộ chạy tự động.

## Unreleased - Popup xuất bản thiệp gọn hơn, xem được mật khẩu khi gõ (2026-12-28)

- Popup "Quyền truy cập" đổi tên thành **Xuất bản thiệp** và chia ba nhóm theo thứ tự cần quyết định: Người nhận (Tạo 1 thiệp / Tạo nhiều thiệp), Hồi đáp, Bảo mật và riêng tư. Đầu và chân popup đứng yên, chỉ phần giữa cuộn, nên nút Xuất bản luôn thấy được.
- Ô **Mật khẩu mở thiệp** có nút hình mắt để hiện hoặc ẩn mật khẩu, giống trang đăng nhập. Dưới ô có gợi ý độ dài 4–64 ký tự (với nhiều thiệp: mật khẩu chung dùng cho khách chưa có mật khẩu riêng). Tắt mật khẩu hoặc xuất bản xong thì xoá chữ đã gõ và che lại.
- **Gửi ẩn danh** chuyển xuống nhóm Bảo mật, dạng công tắc như Đặt mật khẩu. Lời dặn chỉ hiện khi bật (hoặc khi thiệp chưa có tên người gửi nên buộc ẩn danh). Đọc hồi đáp vẫn chỉ hiện khi cho phép gửi hồi đáp.
- Đổi qua lại giữa 1 thiệp và nhiều thiệp không còn làm popup đổi chiều rộng (cố định 600px). Hai lời dặn của chế độ nhiều thiệp gộp vào một khung; link Tải mẫu Excel nằm chung dòng gợi ý định dạng file thay vì kẹp giữa hai nút.
- Test: thêm kiểm tra nút hiện mật khẩu, gợi ý mật khẩu chung và lời dặn ẩn danh trong `card-recipient-publish.test.mjs`; test trình duyệt tìm popup theo tên mới.

## Unreleased - Gợi ý trong ô tìm kiếm ở các trang quản trị (2026-12-28)

- Thêm placeholder dạng ví dụ cho ô tìm kiếm ở Tài khoản và vai trò (`minh@gmail.com`), Hỗ trợ, Yêu cầu quyền riêng tư, Báo cáo thiệp (`HT-2026-3B049725`), Tài nguyên Card Studio, ô tìm nơi tải tệp tài nguyên (`background-solid`) và Nội dung nổi bật (`cherry-post`). Trước đây các ô này để trống; nhãn phía trên vẫn giữ nguyên. Gợi ý viết ngắn để không bị cắt khi ô hẹp, và tự đổi theo ngôn ngữ.
- Trang Yêu cầu quyền riêng tư và Báo cáo thiệp khi không có kết quả từng ghi nhầm "Chưa có yêu cầu hỗ trợ mới.". Nay mỗi trang có câu riêng, và cả ba trang bỏ chữ "mới" vì danh sách có thể đang lọc theo mọi trạng thái.

## Unreleased - Top 10 mục kho được dùng nhiều nhất ở Tổng quan quản trị (2026-12-28)

- Khung **Dùng nhiều nhất** thay cho bảng đếm số mục trong kho ở trang `/admin`. Có 4 tab: bộ thiết kế, sticker, tài nguyên và chủ đề. Mỗi tab xếp hạng 1–10, kèm số thiệp, tỉ lệ trên tổng thiệp đã gửi và một thanh ngang so với mục đứng đầu. Bấm tên mục để mở danh mục đã lọc theo mục đó.
- Cách đếm: tính trên toàn bộ thiệp đã gửi (gồm thiệp hết hạn, thu hồi, bị chặn), không theo bộ chọn 7/30/90 ngày. Mỗi thiệp tính một lần cho mỗi mục. Chủ đề không lưu trong thiệp nên lấy theo chủ đề gắn với bộ thiết kế mà thiệp dùng. Lựa chọn mặc định không phải mục kho (không hoa văn, phông thường) không được tính. Mục đã gỡ khỏi kho vẫn hiện, ghi rõ "Đã gỡ khỏi kho".
- API mới `GET /api/designs/admin/dashboard/catalog-usage` (quyền operations). Server đọc phần Card Studio của thiệp theo lô 200, giữ kết quả 10 phút, và nhiều admin mở cùng lúc chỉ đọc một lần.
- Gỡ hàm `catalogSummary`, CSS `.admin-overview-catalog` và khóa `admin.workspace.totalItems`. Số mục nháp, đã xuất bản, đã ẩn vẫn xem ở trang Danh mục Card Studio.
- Test: `tests/unit/operations/admin-catalog-usage.test.mjs` (đọc mục kho từ thiết kế, xếp hạng, bộ nhớ đệm, quyền, giao diện 4 tab).

## Unreleased - Chỉ mục cho trang Thiệp đã gửi trong quản trị (2026-12-28)

- Migration `055_gift_admin_indexes` thêm hai cột sinh VIRTUAL vào bảng `gifts`: `admin_revoked` (payload có `revokedAt` dạng chuỗi) và `admin_recipient_mode` (`recipientMode`, mặc định `manual`). Thêm bốn chỉ mục: ngày gửi, hồi âm + ngày gửi, thu hồi + hết hạn, người nhận + ngày gửi. Cột VIRTUAL không làm bảng lớn hơn; biểu thức không lỗi với payload hợp lệ nên không ảnh hưởng việc gửi, sửa hay thu hồi thiệp.
- Đếm theo trạng thái và lọc người nhận đọc chỉ mục thay vì phân tích payload JSON (chứa cả tài liệu thiệp) của từng thiệp. Khi không tìm theo từ khóa, truy vấn đếm bỏ hai bảng người gửi và phiên bản thiết kế.
- Sắp xếp theo Hết hạn và Hồi âm nay dùng cùng một chiều cho mọi cột phụ (trước đây cột phụ luôn là mới nhất trước), để MySQL đọc thẳng theo chỉ mục thay vì sắp lại cả bảng.
- Chưa chạy migration thì trang vẫn chạy bằng biểu thức JSON như trước. Backend kiểm lại mỗi phút, nên chạy migration xong không cần khởi động lại.
- Chưa làm: tìm theo từ khóa vẫn quét từng thiệp, vì `LIKE` có `%` ở đầu không dùng được chỉ mục. Khi số thiệp lên hàng trăm nghìn mới cần bảng tìm kiếm riêng.
- Test: CI chạy migration 055 trên MySQL, kiểm giá trị cột sinh khớp payload và đủ bốn chỉ mục (`index-audit` có thêm bốn mục kiểm tra).

## Unreleased - Thêm nền tảng quản trị Marketing Bot (2026-12-28)

- Bổ sung Marketing Bot, hướng dẫn chạy thử cục bộ và giao diện quản trị riêng theo quyền.
- Website giữ cổng Marketing đóng cho đến khi có bộ xác thực riêng. Marketing Bot dùng lược đồ D1 riêng khi được cấu hình để vận hành.

## Unreleased - Sửa bộ lọc Đang mở và Hết hạn ở trang Thiệp đã gửi trên MySQL (2026-12-27)

- Trên MySQL, thiệp không có khóa `revokedAt` trong payload bị loại khỏi bộ lọc "Đang mở" và "Hết hạn" ở `/admin/gifts`: `JSON_TYPE` của khóa vắng mặt là NULL nên `NOT revoked` cũng thành NULL. Lỗi có từ trước; số đếm mới theo trạng thái làm lộ ra (Đang mở hiện 0). Điều kiện "đã thu hồi" nay quy NULL về chuỗi rỗng.
- Bước CI mới chạy test tích hợp Thiệp đã gửi trên MySQL đã bắt được lỗi này; chế độ JSON không bị.

## Unreleased - Trang Thiệp đã gửi trong quản trị dạng bảng (2026-12-27)

- Trang `/admin/gifts` đổi từ danh sách thẻ sang bảng, mỗi thiệp một hàng: thiệp (tiêu đề, mã), người gửi, trạng thái, gói, lượt sửa, ngày gửi, hết hạn, hồi âm và nút mở thiệp. Một màn hình thấy được khoảng 10 thiệp thay vì 4–5. Ngày trong bảng dùng dạng số ngắn (27/12/2026).
- Bấm vào hàng (hoặc mũi tên đầu hàng) mở phần chi tiết ngay bên dưới: người nhận, mã thiệp, sửa giới hạn chỉnh sửa, chặn hoặc mở lại link kèm lý do. Hàng đang mở vẫn mở sau khi danh sách tải lại.
- Trạng thái chuyển thành các thẻ Tất cả, Đang mở, Hết hạn, Đã thu hồi, Đã chặn, kèm số thiệp của từng trạng thái theo các bộ lọc đang dùng. Nhãn "Người gửi đã thu hồi" rút gọn thành "Đã thu hồi".
- Ô tìm kiếm tự áp dụng khi ngừng gõ (0,35 giây), bộ lọc người nhận và lượt sửa áp dụng ngay khi chọn; bỏ nút Áp dụng. Bấm tiêu đề cột Gửi lúc, Hết hạn hoặc Hồi âm để sắp xếp, bấm lần nữa để đổi chiều.
- Chọn 20, 50 hoặc 100 dòng mỗi trang; thanh phân trang có số trang (trang đầu, cuối và hai bên trang hiện tại), dòng "81–100 trên 356 thiệp". Bộ lọc, sắp xếp, cỡ trang và số trang đều ghi vào địa chỉ trang.
- Màn hình hẹp ẩn bớt cột và đưa thông tin đó vào phần chi tiết: dưới 60rem tên người gửi hiện dưới tiêu đề thiệp; trên điện thoại nút trang trước/sau chỉ còn mũi tên.
- API `GET /designs/admin/gifts` nhận thêm `size` (20/50/100), `sort` (`created`, `expires`, `replies`) và `dir` (`desc`, `asc`), giá trị khác trả lỗi 400; trả thêm `counts` theo từng trạng thái. Trên MySQL, tổng và số theo trạng thái lấy trong cùng một truy vấn thay cho truy vấn đếm cũ, không thêm truy vấn mới. Chưa đổi cơ sở dữ liệu; chỉ mục cho tìm kiếm và sắp xếp để dành cho đợt 2.
- Test: unit test cho phân trang, sắp xếp, thẻ trạng thái, cỡ trang, tìm kiếm tự áp dụng và mở chi tiết; test tích hợp kiểm cỡ trang, sắp xếp hai chiều, số đếm và lỗi 400. CI chạy thêm test tích hợp này trên MySQL.

## Unreleased - Phần Tạo story ở trang chia sẻ gọn hơn (2026-12-27)

- Phần "Tạo story từ thiệp" bỏ hình minh họa phong bì bên phải, chỉ còn tiêu đề, một câu mô tả và các nút, để nút Sao chép link vẫn là điểm nhấn của trang. Ba nút Tạo video, Tạo ảnh và Đăng Story nay đủ chỗ nằm trên một hàng ở máy tính.
- Thêm một câu mô tả dưới tiêu đề, dùng chung cho ảnh và video: đăng lên Facebook, Instagram hay Zalo, bạn bè quét mã QR là mở được thiệp.
- Gỡ file `web/assets/brand/story-envelope.svg`, vì không còn chỗ nào dùng.

## Unreleased - Gỡ nút Tải ảnh bìa PNG, đưa Chỉnh sửa thiệp lên hàng thao tác (2026-12-27)

- Trang "Món quà đã sẵn sàng" không còn nút "Tải ảnh bìa PNG", vì nút Tạo ảnh đã xuất ảnh story có bìa. Code chỉ nút này dùng cũng được gỡ: thao tác `download-cover`, hàm `downloadPublishedCover` và 2 chuỗi chữ VI/EN. API `/cover` vẫn giữ để vẽ ảnh và video story.
- "Chỉnh sửa thiệp (x/y)", và "Sửa thông tin sự kiện" với thiệp mời, chuyển lên cuối hàng Xem món quà · Chia sẻ · Tạo mã QR, dạng nút chữ nhỏ. Trên điện thoại, nút nằm giữa ở dòng riêng ngay dưới hàng nút. Trang thiệp gửi theo danh sách vẫn giữ nút ở chỗ cũ.
- Test trình duyệt kiểm không còn nút tải ảnh bìa và Chỉnh sửa thiệp nằm trong hàng thao tác. Phần so ảnh bìa của hai mẫu nay vẽ bằng hàm ảnh story dùng.

## Unreleased - Trang chia sẻ thiệp gọn hơn, nút chính rõ hơn (2026-12-27)

- Trang "Món quà đã sẵn sàng" xếp thao tác theo mức quan trọng. Sao chép link là nút chính duy nhất. Hàng dưới link gồm Xem món quà, Chia sẻ và Tạo mã QR. Tạo video và Tạo ảnh story đổi sang nút viền mỏng. Chỉnh sửa thiệp vẫn là nút chữ nhỏ.
- Nút "Chia sẻ" mở một menu nhỏ gồm "Ứng dụng khác trên máy" (bảng chia sẻ của điện thoại) và Facebook. Link Facebook không còn nằm riêng cuối hàng. Máy không có bảng chia sẻ thì hiện thẳng nút "Chia sẻ link thiệp lên Facebook". Menu đóng khi chọn mục, bấm ra ngoài hoặc nhấn Esc. Trên điện thoại, menu tự canh theo mép phải để không tràn màn hình.
- Nút "Đăng Story" chỉ hiện khi ảnh story đã tạo xong trên máy có bảng chia sẻ. Nếu tạo trước bị lỗi hoặc quá 8 giây, nút vẫn hiện, và ảnh sẽ được vẽ khi bấm. Máy không có bảng chia sẻ thì nút hiện ngay như trước.
- Phần "Tạo story từ thiệp" bỏ khung nền tím. Phần này chỉ còn một đường kẻ mảnh ngăn với phần link, và hình minh họa nhỏ hơn. Thẻ chia sẻ bỏ đường viền trong ở giao diện mùa lễ hội, chỉ còn một viền ngoài.
- Test trình duyệt chia sẻ kiểm thêm: không còn nút đặc nào ngoài Sao chép link, menu Chia sẻ có đủ hai mục, nút Đăng Story ẩn rồi hiện đúng lúc, phần tạo story không có nền và thẻ chỉ có một viền.

## Unreleased - Ảnh và video story: QR ở góc dưới bên phải kèm lời mời đến Momevia (2026-12-27)

- Ảnh và video chia sẻ lên story (của người gửi, người nhận và hộp thư ẩn danh) đổi bố cục phần dưới. Mã QR thu nhỏ vào một thẻ trắng bo góc ở góc dưới bên phải, có sao nhỏ ở góc thẻ; ở story 9:16, thẻ nằm sát mép dưới ảnh. Bên trái, cùng hàng với thẻ QR (canh giữa theo chiều cao thẻ), là lời mời quét mã, có mũi tên cong chỉ sang QR, kèm dòng "Tự tay làm tấm thiệp của riêng bạn tại" và tên miền momevia.io.vn, để người xem story biết tìm tới trang.
- QR nhỏ hơn bản cũ: thẻ 208 px ở story, 196 px ở bài viết, 176 px ở ảnh vuông, thay cho mã 248 px. Ảnh story bỏ viền trắng sẵn có của ảnh QR, vì thẻ trắng đã làm vùng yên tĩnh, nên mỗi ô của mã gần bằng bản cũ (khoảng 5,3 px so với 6 px). Kiểm tra bằng trình đọc QR: mã vẫn đọc được khi thu ảnh còn khoảng 60%.
- Phong thư và thiệp ở giữa ảnh có thêm chỗ, vì phần dưới gọn hơn. Sao trang trí không rắc lên vùng chữ và QR. Trước khi vẽ, ảnh nạp đủ phần font tiếng Việt cho tiêu đề và chữ thương hiệu.

## Unreleased - Liên hệ với chúng tôi trong footer (2026-12-27)

- Footer có thêm cột "Liên hệ với chúng tôi" ("Contact us" ở bản tiếng Anh), gồm Facebook, Instagram, Threads và email momevia.official@gmail.com. Mỗi mục có logo thương hiệu đúng màu; ở chế độ tối, logo Threads chuyển sang trắng. Link mạng xã hội mở trong tab mới; bấm email sẽ mở ứng dụng thư.
- Logo Facebook, Instagram, Threads lấy từ Simple Icons 16.41.0 (giấy phép CC0); logo Gmail dùng bản M bốn màu chính thức. Link Instagram đã bỏ tham số theo dõi. Trên điện thoại, email chỉ xuống dòng ở trước dấu @.
- Test đơn vị kiểm cột Liên hệ: đủ 4 link, mở tab mới an toàn và đúng địa chỉ email.

## Unreleased - Gỡ section Bộ sưu tập tháng 12 khỏi trang chủ (2026-12-27)

- Trang chủ không còn section "Bộ sưu tập tháng 12 – Giáng sinh này, gửi một lời chúc riêng" (phong thư Giáng sinh mở thử, đèn và tuyết rơi). Mục Hướng dẫn nay nối thẳng vào Câu hỏi thường gặp. Bộ thiệp Giáng sinh vẫn có trong Khám phá.
- Gỡ luôn phần code chỉ section này dùng: hiệu ứng tuyết riêng, CSS, 4 chuỗi chữ VI/EN và các kiểm thử trình duyệt của section.

## Unreleased - Báo cáo CSP rõ hơn để chuẩn bị chặn thật (2026-12-26)

- Chính sách CSP thêm `'report-sample'` cho script và style. Từ khoá này không nới chính sách, chỉ để báo cáo vi phạm kèm 40 ký tự đầu của đoạn bị chặn. Backend ghi đoạn mẫu này vào log sau khi che URL và chuỗi giống mã, giúp tìm đúng phần tử đang tạo thuộc tính `style` bị chặn trên trang thiệp và Studio.
- Dòng log `csp-violation` ghi thêm nhóm trình duyệt (`facebook`, `zalo`, `safari-ios`, `chrome`…), để tách nhiễu do trình duyệt trong app chèn vào khỏi lỗi thật. Không ghi nguyên User-Agent. Relay Hostinger chỉ chuyển User-Agent cho riêng `/api/designs/csp-report`, các API khác giữ nguyên.
- Sửa lỗi log báo cáo CSP ghi nguyên mã trang xác nhận `/success/<mã>`: nay che thành `/success/:token`, cùng mọi đoạn đường dẫn giống mã.
- Tài liệu vận hành thêm cách đọc báo cáo CSP trên Railway và điều kiện để chuyển sang chặn thật.

## Unreleased - Logo trang Quản trị đúng vị trí như trang khách (2026-12-26)

- Header trang Quản trị dùng cùng khung căn giữa và cỡ logo như header trang khách, nên logo, tên momevia và các nút bên phải nằm đúng chỗ như khi xem trang khách ở mọi cỡ màn hình. Header admin cao bằng header khách; thanh bên và trang con vẫn bám ngay dưới header.
- Bỏ nhãn "Quản trị" cạnh logo trong header admin. Lối vào trang Quản trị từ trang khách vẫn giữ nguyên.

## Unreleased - Nhận xét AI ngắn trong báo cáo Telegram (2026-12-25)

- Báo cáo ngày và tuần gửi vào nhóm Telegram có thêm 2–3 câu "Nhận xét (AI)" do Claude Haiku 5.5 viết từ bảng số đã tính sẵn: thay đổi đáng chú ý nhất và liên hệ giữa các chỉ số. Bật bằng `OPS_REPORT_AI_ENABLED=true` và `ANTHROPIC_API_KEY`; tắt mặc định.
- AI không tính số. Backend tính sẵn cả tỷ lệ người làm thiệp đã gửi thiệp, doanh thu trung bình mỗi đơn và tỷ lệ người truy cập tạo tài khoản; nhận xét có con số không nằm trong bảng, quá dài, có thẻ HTML, bị từ chối hoặc gọi lỗi thì bị bỏ, báo cáo vẫn gửi như cũ. Chỉ gửi số tổng cho AI, không có tên, email hay mã thiệp.
- Trang Quản trị → Vận hành hiện trạng thái nhận xét AI và lý do lần bị bỏ gần nhất; gửi thử báo có kèm nhận xét hay không. Bản xem trước không gọi AI để không tốn lượt.
- Thêm thư viện `@anthropic-ai/sdk` 1.25.0. Test đơn vị kiểm bảng số gửi cho AI, cách kiểm con số, yêu cầu gửi đi (model, effort thấp, định dạng JSON) và các trường hợp AI từ chối, lỗi mạng hay bịa số.

## Unreleased - Báo cáo số liệu hằng ngày và hằng tuần vào nhóm Telegram (2026-12-25)

- Backend gửi báo cáo vào nhóm Telegram lúc 08:00 giờ Việt Nam cho ngày hôm qua, và sáng thứ Hai cho tuần trước. Báo cáo gồm doanh thu, hoàn tiền (khi có), gói bán được (gói mới và mua thêm người), người gửi thiệp và số thiệp, người làm thiệp, tài khoản mới, lượt và người truy cập, kèm so sánh với kỳ trước. Số liệu do code tính từ cùng nguồn với trang Tổng quan và Hành trình, bỏ đơn thử và gói Admin cấp; tin nhắn không có tên hay email khách.
- Bật bằng biến `TELEGRAM_BOT_TOKEN` và `TELEGRAM_CHAT_ID`. Cấu hình thiếu hoặc sai không làm Backend dừng, token không xuất hiện trong log hay lỗi. Migration 054 thêm bảng `ops_report_deliveries` đánh dấu kỳ đã gửi, để Backend khởi động lại hay hai bản chạy song song lúc deploy không gửi trùng; chưa có bảng thì không tự gửi. Gửi lỗi thì thử lại sau 5 phút, tối đa 3 lần.
- Trang Quản trị → Vận hành có khung Báo cáo Telegram: trạng thái bot và bảng, xem trước báo cáo ngày hoặc tuần, nút gửi thử vào nhóm (cách nhau 30 giây) và 10 lần gửi gần nhất.
- Số liệu Tổng quan theo ngày có thêm số đơn thật đã thanh toán và số gói mới (không gồm đơn thử). Hướng dẫn cài bot trong docs/OPERATIONS.md.
- Test đơn vị kiểm tra kỳ báo cáo theo giờ Việt Nam, nội dung tin nhắn, cách gửi Telegram không lộ token, lịch gửi một lần mỗi kỳ, thử lại khi lỗi, thiếu bảng 054 và quyền Admin.

## Unreleased - Người nhận thấy hiệu ứng mở thư người gửi đã chọn; Cmd+C/Cmd+X sao chép lớp trên Safari (2026-12-25)

- Trang người nhận bắt đầu ở mức hiển thị nhẹ và chỉ nâng mức sau 8–10 giây chạy mượt, nên người nhận mở thư ngay thường không thấy hộp bật (mức nhẹ bỏ hẳn) và hiệu ứng hạt chỉ còn 5 hạt. Hộp bật giờ chạy ở mọi mức trừ mức an toàn; hiệu ứng mở thư và bất ngờ trong thư có tối thiểu 12 hạt. Hoa bung ở mức nhẹ vẫn đổi sang mưa cánh hoa vàng vì không đủ ngân sách điểm ảnh, nay cũng có tối thiểu 12 hạt.
- Safari chỉ bật lệnh Sao chép/Cắt/Dán khi có chữ được chọn, nên Cmd+C/Cmd+X trên lớp đang chọn (sticker, ảnh, chữ) có thể không làm gì. Studio giờ báo trước cho trình duyệt qua beforecopy/beforecut/beforepaste khi có lớp được chọn và không đang ở ô nhập chữ.
- Test trình duyệt mới mở thiệp ở chế độ người nhận và kiểm tra hộp bật hiện ra ở mức nhẹ; test Studio kiểm tra các sự kiện before* được chặn mặc định khi chọn lớp và không bị chặn trong ô nhập.

## Unreleased - Ảnh chụp điện thoại cỡ lớn tải lên được và giữ nét trong Card Studio (2026-12-25)

- Ảnh trên 16 triệu điểm ảnh hoặc rộng hơn 8192 px (ảnh 48–108 MP của nhiều điện thoại, ảnh panorama) bị báo "Ảnh quá lớn để chỉnh" khi tải vào khung ảnh, nhãn dán hay nền. Ảnh luôn được thu nhỏ trên máy trước khi tải lên nên giờ chỉ chặn ảnh trên 120 triệu điểm ảnh để giải mã an toàn.
- Ảnh chụp trên 2 MB trong khung ảnh được lưu với cạnh dài 2560 px như trước PR #105 thay vì 1024 px, nên không còn mờ khi người nhận phóng to. Trình duyệt chưa mã hoá được WebP (Safari) dùng JPEG cho ảnh không trong suốt thay vì thu nhỏ PNG xuống rất bé.
- Giới hạn tệp 25 MB chỉ áp cho chỗ tải ảnh của Card Studio; khung chỉnh ảnh của Creator lại thu nhỏ ảnh lớn như trước thay vì báo lỗi bằng câu chữ của Card Studio.
- Test trình duyệt của Studio tải ảnh JPEG 6000×3000 và kiểm tra máy chủ lưu ảnh 2560×1280; kiểm tra khung chỉnh ảnh Creator mở được với tệp 26 MB.

## Unreleased - Gõ trên thiệp không còn cắt lời nhắn dài xuống 1000 ký tự (2026-12-25)

- Card Studio cho lời nhắn dài tới 5000 ký tự, nhưng khi nhấp đúp hoặc nhấn Enter để gõ thẳng lên lời nhắn trên thiệp, ô gõ vẫn dùng giới hạn cũ 1000 ký tự. Chỉ cần gõ thêm một ký tự, lời nhắn dài hơn 1000 ký tự bị cắt bớt và bản đã cắt được tự lưu. Ô gõ trên thiệp giờ dùng chung giới hạn với ô Lời nhắn trong bảng Nội dung.
- Test trình duyệt của Studio thêm bước dán lời nhắn khoảng 1500 ký tự, gõ thêm trên thiệp và kiểm tra lời nhắn còn nguyên.

## Unreleased - Tối ưu mở và đọc thiệp trên điện thoại (2026-12-25)

- Trang nhận thiệp tải ít tài nguyên hơn, ưu tiên ảnh mẫu phù hợp màn hình và tải ảnh gốc khi phóng to để giữ độ nét.
- Cải thiện độ mượt khi mở thiệp, giữ nút đọc dễ chạm khi mở lại. Nếu phần hồi đáp hoặc RSVP tải lỗi, người nhận vẫn đọc được thiệp và có thể thử tải lại.
- Cần cập nhật ứng dụng và gói web Hostinger cùng phiên bản để dùng CSS và tài nguyên mới. Không cần migration cơ sở dữ liệu.

## Unreleased - Gửi lại được mã xác minh và mã đặt lại mật khẩu qua relay Gmail trên Hostinger (2026-12-25)

- Production đang tắt email tài khoản (trang Quên mật khẩu báo "Email khôi phục đang tạm tắt") vì Railway gói Hobby chặn SMTP nên backend không gửi thẳng tới Gmail được. Thêm `mail-relay.php` trên Hostinger: backend gửi thư qua HTTPS tới relay (dùng `RECOVERY_MAIL_URL` và `RECOVERY_MAIL_TOKEN` sẵn có, không sửa backend), relay gửi tiếp qua Gmail SMTP cổng 465 có TLS.
- Relay chỉ nhận POST có đúng token, kiểm tra địa chỉ người nhận, chặn xuống dòng trong tiêu đề để không chèn được header, giới hạn độ dài và giới hạn 8 thư mỗi giờ cho một người nhận, 400 thư mỗi ngày. Bộ đếm chỉ lưu mã băm của email; log không ghi người nhận.
- Bí mật (token, tài khoản Gmail, mật khẩu ứng dụng) nằm trong tệp riêng `momevia-mail-private.php` ngoài `public_html`, tách khỏi cấu hình relay API nên cấu hình mail sai không ảnh hưởng tuyến `/api`. `.htaccess` chuyển header Authorization cho riêng `mail-relay.php`.
- Hướng dẫn cài đặt ở docs/SUPPORT_INBOX.md; unit test chạy PHP thật với máy chủ SMTP giả.

## Unreleased - Sửa test thanh nổi khi gõ chữ và chuyển động sticker phía người nhận lúc qua lúc hỏng (2026-12-25)

- Test trình duyệt của Studio có lúc báo thanh nổi chưa ẩn khi bắt đầu gõ chữ trên thiệp. Thanh nổi được ẩn ở khung hình kế tiếp, còn test kiểm tra ngay lập tức nên trên máy CI chậm có lúc kiểm tra trước khi thanh kịp ẩn. Test giờ chờ thanh ẩn (tối đa 2 giây). Không đổi hành vi của Studio.
- Test thiệp phía người nhận có lúc hỏng khi đọc chuyển động của sticker chong chóng ngay sau khi bật lại chuyển động: animation chỉ được tạo ở lần tính lại style kế tiếp. Test giờ chờ animation xuất hiện rồi mới đọc số vòng quay.

## Unreleased - Sửa test thu phóng phong thư bị quá thời gian trên CI (2026-12-25)

- Test trình duyệt của Studio có lúc chờ quá 30 giây ở bước kiểm tra thu phóng phong thư: test chờ mọi chuyển động trong khung phong thư dừng hẳn, nhưng hạt hiệu ứng nền được tạo mới liên tục nên gần như không lúc nào dừng. Test giờ chỉ chờ chuyển động của chính phong thư và các khung bọc nó.

## Unreleased - Liên kết trong thiệp và giao diện tối

- Hỗ trợ chọn chữ để sao chép trong giao diện người nhận và mở các đường dẫn web dán trực tiếp vào lời nhắn.
- Cho phép gắn liên kết HTTP hoặc HTTPS vào lớp chữ. Người nhận có thể mở liên kết từ thiệp hoặc khung đọc thư.
- Tăng độ tương phản của nút chọn loại thiệp và nút Ảnh bìa trong Studio ở chế độ tối.

## Unreleased - Cách gói và mở thiệp

- Tự lọc hiệu ứng mở theo cách gói và nội dung thiệp. Các kiểu gói hỗ trợ Confetti, Lấp lánh và Trái tim sau khi mở hết, còn phong bì lọc hiệu ứng mực và bật giấy theo thiệp chính. Lựa chọn đã lưu dùng lại được khi đổi về kiểu tương thích.
- Xoay hộp ngăn kéo để kéo ngang sang phải, tăng chiều cao lòng khay và ưu tiên chỗ cho thiệp chính khi có nhiều vật phẩm. Pháo giấy, Lấp lánh và Trái tim phát từ lòng khay khi khay đã mở hết.
- Giữ dải nơ liền khi tháo, che thiệp đến lúc nắp gói tem hé mở. Phối nền mờ, màu và ánh sáng dịu hơn cho ô chọn và mô hình gói, giảm độ bóng của dấu trang trí.
- Tách chuyển động tháo nơ và xé tem khỏi bước mở nắp, giữ vết xé khi dừng giữa chừng. Thêm vân dệt, viền ép nhũ và quai vải có đường chỉ cho các mẫu hộp.
- Gắn sticker tự thêm lên bề mặt gói, ẩn sticker phong bì mặc định khi đổi cách gói và tách hướng dẫn mở xuống dưới. Mở sổ lớn hơn, nối lại gáy và hỗ trợ kéo mép để gói lại các kiểu có thể đóng.
- Phóng lớn hình xem trước của cả bảy kiểu gói và căn khung riêng cho cuộn thư, sổ kỷ niệm và hộp ngăn kéo để dễ nhìn khi chọn trên máy tính và điện thoại.
- Thêm sáu kiểu gói với 12 mẫu phối, màu bề mặt có thể chỉnh trong Studio và thao tác mở tương ứng trên link người nhận.
- Hỗ trợ kéo nơ, rút ngăn kéo, xé tem, trải cuộn thư, lật bìa sổ và mở thiệp hai cánh bằng chạm, kéo hoặc bàn phím.
- Ô chọn kiểu gói dùng chung bộ dựng và bề mặt với khung xem. Có thể phối màu theo mẫu thiệp, cùng chuyển động liền mạch cho mép giấy, nắp, quai và ngăn kéo.
- Giữ một cấu trúc và bề mặt xuyên suốt lúc đóng và mở. Thiệp nằm trong lòng hộp, trang sổ hoặc nếp gói trước khi người nhận chạm vào để đọc.
- Đổi mẫu sẽ đưa cảnh về chính diện. Khi lật ra sau, nắp, cánh, ngăn kéo và cuộn giấy giữ nguyên trạng thái đang mở, còn mặt in được che. Có nút Gói lại và cảnh được căn cao hơn. Khi bấm vào thiệp, chuyển cảnh bắt đầu từ đúng vị trí tờ thiệp đang nằm.

## Unreleased - Thiệp biết ơn, thư dài và thu phóng khi đọc

- Thêm hai mẫu Cảm ơn vì có bạn và Thư dài gửi người thương vào Kho thiệp, kèm bộ lọc Biết ơn và Thư dài.
- Tăng giới hạn lời nhắn Card Studio lên 5.000 ký tự và thêm bộ đếm. Khi đọc thư dài, tờ thư mở rộng cùng màu giấy, viền, hình trang trí và chữ ký của mẫu để người nhận cuộn đọc đủ nội dung.
- Cho phép người nhận phóng to, thu nhỏ và đưa thiệp về vừa khung trên máy tính và điện thoại.

## Unreleased - Vị trí kho thiệp trên trang chủ

- Sắp xếp các phần trang chủ theo thứ tự dịp thiệp, cách bắt đầu, kho thiệp và hướng dẫn tạo thiệp. Làm nổi bật tiêu đề kho thiệp và dùng bảng màu hồng tím hài hòa cho các phần ở chế độ sáng, tối.

## Unreleased - Xem trang thiệp và chỉnh ảnh trong Studio

- Tải trước ảnh ở trang thiệp kế tiếp. Đặt nút Chia sẻ ở góc dưới bên phải, có khoảng trống riêng khi đang đọc thiệp nhiều trang.
- Dán ảnh hoặc văn bản từ ứng dụng khác để tạo và chọn lớp tương ứng. Studio tự thu nhỏ ảnh vượt giới hạn gửi và hỗ trợ chỉnh độ đậm của ảnh đặt trên mặt thiệp.
- Cho phép tải ảnh lớp lót phong thư trực tiếp trong bản thiết kế.
## Unreleased - Studio: thu phóng chỉ đổi cỡ phong thư, hiệu ứng nền và nút Nhạc/Hiệu ứng giữ nguyên (2026-12-24)

- Ở trang Phong thư của Studio, kéo thu phóng giờ chỉ làm phong thư to/nhỏ. Hiệu ứng nền (tim, cánh hoa, đom đóm...) luôn phủ kín đúng khung đang thấy, không co lại thành một ô nhỏ khi thu nhỏ hay tràn ra ngoài khi phóng to.
- Nút Nhạc và Hiệu ứng luôn nằm ở góc trên bên phải khung, giữ nguyên cỡ ở mọi mức thu phóng và không trôi đi khi cuộn phong thư đang phóng to.
- Khi thu nhỏ dưới mức vừa khung, phong thư thu nhỏ ở giữa khung thay vì cả khung phong thư (kèm nền và nút) co lại.
- Test trình duyệt của Studio kiểm tra thêm: ở mức phóng to nhất và khi cuộn tới cuối, hiệu ứng nền vẫn phủ đúng khung và nút Nhạc/Hiệu ứng vẫn ở đúng góc.

## Unreleased - Sửa test kéo tem lúc qua lúc hỏng; test gõ chữ trên thiệp ghi lại trạng thái khi hỏng (2026-12-24)

- Tìm ra nguyên nhân còn lại của test kéo tem lên khỏi túi lúc qua lúc hỏng ("dịch 0.2%"): sau khi kéo tem xuống đáy, cảnh phong thư đổi đệm trên với chuyển động 520ms nên cả phong thư trượt xuống. Test tính điểm bấm khi phong thư còn đang trượt, đến lúc nhấn chuột thì điểm đó đã nằm trên phong thư, cú kéo xoay phong thư thay vì kéo tem. Test giờ chờ mọi chuyển động của vật phẩm và khung chứa nó dừng hẳn rồi mới chọn điểm bấm. Chạy lặp riêng: trước khi sửa hỏng 3/8 lượt.
- Test Studio thỉnh thoảng hỏng trên CI ở bước nhấn Enter để gõ chữ ngay trên thiệp: ô sửa chữ có mặt nhưng không có focus (1 lần trong 6 lượt CI kể từ khi có tính năng). Trên máy local chưa tái hiện được sau hơn 50 lượt, kể cả khi làm chậm CPU. Test giờ chờ tối đa 2 giây cho ô sửa chữ nhận focus; vẫn không có thì báo phần tử đang giữ focus, ô còn trên trang không, khung soạn đang ở trạng thái nào và 40 lần focus di chuyển gần nhất.
- Chỉ đổi test, ứng dụng không đổi, không cần deploy. Không đổi database.

## Unreleased - Dọn khai báo CSS bị đè không còn tác dụng (2026-12-24)

- Xoá 39 khai báo CSS luôn bị một rule cùng selector, cùng file, cùng điều kiện màn hình phía sau đè lên (ví dụ màu nền cũ của nút tím, khoảng cách cũ của thanh công cụ Studio trên điện thoại), cùng 5 rule chỉ còn rỗng sau khi xoá. Nằm ở artwork.css, card-studio.css, components.css, editor-workspace.css, editor.css và layout.css.
- Không có khai báo nào dùng !important, nên giao diện giữ nguyên trên mọi trang. 46 selector khai báo hai lần trong cùng file vẫn để nguyên, vì gộp sẽ đổi thứ tự áp dụng CSS.
- Chỉ đổi trang tĩnh, deploy Hostinger là đủ. Không đổi database.

## Unreleased - Admin Tính năng khóa: lọc sticker theo nhóm và trạng thái, chia trang, hiệu ứng ghi rõ khóa/mở (2026-12-24)

- Sticker trong tab Tính năng khóa lọc được theo nhóm (Giáng sinh, Sinh nhật... kèm số sticker mỗi nhóm) và theo trạng thái Tất cả / Miễn phí / Đang khóa, cùng ô tìm kiếm như trước. Lưới chia trang 48 sticker, có dòng "Hiển thị 1–48 trong 713 sticker" và nút Trang trước/Trang sau; không còn khung cuộn riêng nằm trong trang.
- Nút khóa/mở hàng loạt áp dụng cho mọi sticker đang lọc (mọi trang, không chỉ trang đang xem) và ghi rõ số lượng, ví dụ "Khóa 86 sticker đang lọc"; nút mờ đi khi không còn sticker nào để khóa hoặc mở.
- Mỗi ô sticker có dòng trạng thái Miễn phí / Đang khóa. Sửa lỗi ảnh sticker dáng cao (như nến, hoa, mũ tiệc) tràn ra ngoài ô và đè lên tên: cả 713 sticker giờ nằm gọn trong khung ảnh.
- Hiệu ứng mở thiệp phân biệt bằng ổ khóa đóng/mở và chữ Miễn phí / Đang khóa dưới tên, không chỉ bằng màu viền; tên dài không còn bị bóp thành nhiều dòng.
- Chỉ đổi giao diện trang quản trị, cách lưu cài đặt giữ nguyên. Có thêm chữ vi/en nên deploy Railway trước, rồi tới Hostinger. Không đổi database.

## Unreleased - Admin Gói thiệp & Flash Sale chia tab, thanh Lưu chỉ hiện khi có thay đổi (2026-12-24)

- Trang Gói thiệp & Flash Sale chia năm tab: Thu phí & thanh toán, Giá gói, Tính năng khóa, Flash Sale, Cấp gói thủ công. Mỗi lúc chỉ hiện một nhóm nên không phải cuộn cả trang dài. Địa chỉ trang nhớ tab đang mở (ví dụ /admin/card-plan?tab=sale), dùng được bằng bàn phím (mũi tên trái/phải, Home, End); trên điện thoại tab xếp thành lưới hai cột.
- Thanh Lưu cài đặt chỉ hiện khi có thay đổi chưa lưu, ghi rõ thay đổi nằm ở tab nào (tab đó có chấm nhỏ), không còn che nội dung lúc chưa sửa gì. Lưu xong thanh báo "Đã lưu" vài giây rồi ẩn. Ô nhập sai nằm ở tab khác thì trang tự mở tab đó. Rời trang khi còn thay đổi chưa lưu thì được hỏi trước.
- Tab Thu phí & thanh toán tách rõ hai việc: công tắc Thu phí Gói thiệp (bật/tắt giá và tính năng khóa, có hiệu lực sau khi Lưu) và Tạm dừng nhận thanh toán (chặn đơn mới ngay khi payOS gặp sự cố). Tạm dừng và mở lại giờ có hộp xác nhận. Địa chỉ webhook payOS chuyển sang mục Cấu hình thanh toán riêng.
- Flash Sale: form tạo đợt chỉ mở khi bấm Tạo đợt sale (có nút Huỷ). Danh sách chia nhóm Đang chạy, Sắp diễn ra, Đã kết thúc; báo cáo mỗi đợt gập sau nút Xem báo cáo (đợt đang chạy mở sẵn), đợt đã kết thúc hiện 5 đợt gần nhất kèm nút Xem thêm. Tab Flash Sale có nhãn Đang chạy khi có đợt đang diễn ra.
- Dùng được ở chế độ sáng, tối và trên điện thoại. Có thêm chữ vi/en nên deploy Railway trước, rồi tới Hostinger. Không đổi database.

## Unreleased - Vật phẩm trong phong thư không nhảy về chỗ cũ khi đang kéo (2026-12-24)

- Sửa lỗi kéo tem, ảnh hay vật phẩm kèm trong phong thư mà khung Studio đổi cỡ đúng lúc đang kéo (thanh địa chỉ trên điện thoại co giãn, xoay máy, thu gọn bảng): vật phẩm bị kéo về chỗ đã lưu giữa chừng. Giờ vật phẩm đang kéo giữ nguyên theo tay, các vật phẩm khác vẫn căn lại theo khung mới.
- Đây là nguyên nhân test trình duyệt kéo tem lúc qua lúc hỏng ("dịch 0%"). Test giờ cố ý đổi cỡ khung giữa lúc kéo để giữ lỗi này không quay lại.
- Test Xem trước trang phản hồi (thỉnh thoảng không thấy ô tên) chưa tái hiện được: chạy riêng 27 lần đều qua, kể cả khi làm chậm CPU. Khi hỏng, test giờ ghi lại Xem trước đang hiện gì để lần sau tìm ra nguyên nhân.
- Chỉ đổi trang tĩnh, deploy Hostinger là đủ. Không đổi database.

## Unreleased - Studio: nút, ô màu và khoảng cách gọn hơn (2026-12-24)

- Trên màn hình cảm ứng, ô màu lớn hơn (36px thay vì 30px), nút "Tất cả" và "Bỏ chọn tất cả" cao 44px nên dễ bấm trúng hơn.
- Bút vẽ trên điện thoại có ô màu 30px thay vì 24px; nhãn tên bút lớn hơn (12px) để dễ đọc.
- Nút nhóm trong bảng (ví dụ "Khối tương tác", "Thiệp phản hồi") nằm gọn trên một dòng ở màn 1280; nút "Quay lại" ở bảng thuộc tính không còn xuống dòng.
- Ảnh thu nhỏ của dải trang trên điện thoại nhỏ lại một chút để canvas rộng hơn; nút Chọn nhiều và thu phóng vẫn nằm trên dải trang.
- Chỉ đổi trang tĩnh, deploy Hostinger là đủ. Không đổi database.

## Unreleased - Studio: dải trang dưới canvas, thanh công cụ nổi, gõ chữ ngay trên thiệp (2026-12-24)

- Thiệp chúc nhiều trang có dải ảnh thu nhỏ từng trang ngay dưới canvas: bấm ảnh để chuyển trang (vẫn ở nhóm đang soạn, ví dụ Thiết kế hay Thành phần), nút Thêm trang và Tùy chọn trang (đổi tên, đổi thứ tự, nhân bản, xoá, thêm trang theo mẫu, hiệu ứng chuyển trang). Bảng Nội dung không còn phần quản lý trang. Thiệp mời giữ dải trang chi tiết như cũ.
- Khi chọn một phần tử trên thiệp, thanh công cụ nổi hiện ngay dưới phần tử với thao tác hay dùng của đúng loại đó: chữ có Sửa chữ, Đậm, Nghiêng, chữ nhỏ hơn/lớn hơn; khung ảnh có Đổi ảnh; mọi phần tử có Nhân bản, Xoá và nút ⋮ cho các thao tác còn lại (lên trên, xuống dưới, ẩn, khoá, nhóm) như trước.
- Nhấp đúp vào chữ (hoặc nhấn Enter khi đang chọn đoạn chữ) để gõ thẳng trên thiệp. Esc, Ctrl+Enter, Enter ở tên một dòng hoặc nhấp ra ngoài là xong. Kéo thả phần tử giữ nguyên như cũ. Tên người nhận, tên người gửi và lời nhắn gõ trên thiệp ghi vào thông tin gửi thiệp; chữ uốn cong và ngày giờ sự kiện vẫn sửa ở bảng bên.
- Hoàn tác hoạt động với mọi thay đổi trên. Dùng được ở chế độ sáng, tối và trên điện thoại (nút Chọn nhiều và thu phóng nhích lên trên dải trang). Có thêm chữ vi/en nên deploy Railway trước, rồi tới Hostinger. Không đổi database.

## Unreleased - Studio: Thiết kế một cấp, thông tin gửi thiệp mở sẵn, Tiện ích rõ hơn (2026-12-24)

- Thông tin gửi thiệp (tên người nhận, tên người gửi, lời nhắn và cách gửi) luôn mở sẵn ở đầu bảng Nội dung, không còn là mục gập phải bấm mới thấy.
- Thiết kế chỉ còn một hàng nút: các nhóm của Phong thư (Giấy, Chất liệu, Họa tiết, Lớp lót) đứng cùng hàng với Niêm phong và Phông nền; ở Thiệp chính là Giấy, Chất liệu, Họa tiết, Viền. Bỏ hàng tab thứ hai bên trong bảng nên chỉ bấm một lần là tới đúng lựa chọn. Studio vẫn nhớ nhóm đang mở khi đổi Phong thư/Thiệp chính. Trên điện thoại các nhóm này nằm trong ô chọn mục như trước.
- Tiện ích chia hai tiêu đề "Trên thiệp" (Khối tương tác, Thiệp phản hồi) và "Kèm trong phong thư" (Hộp quà, Bộ đếm giờ, Đĩa than, Video); trên điện thoại ô chọn cũng chia theo hai nhóm này. Mục "Trên thiệp" đổi tên thành "Khối tương tác", "Phản hồi" thành "Thiệp phản hồi".
- Mỗi khối tương tác có một dòng mô tả ngắn (ví dụ Đếm ngược "nằm ngay trên thiệp", khác Bộ đếm giờ kèm phong thư). Ba khối Lịch, Ngày giờ, Lưu lịch gộp vào một mục "Ngày giờ", bấm mở ra mới chọn kiểu. Thiệp đã có các khối này không đổi gì.
- Dùng được ở chế độ sáng, tối và trên điện thoại. Có đổi chữ vi/en nên deploy Railway trước, rồi tới Hostinger. Không đổi database.

## Unreleased - Bức tường thiệp trang chủ không còn kẹt khi cuộn nhanh (2026-12-24)

- Sửa lỗi bức tường thiệp ở trang chủ thỉnh thoảng đứng mãi ở trạng thái đang tải, không hiện mẫu nào: khi người dùng cuộn tới (hoặc nhảy thẳng tới mục) trước lúc trình duyệt kịp báo lần đầu, trình duyệt gom hai trạng thái "chưa thấy" và "đã thấy" vào một lần báo, còn trang chỉ đọc trạng thái đầu. Trang giờ đọc trạng thái mới nhất.
- Sửa cùng lỗi cho hiệu ứng lễ hội ở đầu trang chủ và lớp tuyết rơi của mục lễ hội (có thể không chạy hoặc không dừng đúng lúc).
- Đây cũng là nguyên nhân test trình duyệt trang lễ hội lúc qua lúc hỏng trên CI. Chỉ đổi trang tĩnh, deploy Hostinger là đủ. Không đổi database.

## Unreleased - Bảng Thiết kế chia nhóm và canvas rộng hơn (2026-12-24)

- Bảng Thiết kế của Thiệp chính chia thành bốn tab nhỏ: Giấy (dáng, cỡ, màu, màu chuyển sắc), Chất liệu (chất liệu, texture), Họa tiết và Viền. Bảng Phong thư cũng có bốn tab: Giấy, Chất liệu, Họa tiết và Lớp lót (lớp lót không còn nằm trong mục gập). Mỗi lúc chỉ hiện một nhóm nên không phải cuộn dài để tìm lựa chọn.
- Thanh tab bám đầu bảng khi cuộn, dùng được bằng bàn phím (mũi tên trái/phải, Home, End) và có nhãn cho trình đọc màn hình. Studio nhớ tab đang mở khi đổi Phong thư/Thiệp chính hoặc khi bảng vẽ lại.
- Canvas rộng hơn: cột bảng hẹp lại (khoảng 360px ở màn 1440, 320px ở màn 1280 thay vì 403/358px), dòng gợi ý nằm cùng hàng với tab Phong thư/Thiệp chính thay vì chiếm một hàng riêng. Ở màn 1280×720 thiệp hiện lớn hơn khoảng 5%.
- Khi bảng hẹp, nút Hướng dẫn chỉ còn biểu tượng để tiêu đề "Thiết kế" không bị cắt. Câu dẫn của bảng Thiết kế ghi đúng chỗ soạn chữ (Nội dung) và ảnh, sticker (Thành phần).
- Dùng được ở chế độ sáng, tối và trên điện thoại. Có thêm chữ vi/en nên deploy Railway trước, rồi tới Hostinger. Không đổi database.

## Unreleased - Thanh công cụ Studio xếp lại theo 7 nhóm (2026-12-23)

- Thanh bên Studio xếp lại thành 7 nhóm theo việc người dùng cần làm: Nội dung, Thiết kế, Thành phần, Hiệu ứng, Âm nhạc, Tiện ích, Các lớp. Mỗi lúc chỉ một nhóm được tô sáng; mục Chi tiết không còn luôn sáng như trước.
- Phong thư và Thiệp chính chỉ còn chọn ở thanh phía trên canvas, không lặp lại trong thanh bên. Ở các nhóm Thiết kế, Thành phần và Các lớp, đổi Phong thư/Thiệp chính vẫn giữ nhóm đang mở và chuyển sang mục tương ứng (ví dụ Sticker phong thư sang Sticker trên thiệp). Tiêu đề bảng có nhãn nhỏ "Phong thư" hoặc "Thiệp chính" cho biết đang sửa phần nào.
- Nội dung gồm "Lời và chữ" (thông tin gửi thiệp, nút thêm Tiêu đề/Chữ, trang và hiệu ứng chuyển trang) và "Chi tiết sự kiện" cho thiệp mời. Thành phần gom khung ảnh, đường kẻ, sticker, vẽ tay và các vật phẩm kèm phong thư, tách theo loại. Tiện ích gom các khối trên thiệp (hộp quà ngẫu nhiên, lịch, RSVP…, khối kỷ niệm để trong mục gập), lời đáp, quà, đếm ngược, lời nhắn thoại và video. Các lớp có danh sách lớp trên thiệp và vật phẩm trong phong thư.
- Bấm vào phần tử trên thiệp khi đang ở Thành phần, Tiện ích hay Các lớp thì vẫn ở nhóm đó và mở bảng thuộc tính, không bị đẩy về Nội dung. Bấm sang nhóm khác trên thanh bên thì bỏ chọn phần tử để hiện danh sách của nhóm đó (riêng Nội dung vẫn giữ phần tử đang sửa). Nút quay lại trong bảng thuộc tính đổi thành "Quay lại".
- Thêm biểu tượng cho các nhóm mới. Dùng được ở chế độ sáng, tối và trên điện thoại (thanh nhóm cuộn ngang, mục con chọn bằng ô thả xuống). Gỡ CSS và chữ vi/en của các nhóm cũ không còn dùng. Dữ liệu thiệp không đổi.
- Có đổi chữ vi/en nên deploy Railway trước, rồi tới Hostinger. Không đổi database.

## Unreleased - Khung quản trị riêng cho Admin (2026-12-23)

- Trang /admin có header riêng, tách khỏi header khách: logo, nhãn "Quản trị", nút "Xem trang khách", chế độ sáng/tối, ngôn ngữ và tài khoản. Bỏ menu khách, dải thông báo, footer và đèn lễ hội trong khu quản trị. Trên điện thoại header chỉ còn biểu tượng, vừa cả màn hình 320px. Trang khách và trình thiết kế mẫu không đổi.
- Khu quản trị dùng hết chiều rộng màn hình, thanh bên bám cạnh trái thay vì để khoảng trống. Thanh bên thu gọn được về dạng chỉ còn biểu tượng (rê chuột hiện tên trang), trình duyệt nhớ lựa chọn cho lần sau. Trên điện thoại vẫn là menu "Điều hướng quản trị" như cũ.
- Danh mục Card Studio: ô Lọc trạng thái hẹp lại, ô tìm kiếm có gợi ý "Nhập tên hoặc mã, ví dụ cherry-post". Hàng đang rê chuột có vạch tím bên trái. Nút Ẩn chuyển vào menu ba chấm của từng hàng (Esc hoặc bấm ra ngoài để đóng). Bấm tiêu đề cột Cập nhật để xếp mới nhất, cũ nhất hoặc về thứ tự mặc định; lựa chọn giữ trên đường dẫn. Mục chưa từng sửa luôn nằm cuối.
- Gộp các quy tắc CSS bị đè giữa admin-workspace.css và admin-console.css (thanh bên cũ màu xanh bị ghi đè hoàn toàn) và gộp các selector lặp trong bảng danh mục. Không đổi giao diện các trang admin khác.
- Máy chủ nhận thêm tham số sort cho danh sách danh mục (giá trị lạ trả lỗi 400) và có thêm chữ vi/en, nên deploy Railway trước, rồi tới Hostinger. Không đổi database.

## Unreleased - Bảng dữ liệu phẳng cho Danh mục Card Studio (2026-12-23)

- Danh sách Danh mục Card Studio của Admin chuyển từ các thẻ rời sang một bảng dữ liệu phẳng: một khung viền, hàng ngăn bằng đường mảnh, tô nhẹ khi rê chuột. Đầu bảng chữ in hoa trên nền tím nhạt. Cột thao tác thẳng hàng ở mọi dòng, nút không còn xuống hàng.
- Thêm số mục theo bộ lọc (kèm trang hiện tại) phía trên bảng, và cột Cập nhật (ngày sửa gần nhất; mục mặc định chưa từng sửa hiện "–").
- Thẻ Bộ thiết kế/Sticker/Chủ đề/Tài nguyên đổi sang kiểu gạch chân màu tím của admin, thay cho nền xanh lá lệch tông; trên điện thoại vuốt ngang được.
- Nút "Mở" đổi thành "Chi tiết". Ẩn và Khôi phục là nút chữ nhẹ, Xuất bản mang màu nhấn. Dòng "Có chỉnh sửa chưa công bố" tô màu nổi để dễ thấy.
- Gỡ hẳn tính năng gói mẫu JSON vì không còn dùng: dải "Tệp gói mẫu (.json)" và nút "Nhập gói thành bản nháp" trên Danh mục, nút "Xuất gói mẫu" trong chi tiết mẫu thiệp, hai đường API tải/nhập gói ở máy chủ và chữ vi/en đi kèm. Mẫu thiệp, bản nháp và cách tạo mẫu khác không bị ảnh hưởng.
- Dùng được ở chế độ sáng, tối và trên điện thoại. Có đổi chữ vi/en và máy chủ, nên deploy Railway trước, rồi tới Hostinger.

## Unreleased - Ảnh trong Studio và trang thiệp tiếp theo (2026-12-23)

- Ảnh lớn hơn 2 MB (thường là ảnh chụp điện thoại) không còn bị từ chối: Studio tự thu nhỏ trên máy (cạnh dài tối đa 2560px, WebP) rồi mới tải lên, kể cả ở khung chỉnh ảnh. Ảnh GIF/AVIF/BMP mà trình duyệt đọc được cũng được chuyển sang WebP. Máy chủ vẫn giữ giới hạn 2 MB như cũ.
- Dán ảnh bằng Ctrl+V (⌘V) trong Studio: đang chọn một khung ảnh thì thay ảnh của khung, không thì thêm khung ảnh mới. Dán trong ô nhập vẫn là dán chữ, chép/dán phần tử trên thiệp vẫn như trước.
- Thêm thanh Độ trong suốt (0–90%) cho khung ảnh trên thiệp; thiệp đã gửi hiển thị đúng độ trong suốt.
- Lớp lót phong thư cho mọi người gửi (kể cả khách) tải ảnh riêng làm họa tiết, chỉnh được độ đậm, thu phóng và vị trí. Trước đây nút này chỉ hiện với tài khoản creator.
- Khung đọc thiệp nhiều trang tải trước ảnh và phông chữ của trang kề bên, nên chuyển sang trang 2 hiện nội dung ngay thay vì chờ tải.
- Bảng Nội dung và thiết kế ở trang Tổng quan admin dễ đọc hơn ở chế độ tối: số liệu, tiêu đề cột và liên kết dùng màu sáng.
- Thêm trường opacity cho khung ảnh trong dữ liệu thiệp, nên deploy Railway trước, rồi tới Hostinger.

## Unreleased - Nhận báo cáo CSP có Origin null (2026-12-23)

- Sửa lỗi báo cáo vi phạm CSP bị từ chối (403): trình duyệt gửi báo cáo kèm "Origin: null" vì trang dùng Referrer-Policy no-referrer, nên log Railway không có dòng csp-violation nào dù có vi phạm.
- Chỉ riêng /api/designs/csp-report nhận Origin null; nguồn lạ và mọi POST khác có Origin null vẫn bị chặn. Sau khi deploy Railway, đếm lại vài ngày log csp-violation rồi mới chuyển CSP sang chặn thật.

## Unreleased - Nút chuyển trang và chia sẻ cho người nhận (2026-12-23)

- Sửa lỗi ở thiệp nhiều trang: nút "Chia sẻ lên story" đè lên nút chuyển trang trong khung đọc của người nhận.
- Gộp hai nút vào một hàng dưới thiệp, rộng đúng bằng thiệp: nút "Chia sẻ" bên trái, cụm chuyển trang bên phải gồm mũi tên tròn ‹ ›, nhãn "Trang 1/2" (hoặc tên trang) và mũi tên sau, gần ngón cái và cùng hướng vuốt. Trang đầu/cuối làm mờ mũi tên thay vì ẩn để cụm nút không xê dịch. Tên trang dài được cắt bằng dấu "…".
- Thiệp một trang, thiệp mời và trang có phần lời đáp giữ nguyên vị trí nút chia sẻ. Studio giữ nguyên nút Trang trước/Trang sau. Có thêm chữ trong vi/en nên deploy Railway trước, rồi tới Hostinger.

## Unreleased - Gỡ bốn loại da khỏi Studio (2026-12-23)

- Gỡ Da rắn, Da trăn ánh ngọc, Da cá sấu cognac và Da cá sấu khỏi Họa tiết (thiệp, phong bì, lót phong bì, từng trang), Nền và Viền trong Studio.
- Bỏ các mục Hoa văn và Nền tương ứng khỏi Danh mục Card Studio của Admin, kể cả bản ghi đã lưu trong kho dữ liệu; Admin không xem hay ẩn/khôi phục được nữa.
- Thiệp đã gửi, bản nháp và mẫu cũ dùng bốn loại da này vẫn hợp lệ và hiển thị đúng. Deploy Railway trước, rồi tới Hostinger.
- Migration 053_retire_leather_resources xoá 8 dòng Hoa văn/Nền của bốn loại da và lịch sử của chúng trong danh mục Card Studio. Thiệp không trỏ vào các dòng này nên không bị ảnh hưởng. Sao lưu database trước khi chạy.
- Gỡ hẳn Da cá sấu khỏi code: phần vẽ, ảnh crocodile.webp, chữ vi/en và script tạo ảnh. Production không có thiệp, bản nháp hay mẫu nào dùng nó. Bản nháp khách còn lưu trong trình duyệt mà dùng Da cá sấu sẽ tự đổi về Trơn khi mở lại. Ba loại da còn lại vẫn giữ để thiệp cũ hiển thị đúng. Deploy Railway trước, rồi tới Hostinger.

## Unreleased - Khám phá thiệp trên trang chủ

- Thêm tiêu đề Kho thiệp phía trên hai hàng mẫu. Hiển thị hai hàng thiệp trên nền dịu theo chế độ sáng hoặc tối với một nút Mở kho thiệp. Người xem có thể vuốt và mở thử từng mẫu. Đặt kho thiệp ngay sau phần mở đầu, tiếp đến là hướng dẫn, thiệp theo mục đích, thiệp theo dịp và bộ sưu tập.

## Unreleased - Đôi nhẫn giao duyên

- Dùng cùng hình đôi nhẫn vàng đan nhau trong danh sách hiệu ứng và trên phong bì. Ánh sáng lướt qua hai nhẫn khi mở thiệp.

## Unreleased - Xem thử hiệu ứng trong Studio

- Giữ nguyên phong bì và nội dung thiệp khi đổi hiệu ứng mở. Bấm lại hiệu ứng đang chọn để phát lại ngay trên thiệp.
- Giữ danh sách hiệu ứng mở thiệp và vị trí cuộn khi chọn hoặc phát lại để có thể thử liên tiếp nhiều hiệu ứng.

## Unreleased - Hiệu ứng mở thiệp giấy

- Gỡ hai lựa chọn Mở nếp gấp và Xé theo đường răng cưa trong Studio. Thiệp cũ dùng hai hiệu ứng này sẽ mở theo cách thông thường.
- Thiệp pop-up dựng lên từ trong túi phong bì và dừng ở vị trí đã sắp. Chữ hiện bằng mực lần lượt từ trái sang phải.

## Unreleased - Mẫu thiệp theo dịp trên trang chủ

- Hiển thị mẫu đã xuất bản từ kho Studio trong mục chọn dịp, mở đúng mẫu khi chọn và bổ sung các biến thể còn thiếu.
- Mở thẳng mẫu đã chọn trên trang chủ trong Studio mẫu khi quản trị viên bấm ảnh.

## Unreleased - Tổ chức lại cấu trúc Momevia (2026-12-21)

- Tách phụ thuộc vòng giữa các module backend, tầng web và Card Studio.
- Nhóm mã nguồn và bộ kiểm thử theo nghiệp vụ, giữ hợp đồng API, dữ liệu và giao diện.
- Kiểm tra vòng phụ thuộc bằng AST và phát hiện test trong các thư mục con.
- Cập nhật trình điều khiển MySQL lên bản vá bảo mật 3.25.0.

## Unreleased - Điều khiển Creator và giao diện quản trị (2026-12-21)

- Thêm điều khiển tiếp nhận hoạt động Creator trong Quản trị, giữ mẫu đã công khai, kho riêng, quyền đã mua và đối soát khi tạm dừng.
- Thêm công tắc riêng cho hồ sơ Creator, kho tài nguyên Sender và tiếp nhận công bố mẫu ngay trên trang quản trị.
- Giữ khung điều hướng Admin khi đổi mục, cải thiện độ tương phản chế độ tối và hiển thị trực tiếp các bộ lọc hỗ trợ.
- Thu gọn hướng dẫn kênh gửi mặc định và căn trên các bộ lọc yêu cầu khi giá trị dài.

## Unreleased - Tài nguyên cá nhân và gói Creator (2026-12-18)

- Mở thư viện riêng cho Sender, thêm tải tệp đủ quyền trong Card Studio và giữ quy trình gửi thiệp cá nhân.
- Thêm Công khai mẫu vào Card Studio, dùng bản nháp đã lưu và quy trình Creator hiện có.
- Thêm gói nhiều mẫu và tài nguyên có một giá, kiểm duyệt theo phiên bản và mua mô phỏng trong môi trường kiểm thử.

## Unreleased - Thanh lọc Khám phá (2026-12-18)

- Gộp danh sách mẫu, đưa tìm kiếm và các bộ lọc vào bảng Lọc mẫu thiệp, điều chỉnh kích thước và độ tương phản.

## Unreleased - Cập nhật hồ sơ và hiệu ứng Creator (2026-12-18)

- Cập nhật quyết định duyệt trên trang hồ sơ Creator đang mở và giữ các trường đang sửa.
- Cho phép Creator thêm hiệu ứng nền từ WebP động hoặc GIF, chỉnh tốc độ và xem chuyển động trên thiệp.

## Unreleased - Nhật ký Cộng đồng Creator (2026-12-18)

- Thêm bộ lọc trực tiếp theo nhóm hoạt động, ảnh thu nhỏ và liên kết xem ảnh trong nhật ký quản trị Cộng đồng Creator.

## Unreleased - Công cụ ảnh Creator và Khám phá chung (2026-12-18)

- Hiển thị mẫu Momevia và mẫu Creator trong một lưới Khám phá với tìm kiếm, lọc nguồn, giá và phân trang chung.
- Thêm tải ảnh, cắt và xoay sticker trong Card Studio. Creator có thể dùng ảnh cho giấy thiệp, phong thư, lớp lót, phông nền, vật phẩm và hiệu ứng chuyển động.
- Giữ riêng ảnh mặc định. Creator gửi duyệt từng ảnh và chọn ảnh đã duyệt để đi kèm mẫu. Sender nhận bản sao gắn với thiết kế khi dùng mẫu.

## Unreleased - Ảnh đại diện và quản trị cộng đồng (2026-12-18)

- Cho phép Creator tải ảnh đại diện hoặc chọn hình có sẵn. Ảnh công khai sau khi hồ sơ được duyệt.
- Chia trang Cộng đồng Creator của Admin thành các mục, ưu tiên hồ sơ chờ duyệt và dùng một nút làm mới cho mục đang xem.

## Unreleased - Không gian Creator (2026-12-17)

- Thêm hồ sơ tác giả, thư viện sticker riêng, gửi duyệt và dùng mẫu cộng đồng sau cờ tính năng. Giữ quyền Sender, Admin và luồng Gói thiệp hiện tại.
- Làm sạch thông tin riêng và giữ khung ảnh trống khi tặng lại thiệp. Bản đã gửi được giữ nguyên.
- Bổ sung mô phỏng đăng ký năm, đơn mẫu, đối soát và sổ Creator trong môi trường thử nghiệm cô lập.
- Cần migration `052_creator_community` (một bảng mới, không đổi dữ liệu cũ), chạy sau `051_card_plan_vouchers`.

## Unreleased - Mã giảm giá khi mua Gói thiệp (2026-12-18)

- Cập nhật 19/12: dải sale ở Không gian của tôi nằm trong khung nội dung, cùng bề rộng và khoảng cách với Trang chủ và Khám phá. Trước đó dải sale tràn gần hết bề ngang và lộ một mảng nền riêng bên dưới.
- Cập nhật 19/12: thiết kế lại hộp thoại mua Gói thiệp cho thoáng. Trên máy tính chia hai cột phẳng: trái là quyền lợi, phải là số người nhận, mã giảm giá và thanh toán; xem hết trong một màn hình, không phải cuộn. Trên điện thoại, tổng tiền và nút Thanh toán luôn nằm ở đáy. Bỏ các khung lồng nhau, khoảng cách theo thang 8/16/24/32px, câu chữ ngắn hơn, chi tiết giá chỉ hiện khi mua thêm người hoặc dùng mã. Hộp thoại "Tạm dừng mua" dùng cùng kiểu. Deploy Railway trước, rồi tới Hostinger.
- Trang quản trị có mục **Mã giảm giá** (`/admin/vouchers`): tạo mã giảm theo phần trăm, số lượt dùng, thời gian áp dụng (không bắt buộc) và công tắc "Dùng được khi đang sale" (mặc định tắt). Mỗi mã hiện số lượt đã dùng, số đơn chưa thanh toán xong, tiền thu và tiền đã giảm; sửa, tắt, bật lại được. Mã đã có đơn chỉ tắt được, không xoá được. Mọi thay đổi ghi vào nhật ký quản trị.
- Cập nhật 19/12: ô "Mã giảm giá" luôn hiện trong hộp thoại mua gói, kể cả khi chưa có mã nào đang phát hành (trước đó ô tự ẩn). Nhập mã không có thì báo mã không đúng hoặc đã ngừng áp dụng. Chỉ cần deploy Railway.
- Hộp thoại mua gói có ô "Mã giảm giá". Áp mã xong hiện dòng tiền giảm và tổng mới; lý do mã không dùng được hiện ngay dưới ô nhập. Gõ mã mà chưa bấm Áp dụng thì nút Thanh toán áp mã trước, chưa tạo đơn. Mã được giữ khi hộp thoại mở lại (giá vừa đổi hoặc quay lại từ payOS).
- Mỗi tài khoản dùng một mã tối đa một lần. Lượt được giữ khi tạo đơn (khoá hàng mã trong giao dịch nên lượt cuối không bán hai lần) và tự trả lại khi đơn đóng vì chưa thanh toán. Mỗi tài khoản thử tối đa 20 lần trong 10 phút.
- Đơn còn 0đ mở gói ngay, không qua payOS, vẫn trừ một lượt và có kênh riêng "Mã giảm giá (0₫)" trong Đơn gói thiệp. Đơn còn lại dưới 2.000đ cũng được miễn phí, để không tạo link payOS với khoản quá nhỏ.
- Người mua thêm, đổi hoặc bỏ mã sau khi đã mở trang payOS: máy chủ hủy link cũ (payOS xác nhận chưa nhận tiền) rồi tạo đơn theo giá mới.
- Đơn gói thiệp hiện mã và số tiền giảm, tìm được theo mã; CSV có thêm hai cột cuối `voucher_code`, `voucher_discount_vnd`. Thống kê đợt sale không gộp phần giảm của mã.
- Cần migration `051_card_plan_vouchers` (bảng mã mới, ba cột mới trên `card_plan_orders`, không đổi dữ liệu cũ). Thứ tự: sao lưu, triển khai Railway, chạy migration, rồi Hostinger. Trước khi chạy migration, ô nhập mã tự ẩn và mua gói vẫn bình thường.

## Unreleased - Tài khoản quản trị chỉ xuất bản mẫu, không gửi thiệp và không mua gói (2026-12-18)

- Máy chủ từ chối (403) khi tài khoản quản trị gửi thiệp, gửi thiệp vào hộp thư ẩn danh hoặc tạo đơn Gói thiệp. Tài khoản người gửi không đổi.
- Admin dùng được mọi sticker, hiệu ứng và nhạc mà không thấy khoá, nhãn gói hay lời nhắc mua. Studio và danh sách thiệp của admin không còn dải sale và nút mua thêm lượt.
- "Dùng bộ này" ở Khám phá, cùng các link tạo thiệp có sẵn loại ở trang chủ, mở Studio mẫu cho admin. Mẫu mới dựng sẵn từ bộ đã chọn, tên kèm "(bản sao)"; bộ gốc giữ nguyên và chưa có mẫu nào được tạo cho tới khi bấm lưu hoặc Xuất bản mẫu.
- Bản nháp cá nhân cũ của admin vẫn mở và sửa được nhưng không có nút "Gửi thiệp" (cả trong Xem trước), thay bằng một dòng giải thích và link tới trang quản lý mẫu.
- Thiệp admin đã gửi trước đây không bị ảnh hưởng: người nhận vẫn mở được, admin vẫn xem hồi đáp, sửa nội dung, gia hạn và thu hồi.
- Thêm unit test và bài kiểm thử trình duyệt cho luồng admin; bài kiểm thử gửi thiệp chuyển sang tài khoản người gửi. Deploy Railway trước, rồi tới Hostinger.

## Unreleased - Hộp thoại mua gói gọn hơn, dải sale nổi bật (2026-12-18)

- Hộp thoại Gói thiệp mở ra thì focus vào tiêu đề. Trước đây Chrome focus vùng cuộn nội dung và vẽ viền tím quanh cả khung (hoặc focus nút "+"), nhìn như có thêm một lớp khung lồng bên trong.
- Bớt khung lồng nhau trong hộp thoại: "Thiệp của bạn đang dùng" thành một dòng nhãn kèm thẻ nhỏ; lời nhắc "Bạn đã có Gói thiệp ở thiệp khác" chỉ còn vạch màu bên trái; dải sale trong hộp thoại bỏ viền (cả chế độ tối).
- Thiết kế lại dải sale ở trang chủ, Khám phá, Studio và bản xem trước Admin: nền mận đậm với vệt sáng lướt qua (tắt khi người dùng chọn giảm chuyển động); bên trái là tem vàng "Giảm 53%"; ở giữa là tên đợt sale, câu giá "Gói thiệp chỉ 9.000 ₫" kèm giá gốc gạch và lợi ích của gói; bên phải là đồng hồ đếm ngược theo giây (ngày · giờ · phút · giây, theo giờ máy chủ, ẩn ô ngày khi còn dưới 1 ngày) và nút. Bỏ icon hộp quà, ngôi sao và đồng hồ; trình đọc màn hình đọc câu "Còn …" thay cho từng giây. Khung hẹp xếp thành hai hàng, vừa màn hình 320px. Mọi chữ đạt độ tương phản tối thiểu 4.5:1; chế độ tối dùng cùng bảng màu. Thêm khoá ngôn ngữ `home.sale.headline`, `home.sale.pitch`, `home.sale.off`, `home.sale.endsIn`, `home.sale.unit.*` (VI và EN).

## Unreleased - Sửa nút Thanh toán bị khoá khi quay lại từ payOS, link thanh toán 10 phút (2026-12-17)

- Sửa lỗi người mua bấm Quay lại từ trang payOS thì nút "Thanh toán" trong hộp thoại Gói thiệp bị khoá, bấm không có phản hồi. Trình duyệt (nhất là Safari trên điện thoại) khôi phục nguyên trang cũ từ bộ nhớ đệm, giữ cả trạng thái đang gửi đơn. Nay trang được khôi phục thì hộp thoại cũ đóng và mở lại hộp thoại mới với cùng số người nhận, giá mới và mã thao tác mới. Máy chủ trả lại link payOS của đơn còn hạn, hoặc đóng đơn quá hạn rồi tạo đơn mới. Tối 17/12 có người mua phải thử 3 lần trong gần một giờ mới thanh toán được.
- Link thanh toán payOS của mỗi đơn Gói thiệp có hiệu lực **10 phút** thay vì 5 phút, để người mua kịp mở ứng dụng ngân hàng và xác thực. Hộp thoại, trang chờ thanh toán và lượt dọn đơn quá hạn của máy chủ dùng chung hằng số `CARD_PLAN_PAYMENT_MINUTES`.
- Thêm unit test hộp thoại cho tình huống quay lại từ payOS. Deploy Railway trước (máy chủ dùng thời hạn mới khi tạo link và dọn đơn), rồi tới Hostinger.

## Unreleased - Giao diện ưu đãi và giám sát vận hành (2026-12-17)

- Cập nhật giao diện ưu đãi trên trang chủ và cách hiển thị bộ thiết kế trong trang Khám phá.
- Bổ sung cảnh báo khi lỗi HTTP 5xx hoặc lỗi MySQL vượt ngưỡng. Có thể cấu hình gửi thông báo tổng hợp qua webhook HTTPS.
- Backend có thể dùng chung hạn mức xác thực qua MySQL giữa các bản chạy. Sau khi triển khai migration `050_auth_rate_limits`, bật `AUTH_RATE_LIMIT_STORE=mysql` trên các bản chạy cần chia sẻ hạn mức.
- Tách các bảng công cụ Card Studio, luồng xem thiệp và mã dựng dùng chung. Thêm kiểm tra kiểu và định dạng cho các tệp đã chọn.

## Unreleased - CSP và HSTS cho trang Hostinger (2026-12-17)

- Hostinger gửi thêm header `Strict-Transport-Security: max-age=31536000`. Trình duyệt sẽ luôn mở momevia.io.vn bằng HTTPS trong 1 năm, chưa áp dụng cho tên miền con.
- Hostinger gửi `Content-Security-Policy-Report-Only` với cùng chính sách như máy chủ Node. Chính sách chỉ cho chạy script, style và font từ chính trang; không cho inline script, `eval` hay plugin; ảnh và video chỉ từ chính trang, `data:` và `blob:`; iframe chỉ Google Maps; trang không được nhúng vào trang khác. Ở chế độ này trình duyệt chưa chặn gì, chỉ báo cáo vi phạm.
- Thêm `POST /api/designs/csp-report` nhận báo cáo vi phạm và ghi một dòng log `csp-violation` trên Railway. Mã thiệp, id và chuỗi truy vấn được che; không lưu database. Giới hạn 20 báo cáo mỗi phút mỗi IP và 300 mỗi phút toàn máy chủ.
- Chính sách nằm ở một chỗ duy nhất là `src/shared/csp.mjs`. Máy chủ Node dùng trực tiếp; test bắt `.htaccess` phải khớp từng ký tự. Bỏ các nguồn ngoài không còn dùng (Google Fonts, gstatic, Wikimedia) và thêm `blob:` cho ảnh xem trước từ camera.
- Deploy Railway trước để có API nhận báo cáo, rồi tới Hostinger. Sau vài ngày không có vi phạm thì đổi sang `Content-Security-Policy` để chặn thật.

## Unreleased - Gỡ ảnh Envelope Studio cũ, đợt 4 (2026-12-17)

- Gỡ 65 file trong `web/assets/envelope-studio/original-seven` (khoảng 5 MB, gồm `manifest.json`) của Envelope Studio cũ đã gỡ. Code không còn nhắc tới các file này. Đã kiểm tra chỉ đọc trên production: không có thiệp đã gửi (`gifts`), bản nháp (`designs`, `design_versions`) hay mẫu Card Studio (`studio_catalog_items`, `studio_catalog_versions`) nào trỏ tới.
- Giữ 10 file Card Studio, ảnh mẫu và ảnh xem trước chia sẻ còn dùng, trong đó có 4 sticker tiệc sinh nhật mà mẫu Card Studio trên production đang dùng.

## Unreleased - Gỡ phần còn sót của kho mẫu cũ, đợt 2b (2026-12-17)

- Gỡ khoảng 760 dòng CSS của kho mẫu, bảng giá và nút Yêu thích cũ trong 17 file CSS đang dùng (`template-card`, `template-grid`, `mkt-gift-grid`, `catalog-grid`, `pricing-page`, `pricing-card`, `favorite-button`, `filter-tab`, `search-field`, `template-preview-dialog`…). Không còn phần tử nào mang các class này nên giao diện không đổi. Với selector `:is()` có cả class cũ lẫn class đang dùng, chỉ bỏ phần class cũ. Hai test giao diện từng khoá cứng CSS thẻ mẫu trang chủ nay kiểm tra token trên các phần đang dùng.
- Gỡ 8 khoá ngôn ngữ của tính năng Yêu thích mẫu đã gỡ ở cả `vi.json` và `en.json` (còn 4.878 khoá, hai file vẫn cùng thứ tự).
- Bỏ rule `.htaccess` cho iframe Envelope Studio cũ (`/assets/envelope-studio/index.html` không còn tồn tại). Mọi trang vẫn trả `X-Frame-Options: DENY` như trước.

## Unreleased - Ẩn Hộp thư hỗ trợ với Admin (2026-12-17)

- Admin xử lý yêu cầu hỗ trợ ở trang **Quản trị > Hỗ trợ**, nên menu tài khoản và menu di động của Admin không còn mục **Hộp thư hỗ trợ** của khách.
- Admin mở trực tiếp `/support` (ví dụ từ link trong email) sẽ được chuyển sang `/admin/support`. Khách chưa đăng nhập và người dùng thường vẫn dùng trang `/support` như cũ.

## Unreleased - Hẹn giờ gửi phản hồi hỗ trợ (2026-12-17)

- Trong trang Hỗ trợ của khu quản trị, admin đang xử lý một đơn có thể chọn ngày giờ gửi (giờ Việt Nam) và bấm **Hẹn gửi**. Có thể hẹn từ 1 phút tới 30 ngày sau. Mỗi đơn có tối đa một phản hồi đang chờ gửi.
- Trước giờ gửi, khách không thấy phản hồi trên web và chưa nhận email. Người hẹn có thể sửa nội dung, đổi giờ hoặc đổi cách gửi. Admin có quyền với đơn đều huỷ được. Đầu trang có danh sách các phản hồi đang hẹn và các phản hồi không gửi được.
- Máy chủ kiểm tra mỗi 30 giây và đăng các phản hồi đã tới giờ. Tin nhắn và trạng thái "đã gửi" được ghi trong cùng một giao dịch, nên mỗi phản hồi chỉ đăng một lần, kể cả khi máy chủ khởi động lại. Email gửi sau khi lưu, cùng quy tắc kênh gửi với trả lời ngay.
- Phản hồi không được gửi nếu tới giờ mà đơn đã đóng hoặc đã giao cho người khác, kênh email không còn dùng được, hoặc tài khoản admin hẹn gửi không còn hoạt động. Khi đó phản hồi hiện "Không gửi được" kèm lý do. Hẹn, sửa và huỷ được ghi vào Nhật ký quản trị. Lượt gửi được ghi vào lịch sử đơn với lý do "Đã hẹn".
- Cần migration `049_support_scheduled_replies` (thêm bảng mới, không đổi dữ liệu cũ). Thứ tự: triển khai Railway, chạy migration, rồi Hostinger. Trước khi chạy migration, phần hẹn giờ tự ẩn.

## Unreleased - Gỡ khoá ngôn ngữ không còn dùng, đợt 3 (2026-12-17)

- Gỡ 4.317 khoá ngôn ngữ không còn được gọi ở cả `vi.json` và `en.json` (còn 4.858 khoá, hai file vẫn cùng thứ tự). Nhóm lớn nhất là chữ của kho mẫu cũ (`templates.*`, `stories.*`, `signature.templates.*`), trình sửa Canvas/Fabric cũ (`editor.*`, `adminLibrary.*`), quà tương tác cũ (`gift.interactions`, `gift.builder`, `gift.legacy`, `drive`, `moments`), bảng giá, hoàn tiền và đơn mẫu cũ, cùng khối hành trình trang chủ.
- Phần từ điển tiếng Việt đóng gói trong JS giảm từ khoảng 763 KB xuống 419 KB (khi nén gzip: từ khoảng 155 KB xuống 91 KB), nên trang tải nhẹ hơn. File tiếng Anh tải riêng cũng nhỏ đi gần một nửa.
- Khoá được giữ nếu mã còn gọi nguyên văn, qua tiền tố ghép động (như `` `cardStudio.template.${id}.name` ``) hoặc qua tiền tố đứng riêng. Dữ liệu đã lưu không chứa tên khoá; nếu thiếu bản dịch tiếng Anh, giao diện tự dùng bản tiếng Việt.
- Không có migration, không đổi dữ liệu. Máy chủ cũng đọc file ngôn ngữ nên triển khai Railway trước, rồi Hostinger.

## Unreleased - Gỡ CSS và module không còn chạy, đợt 2a (2026-12-17)

- Gỡ 32 file CSS không còn selector nào khớp với giao diện (khoảng 185 KB). Gồm CSS của các kiểu quà cũ (vườn trà, thiệp pop-up, giấy xúc giác, phong bì giấy thật, hộp quà khối, đồ vật thủ công/tự nhiên/chiều sâu, thiệp 3D, video tại chỗ), trình sửa Canvas cũ (Fabric, thanh công cụ, khôi phục bản nháp, khám phá, cắt ảnh, âm thanh, nhạc theo dịp) và trang chủ cũ (hành trình, hành trình người gửi, bản mobile cũ). Bundle CSS nhỏ đi tương ứng.
- Gỡ module hành trình trang chủ (`journey.js`). Module này vẫn được nạp nhưng không chạy vì khối hành trình đã bỏ khỏi trang chủ. Gỡ view quản trị cũ (`pages/admin.js`, `ui/role-workspace.js`) cùng hành động nhận/xử lý yêu cầu hỗ trợ chỉ view đó dùng. Trang Hỗ trợ trong khu quản trị dùng luồng riêng, không đổi.
- Gỡ bốn file chuyển tiếp `web/js/api.js`, `icons.js`, `legal.js`, `qr.js`. Không module nào còn import các file này.
- Khoá ngôn ngữ của các phần đã gỡ còn giữ, sẽ dọn ở đợt sau. Không có migration, không đổi dữ liệu. Triển khai Hostinger là đủ; file cũ còn trong `public_html` không ảnh hưởng vì trang không còn tải.

## Unreleased - Ảnh chia sẻ, hình giấy và đồng bộ thiệp (2026-12-16)

- Ảnh đại diện khi chia sẻ liên kết thiệp dùng thiết kế phong thư đã gửi, gồm màu nền và các chi tiết trang trí được hỗ trợ.
- Trong Card Studio, người gửi có thể chọn hình dáng, kích thước và mép giấy xé, đặt hiệu ứng chuyển trang và thêm tờ giấy rời vào phong thư.
- Khi cùng một tài khoản mở bản nháp trên hai thiết bị, thay đổi đã lưu tự cập nhật ở cả hai. Hệ thống tự gộp các phần sửa độc lập và hỏi người gửi chọn nội dung nếu hai thiết bị sửa trùng một phần.
- Triển khai máy chủ và giao diện cùng phiên bản. Không cần migration.

## Unreleased - Gỡ code kho mẫu cũ không còn chạy, đợt 1 (2026-12-16)

- Máy chủ bỏ hàm tạo quà từ mẫu cũ trong dịch vụ quà (không còn route nào gọi, nếu gọi cũng luôn trả 410) cùng bộ giới hạn tốc độ và lớp "kho mẫu đã ngừng" đi kèm. Báo cáo nội dung chỉ còn nhận loại `gift`; giao diện từ lâu chỉ gửi báo cáo thiệp. Yêu cầu hỗ trợ cũ đã lưu không đổi.
- Gỡ CSS của kho mẫu, trang chi tiết mẫu, bảng giá, trang kết quả thanh toán mẫu, kệ mẫu theo mùa và hiệu ứng dựng trang chủ cũ (9 file). Bundle production không còn dùng các class này. Ba quy tắc còn dùng (khung khôi phục mật khẩu, khối chia sẻ, bộ lọc hộp thư) được chuyển sang `auth-pages.css` và `gift.css`, giữ nguyên thứ tự ưu tiên.
- Gỡ module trang chủ không còn được nạp (`home-construction`, `letter-demo`, `template-price`), fixture mẫu cũ, hai kịch bản kiểm thử tạo thiết kế từ mẫu và ba script dọn dữ liệu một lần đã chạy xong trên production (tháng 12/2026).
- Không cần migration, không đổi dữ liệu. Triển khai: deploy Railway, sau đó Hostinger.

## Unreleased - Thông tin liên hệ và thiết lập email hỗ trợ (2026-12-16)

- Người gửi có thể để lại số điện thoại và kiểm tra lại cùng địa chỉ email trước khi tạo đơn. Admin có thể bấm gọi hoặc mở ứng dụng email trong chi tiết yêu cầu.
- Tạm tắt thư xác nhận tự động cho đơn mới. Tại **Quản trị → Hỗ trợ → Thiết lập email hỗ trợ**, Admin có thể bật lại khi đã cấu hình dịch vụ gửi thư. Không gửi bù thư cho các đơn trước đó. OTP tra cứu và email tài khoản giữ nguyên.
- Cập nhật MySQL đến `048_support_phone_settings` trước khi phát hành giao diện. Xem [hướng dẫn vận hành](docs/ADMIN_WORKSPACE.md#hộp-thư-hỗ-trợ).

## Unreleased - Gỡ bộ lọc bản nháp Creator cũ (2026-12-16)

- Máy chủ bỏ các chỗ lọc bản nháp "mẫu Creator" (`provenance.purpose = 'creator'`) ở danh sách và thùng rác bản nháp, kiểm tra trước khi gửi, tải video, thống kê tài nguyên Studio và thống kê hành trình. Production đã kiểm tra không còn bản nháp nào loại này (0 dòng), API cũng không tạo được từ khi gỡ Creator.
- Chế độ xem bản nháp bỏ trường `purpose`. Giữ nguyên phần tương thích: link `/creator` chuyển về Khám phá, API báo 410 khi client cũ gửi `purpose`, nhật ký quản trị vẫn đọc role `creator` cũ.
- Không cần migration. Triển khai: deploy Railway.

## Unreleased - Chi tiết thiệp mời và bộ đếm ngược (2026-12-16)

- Trong chế độ tối, thanh định dạng chữ hiển thị rõ hơn các nút, ô nhập, lựa chọn màu và phông chữ.
- Thiệp mời lưu được bảng màu trang chi tiết, kiểu chữ từng phần và liên kết với phong cách thiệp chính. Bộ đếm ngược lưu thời điểm kèm múi giờ.
- Người nhận xem được bộ đếm ngược trong phong thư, lịch, lịch trình và album theo màu giấy đã chọn. Trắc nghiệm hiển thị phản hồi theo đáp án.
- Trong Card Studio, người gửi có thể chỉnh từng phần của trang chi tiết, đổi phông chữ, thêm vật phẩm đếm ngược và xem trước thay đổi.

## Unreleased - Gỡ khung thanh toán luôn bằng 0 ở trang hành trình (2026-12-16)

- Trang quản trị **Lượt truy cập và hành trình thiệp** bỏ khung "Đơn thanh toán đã xác minh" (Giao dịch thật / thử nghiệm). Khung này đếm sự kiện của luồng mua mẫu cũ đã gỡ ngày 12/12 nên luôn hiện 0; số đơn Gói thiệp đã thanh toán xem ở trang Đơn Gói thiệp.
- Máy chủ thống kê không còn nhận loại sự kiện `paid_sandbox`/`paid_production` và báo cáo bỏ trường `verifiedSettlements`. Không cần migration; dòng sự kiện cũ (nếu có) giữ nguyên trong database.
- Triển khai: deploy Railway rồi đưa giao diện lên Hostinger.

## Unreleased - Hộp thư hỗ trợ và phản hồi qua email (2026-12-16)

- Hỗ trợ Gmail SMTP cho thư tiếp nhận, phản hồi, OTP khách, xác minh tài khoản và đặt lại mật khẩu. Dùng `npm run mail:setup` để cấu hình trên máy và `npm run mail:check` để kiểm tra đăng nhập mà không gửi thư. Kênh nào đã có dịch vụ HTTPS riêng vẫn ưu tiên dịch vụ đó.
- Biểu mẫu hỏi lại địa chỉ trước khi tạo đơn. Chọn sửa sẽ giữ nội dung và ảnh. Khi chưa bật gửi thư, người gửi có thể chủ động lưu đơn không gửi email. Với địa chỉ khác tài khoản, chỉ gửi thư xác nhận và thông báo chung sau khi người dùng đồng ý. Migration `047_support_contact_confirmation` lưu lựa chọn này. Hỗ trợ kết nối trực tiếp Resend.
- Khi lưu thành công đơn mới, Momevia gửi email xác nhận gồm mã đơn, giờ tiếp nhận tại Việt Nam, trạng thái và đường dẫn theo dõi. Khách vẫn tạo đơn không cần OTP. Nếu dịch vụ thư gặp lỗi, đơn đã lưu vẫn có hiệu lực.
- Tại `/support`, chủ tài khoản xem và nhắn tiếp trên đơn đã tạo. Khách dùng mã yêu cầu, địa chỉ liên hệ và mã xác minh một lần. Đơn đã đóng chỉ cho phép đọc.
- Tại `/admin/support`, người nhận xử lý có thể trả lời riêng với ghi chú nội bộ. Email mặc định chỉ thông báo. Nội dung chỉ gửi khi Admin chọn rõ và email đơn hỗ trợ thông thường khớp với địa chỉ tài khoản đã xác minh.
- Khách gửi yêu cầu ngay, chỉ xác minh khi tra cứu lại. Biểu mẫu tự điền email đã xác minh và cho phép đính kèm ảnh, bổ sung mã đơn hàng hoặc đường dẫn thiệp tùy chủ đề.
- Chạy migration `045_support_messages` và `046_support_context`, cấu hình kênh gửi thư và cập nhật backend, giao diện theo [hướng dẫn vận hành](docs/ADMIN_WORKSPACE.md#hộp-thư-hỗ-trợ). Không tự gửi email cho đơn cũ.

## Unreleased - Sửa ảnh chia sẻ thiệp lệch trên iPhone (2026-12-15)

- **Ảnh/video chia sẻ thiệp trên iPhone (Safari)** không còn bị phong thư nhỏ một nửa và lệch sang trái: các lớp phong thư và thiệp được phóng to bằng CSS bên trong ảnh SVG, thay vì `viewBox` mà Safari bỏ qua.
- Ảnh trong khung của thiệp (ví dụ ảnh dã ngoại trong khung vòm) hiện đủ trong ảnh chia sẻ và ảnh bìa tải về trên Safari: ảnh được giải mã đồng bộ trước khi chụp.
- Triển khai: chỉ cần đưa giao diện lên Hostinger.

## Unreleased - Đơn Gói thiệp hết hạn sau 5 phút (2026-12-15)

- Link thanh toán payOS của mỗi đơn Gói thiệp chỉ có hiệu lực **5 phút**. Hộp thoại mua gói ghi rõ thời hạn, trang chờ thanh toán hiện giờ hết hạn.
- Quá 5 phút mà chưa trả, máy chủ tự hỏi payOS (mỗi phút một lượt), hủy link còn mở và chuyển đơn sang **Đã đóng đơn chưa thanh toán**, nên danh sách "Chờ thanh toán" không còn đơn treo. Đơn chỉ bị đóng khi payOS xác nhận chưa nhận đồng nào; nếu tiền đã về mà lỡ webhook thì đơn được mở gói như bình thường. Nhật ký đối soát ghi nguồn "Hệ thống tự kiểm tra".
- Lượt dọn đơn chạy nền không tạm dừng bán gói khi payOS chậm nhất thời; lượt sau sẽ hỏi lại.
- Triển khai: **cần deploy Railway** rồi chạy migration `044_card_plan_system_inquiry` (trước khi chạy migration, máy chủ chưa tự dọn đơn); sau đó đưa giao diện lên Hostinger.

> **Đã phát hành đến ngày 15/12/2026** · Nhánh `main`, commit `fde6ece9`. Ngày trong từng mục là ngày ghi nhận thay đổi. Các ghi chú về kiểm thử và triển khai phản ánh trạng thái tại thời điểm đó.

## Chưa phát hành · Chia sẻ Story và độ tương phản (15/12/2026)

- Người gửi có thể đăng nhanh Story 9:16 với mã QR của link thường. Nếu trình duyệt không hỗ trợ chia sẻ tệp, người gửi có thể tải ảnh hoặc video để đăng. Sửa lỗi lệch lớp khi xuất ảnh thiệp trên WebKit.
- Làm rõ nhãn hỗ trợ, viền nhập liệu, điều kiện mật khẩu, trạng thái trống trong Studio, thời gian phiên đăng nhập và liên kết chân trang.
- Đồng bộ màu thanh trình duyệt, dấu trang đang mở và các trạng thái thu phí, giá, lưu cài đặt, số liệu biểu đồ trong quản trị. Giữ nguyên màu thiết kế thiệp. Không cần chuyển đổi dữ liệu.

## Chưa phát hành · Flash Sale Gói thiệp (15/12/2026)

- Trang chủ, Khám phá, Studio và hộp mua cập nhật khi sale bắt đầu hoặc kết thúc. Ưu đãi mua thêm ghi đúng mức giảm và số người. Hiệu ứng nền cùng tên với hiệu ứng mở trả phí không còn gắn nhãn Gói.
- Admin có thể tìm Flash Sale, chọn nhanh thời lượng, nhập phần trăm, xem trước banner và nhận cảnh báo lịch trùng. Khi bật thống kê hành trình, mỗi đợt có số phiên thấy, nhấn và mở báo giá.

## Chưa phát hành · Trải nghiệm tạo và nhận thiệp (15/12/2026)

- Hộp thư nhận chỉ gắn với tài khoản và bản nháp tạo từ đúng link. Bỏ dở để tạo thiệp mới sẽ không chọn sẵn hộp thư cũ.
- Studio có hướng dẫn thao tác từ bảng Phong thư và kiểm tra ảnh che chữ trên mặt thiệp theo danh sách tên. Khi kết nối gián đoạn, có thể thử tải ảnh hoặc xuất bản lại với cùng mã yêu cầu.
- Chừa khoảng trống phía trên thiệp ở màn hình hẹp để nút quay lại không che dòng đầu.

- Sau khi đăng nhập hoặc đăng ký từ link hộp thư, người gửi quay lại đúng hộp thư. Trang kết quả phân biệt đã giao, chưa giao và chưa xác nhận được việc giao.
- Studio tìm chỗ trống cho ảnh mới. Người gửi theo danh sách có thể xem thử từng tên trên mặt thiệp, kiểm tra cảnh báo ảnh che chữ và lưu Excel ngay khi xuất bản.
- Thu gọn bộ lọc dịp và phong cách trên điện thoại. Hiện địa chỉ dưới bản đồ, nhãn lựa chọn tham dự và phân biệt phản hồi đã gửi với lựa chọn đang sửa. Dịch tên trường khi so sánh bản nháp và lời nhắc nhập liệu.

## Released - Hộp thư ẩn danh, nhắc gói đã mua và bảng Vẽ mới (2026-12-14 → 2026-12-15)

- **Hộp thư thiệp ẩn danh**: mỗi người tạo một hộp thư có link riêng (trang `/to/…`); bạn bè đã đăng nhập gửi thiệp mở bằng link thường vào, có thể giấu tên. Chủ hộp thư xem thiệp trong Studio, đánh dấu đã đọc, ẩn thiệp, chặn người gửi hoặc tạm đóng hộp thư. Cần migration `043_card_inboxes` (đã chạy trên production 15/12).
- **Hộp thoại mua Gói thiệp** nhắc các thiệp khác đã trả gói nhưng chưa gửi lần nào (tối đa 3 thiệp, kèm số người nhận còn lại và link mở trong thẻ mới), vì gói tính theo từng thiệp. Đầu hộp thoại dùng logo Momevia thay cho icon vương miện.
- **Bảng Vẽ trong Studio** chia ba nhóm có tiêu đề (Dụng cụ, Màu nét vẽ, Độ dày và độ đậm), thêm ô nét mẫu xem trước theo dụng cụ, màu, độ dày, độ đậm và nút **Đặt lại độ dày và độ đậm**. Trên máy tính, độ dày và độ đậm mở sẵn. Nhãn "Thiệp chính" ở thanh biểu tượng nằm một dòng.
- **Người nhận chia sẻ thiệp lên story** Facebook, Instagram, Zalo. Trang "Món quà đã sẵn sàng" và hộp chia sẻ dùng màu sáng/tối giống các trang khác.
- Công cụ vẽ chính xác hơn trên điện thoại và máy tính, có thanh công cụ vẽ riêng trên điện thoại. Xem trước story chỉnh được và khôi phục được khi lỗi.
- Khi phóng to giấy vẽ, dùng hai ngón hoặc giữ Ctrl và kéo để di chuyển. Gôm có hai chế độ xóa từng phần và xóa cả nét. Studio đo lại khung vẽ sau khi bố cục ổn định.
- Trước khi gửi thiệp mời, Studio nhắc nếu ngày giờ hoặc địa điểm đã nhập có thể chưa hiện trên thiệp. Người gửi có thể quay lại **Chi tiết** để bổ sung trang hoặc tiếp tục gửi.
- Người nhận thấy ai có thể đọc lời đáp của mình và có thể bấm **Xem thêm lời đáp**.
- Gửi cho danh sách người nhận: cải thiện giao thiệp, tìm kiếm và xuất danh sách kết quả.
- Bảng kết quả phân biệt khách trùng tên hiển thị và lọc theo xác nhận tham dự. Khi xuất Excel, lời đáp được thêm sau các cột gốc của danh sách.
- Ảnh quà tặng bị hỏng báo lỗi riêng, không còn báo nhầm là ảnh quá dung lượng. Thay đổi ở máy chủ: **cần deploy Railway** trước khi đưa giao diện lên Hostinger.
- Dọn dẹp: gỡ nút nổi "Tạo thiệp ngay" (floating CTA, đã ngừng dùng từ 04/12), hai bản HTML tham khảo cũ trong `reference/` (giữ bản V28) và chỉ số mẫu Creator trong công cụ đo beta.

## Released - Chia sẻ mạng xã hội, soạn thiệp trước khi đăng nhập (2026-12-13)

- Tạo ảnh, video và nội dung để chia sẻ thiệp lên mạng xã hội.
- Khách soạn thiệp được trước khi đăng nhập; đăng nhập xong, bản nháp chuyển vào tài khoản.
- Đăng nhập Google/Zalo lần đầu chỉ cần xác nhận chính sách, không phải chọn lại tài khoản. Phiên đăng nhập gia hạn theo thao tác trên từng trình duyệt.
- Trang Khám phá lọc theo nhiều tiêu chí và hiện các thiệp đang chỉnh sửa.
- Studio: thêm họa tiết da, viền in và tùy chỉnh độ đậm; cải tiến hiệu ứng mở thiệp và hạt nền. Chất liệu và Texture chọn bằng menu thả xuống có mẫu giấy; nhãn Gói mang logo Momevia.
- Trình soạn chờ lưu xong khi rời trang, khôi phục bản nháp và xử lý xung đột khi mở cùng thiệp ở nhiều tab.
- Kiểm tra quyền sở hữu bản nháp khi lưu. Tách hạn mức đăng ký của kiểm thử trình duyệt và kiểm thử HTTP để hai nhóm không ảnh hưởng nhau.
- Ghi nhận lượt tạo thiệp (số "Người làm thiệp" ở trang tổng quan Admin, cần migration 041) và gửi lại sự kiện bị gián đoạn. API báo đúng thời gian chờ khi vượt giới hạn.
- Giao diện đăng nhập, thanh điều hướng và chế độ sáng/tối đồng bộ với nhau.
- Bản build không còn sinh tệp JS rỗng gây lỗi 404 trên Hostinger.

## Released - Sale Gói thiệp, Vẽ tay và dọn chợ mẫu cũ (2026-12-11 → 2026-12-12)

- **Sale Gói thiệp theo lịch**: Admin đặt đợt giảm giá có ngày bắt đầu và kết thúc; hộp thoại mua gói hiện mức giảm và số ngày còn lại. Trang Admin có thống kê gói và hộp xác nhận khi lưu cấu hình.
- Studio thêm mục **Vẽ** (bút mực, bút chì, cọ vẽ, dạ quang, gôm) và duyệt sticker theo nhóm dễ hơn.
- Gỡ phần máy chủ mua mẫu cũ (đơn mẫu, quyền mẫu, biên nhận, hoàn tiền, đối soát, MoMo). Webhook payOS tách riêng cho Gói thiệp, giữ nguyên URL đã đăng ký. Gỡ trang Admin "Đơn hàng lịch sử" và "Giám sát thanh toán".
- Migration `042_drop_legacy_marketplace` xoá 22 bảng của chợ mẫu cũ (đã chạy trên production 12/12, có bản sao lưu trước khi xoá).
- Gỡ ảnh event-cards, biến thể bìa/thu nhỏ và mẫu CSV không còn dùng.

## Released - Ảnh mẫu, khung ảnh kéo thả và chia sẻ link (2026-12-08 → 2026-12-10)

- Mẫu thiệp có ảnh mặc định; thêm các thiệp khởi đầu sửa được. Trang Khám phá có ảnh xem trước bộ thiết kế và bộ lọc gọn hơn.
- Link thiệp hiện ảnh xem trước khi dán vào mạng xã hội hoặc tin nhắn. Quyền của link chia sẻ được đơn giản hoá.
- **Khung ảnh**: kéo thả ảnh từ máy vào khung, nhấp đúp để chọn ảnh, Backspace gỡ ảnh trước rồi mới xoá khung. Khung trống hiện cảnh trời mây; Kiểu khung chọn bằng menu có hình minh hoạ.
- **Vật phẩm**: gộp Thứ tự vào Đang kèm (bấm tên để sửa, kéo thả hoặc phím mũi tên để đổi lớp). Gỡ Hình phong thư và Cách mở thiệp cũ. Nhạc có sẵn, Hiệu ứng mở thiệp, Hiệu ứng nền và Họa tiết chọn bằng menu thả xuống.
- Bỏ chọn phần tử thì bảng bên trái trở về đúng mục và vị trí cuộn trước đó.
- Thiệp mời: cải tiến phần xác nhận tham dự (RSVP). Mở thiệp nhanh hơn qua relay; sửa cổng nhập tên và chuyển người nhận trên thiệp gửi cho nhiều người.
- Khi đổi tên người nhận, xóa liên kết cũ trước khi mở thiệp mới. Khôi phục lựa chọn tự nhập tên và hỗ trợ cổng HTTPS mặc định của relay.
- Giữ bảng công cụ đang mở khi chuyển trang trong Studio. Con dấu hiện lại khi đóng phong thư.
- Header chỉ hiện nút Đăng nhập khi chưa đăng nhập; dưới 1000px nút Đăng nhập dạng viên thuốc đặt trước nút menu.
- Trình duyệt cũ: bù `AbortSignal.any/timeout`. Đăng nhập Google/Zalo lỗi thì về trang đăng nhập kèm lý do. Tự tải lại trang một lần khi không tải được tệp JS.
- Trang chủ trên điện thoại và máy tính bảng xếp thẻ mẫu ngang hai bên tên dịp như trên máy tính.

## Released - Mẫu Giáng sinh trên trang chủ (2026-12-08)

- Người tạo thiệp có thể thêm hoặc thay ảnh trên thiệp của mình mà không cần quyền quản lý thư viện. Khi dùng bàn phím, nhấn mũi tên xuống để chuyển đến liên kết theo dịp.
- Dùng mẫu **Giáng sinh cổ điển** cho phong thư tương tác và nút **Dùng bộ này** trong bộ sưu tập tháng 12.
- Tăng kích thước cây thông nơ đỏ từ thư viện sticker, đặt cây cạnh thiệp và hạ thiệp, đĩa nhạc cùng ảnh khi mở phong thư Giáng sinh cổ điển.

## Released - Gói thiệp và chỉnh sửa thiệp đã xuất bản (2026-12-07)

- Người gửi quản lý đơn Gói thiệp và chỉnh sửa thiệp đã xuất bản trong Không gian Studio. Cập nhật hướng dẫn mua gói và quản lý thiệp.
- Bổ sung thao tác quản lý đơn, tạm dừng mua gói, giới hạn ngân sách payOS và đóng đơn chưa thanh toán. Các migration `033`–`038` lưu yêu cầu mua gói, thao tác xử lý và thiết lập chỉnh sửa thiệp.

## Released - Chính sách Momevia (2026-12-07)

- Rút gọn bốn trang chính sách tiếng Việt và tiếng Anh, thu gọn điều hướng trên điện thoại và hiển thị trạng thái thanh toán Gói thiệp theo cấu hình hiện hành.
- Thêm chủ đề hỗ trợ về dữ liệu, bản quyền và thanh toán. Yêu cầu dữ liệu vào hàng đợi quyền riêng tư.
- Cập nhật bản dự thảo đăng ký lên `2026-12-07.1` và lưu bản trước để đối chiếu xác nhận đã ghi nhận. Cập nhật máy chủ và giao diện đồng bộ.

## Released - Kiểm thử CI của Không gian Studio (2026-12-07)

- Cập nhật dữ liệu kiểm thử Playwright cho đơn gói thiệp, kiểm tra hộp thoại biên nhận và nút gia hạn trong cảnh báo thiệp sắp hết hạn.

## Released - Gửi thiệp theo danh sách người nhận (2026-12-06)

- Nhập danh sách từ tệp hoặc gõ thêm tên trực tiếp. Khi nhập thêm, Studio giữ các dòng đã có và đánh dấu những tên trùng để người gửi sửa.
- Với liên kết chung, khách chọn tên và nhập mật khẩu nếu có. Hệ thống phân biệt tên khác dấu và yêu cầu xác định lại khi tên không dấu khớp với nhiều người.
- Thiệp mời gửi riêng có thể mở ngay và hỏi tên khi khách phản hồi hoặc xác nhận tham dự.

## Released - Khám phá theo mùa và thư viện mẫu (2026-12-06)

- Điều chỉnh bộ chọn dịp trên điện thoại, bổ sung mẫu thiệp, sticker và hiệu ứng. Thống nhất cách hiển thị các trường nhập liệu.
- Bổ sung kiểm thử xem trước theo người nhận, chọn khung máy ảnh, chú thích ảnh và quản lý tài nguyên trong Admin.

## Released - Không gian quản trị và danh mục Card Studio (2026-12-05)

- Admin quản lý tài khoản, quyền, phiên đăng nhập, yêu cầu hỗ trợ và báo cáo liên kết thiệp. Các thao tác quản trị có nhật ký để tra cứu.
- Cho phép tạo mẫu, tải tài nguyên lên thư viện, chọn nội dung nổi bật, sửa giá nháp ngay tại từng dòng và đặt giá theo chủ đề. Các migration tương ứng trên main là `025`–`030`.
- Trên điện thoại, các hàng sticker trong bảng Vật phẩm có đủ chỗ để hiển thị và cuộn chọn.

## Released - Tương tác phong thư và bảng Vật phẩm (2026-12-04)

- Giữ danh sách lớp mở khi chỉnh bằng bàn phím. Kiểm tra thứ tự hiển thị khi phong thư có cả sticker và vật trang trí.
- Trong Studio, bấm phong thư để mở và xem từng vật phẩm. Ở nhóm Vật phẩm, bấm một món trên canvas để chỉnh món đó.
- Mỗi vật phẩm có thanh Góc xoay riêng. Khi hạ vật phẩm, mặt túi che phần đã lọt vào trong. Giới hạn kéo bám theo đường miệng túi ở vị trí hiện tại và chừa phần nhô ra để cầm lại. Khi triển khai, cập nhật cả giao diện và máy chủ để lưu được tọa độ và góc xoay.
- Sau khi chọn hoặc kéo thả, vật phẩm tiếp tục nhận phím mũi tên. Giữ Shift để di chuyển bước lớn, nhấn Delete để gỡ và Ctrl/Cmd+Z để hoàn tác. Chọn lớp trên thiệp chính cũng đưa focus về canvas để dùng phím tắt.
- Các bảng chỉnh sửa dùng chung bộ chọn mục có nhãn đầy đủ trên máy tính và danh sách chọn trên điện thoại. Sticker kèm theo có thư viện hình theo chủ đề như sticker dán trên thiệp và phong thư.

## Released - Quà ngẫu nhiên và hiệu ứng hoa trong Card Studio (2026-12-03)

- Thêm **Random Gift** vào thiệp, nhập tên và ảnh từng món rồi chọn vòng quay có kim, dải quà chạy ngang hoặc ảnh đổi nhanh. Các lượt có cùng tên và ảnh được cộng dồn.
- Thêm hiệu ứng hoa xoắn và hoa bung tỏa.

## Released - Hiệu ứng mở phong thư (2026-12-03)

- Thiệp và vật phẩm đi lên từ sau miệng phong thư rồi xòe về vị trí người gửi đã sắp trong Studio.

## Released - Thiệp mời theo hành trình (đợt 2): nhạc đĩa than, chương câu chuyện, bộ thiệp cưới (2026-12-03)

- Khối **Bài hát của chúng mình**: chọn bài có sẵn hoặc tải tệp âm thanh, thêm lời đề tặng. Khách thấy đĩa than quay khi phát, có nút **Phát nhạc/Tạm dừng** và **Tắt tiếng**; nhạc tiếp tục khi chuyển giữa các trang con và dừng khi rời thiệp.
- Bố cục mục lục: huy hiệu cạnh khung đầu tiên là **đĩa than** dẫn tới trang **Nhạc** (quay theo nhạc). Studio có thêm bước **Nhạc** trên thanh các bước.
- **Câu chuyện nhiều chương**: mỗi khối câu chuyện là một chương có nhãn "Chương 01, 02…", ảnh minh hoạ và lựa chọn **Nền chương** (giấy ngà hoặc nền đậm màu con dấu).
- Bộ thiết kế mới **Ivory Romance** (thiệp cưới ngà và đỏ rượu, hoa dâm bụt, thiên nga, dấu sáp hoa) với bố cục nội dung gợi ý: lời mời, gia đình hai bên, thông tin, lịch trình, lịch ngày vui, địa điểm, bản đồ, nhạc, hai chương câu chuyện, xác nhận tham dự và lời cảm ơn.
- Thêm dịp **Đám cưới** vào bộ lọc Khám phá và menu "Thiệp theo dịp".
- Sửa: khối câu chuyện/video mới thêm có trường tệp rỗng (`""`) thay vì `null` khiến bản nháp không lưu được.
- Mô hình dữ liệu dùng chung thay đổi (khối `music`, trường `tone`, bộ mẫu `ivory-romance`): **cần deploy Railway** trước khi đưa giao diện lên Hostinger.

## Released - Thiệp mời theo hành trình: bìa, mục lục và trang con (đợt 1) (2026-12-03)

- Studio của thiệp mời có thanh các bước theo đúng thứ tự khách xem: **Bìa → Phong thư → Thiệp → Mục lục → Thông tin · Câu chuyện · Phản hồi** (hoặc **Nội dung** khi chọn cuộn dọc). Chọn bước nào thì canvas hiện đúng màn hình đó và bảng bên trái hiện ô soạn của bước đó; bấm khung trên canvas cũng chuyển bước.
- **Bìa**: dòng mở đầu, tiêu đề, dòng ngày phía trên phong thư đang đóng và nút **Mở phong thư**. Để trống thì dùng tên và ngày của sự kiện.
- Người gửi chọn **cách trình bày sau khi mở thư**: *Mục lục + trang con* (khung trang trí nối chuỗi ngọc, mỗi khung mở một trang có nút quay lại) hoặc *Cuộn dọc*. Thiệp mời mới mặc định dùng mục lục; thiệp đã có giữ cuộn dọc. Tiêu đề và dòng gợi ý trên từng khung soạn được.
- Khối mới: **Gia đình hai bên** (nhà trai/nhà gái, nơi ở, lời báo tin, tên hai người, chữ lồng) và **Lịch ngày vui** (lịch tháng, ngày sự kiện đánh dấu hình tim, thêm vào Google Calendar hoặc tải .ics). Lịch ngày vui có sẵn trong thiệp mời mới.
- **Lời ký tên cuối thiệp** (ví dụ "Thương mến, Daisy & Ben") hiện cuối mục lục hoặc cuối vùng cuộn.
- Mô hình dữ liệu dùng chung thay đổi (`details.layout`, `details.cover`, `details.sections`, `details.signature`, khối `family` và `calendar`): **cần deploy Railway** trước khi đưa giao diện lên Hostinger.

## Released - Băng chuyền xoay vòng và một popup tạo thiệp chung (2026-12-03)

- Băng chuyền trang chủ xoay vòng liên tục: bộ vừa trượt khỏi khung nối vào cuối hàng, không tua ngược về đầu. Bỏ nút tạm dừng; nút ‹ › nằm ở hai đầu hàng (mép thiệp đầu và thiệp cuối). Có thể vuốt ngang trên điện thoại hoặc dùng phím mũi tên khi băng chuyền đang được chọn. Băng chuyền vẫn dừng tự trượt khi rê chuột hoặc đang thao tác bên trong.
- Mọi nút tạo thiệp (Tạo thiệp của bạn, nút tạo thiệp sau demo, Tạo thiệp ngay, Tạo thiết kế mới, Dùng bộ này) mở cùng một popup **Bạn muốn trao gửi điều gì?**. Popup dùng nền giấy theo mùa, tem thư, thẻ Lời chúc tông hồng và Thiệp mời tông xanh, không hiện ảnh mẫu. Hộp chọn loại có ảnh xem trước ở trang chủ đã bỏ.

## Released - Băng chuyền mẫu ở trang chủ, phân trang Khám phá (2026-12-03)

- Trang chủ hiển thị tối đa 10 bộ thiết kế trên một hàng, tự trượt từ phải sang trái mỗi 4 giây; nút ‹ › để xem lại, nút tạm dừng/tiếp tục. Băng chuyền dừng khi rê chuột, khi đang thao tác bên trong, khi tab bị ẩn hoặc khi người dùng bật giảm chuyển động.
- Trang Khám phá hiển thị 3 mẫu mỗi hàng (2 trên máy tính bảng, 1 trên điện thoại), tối đa 9 mẫu mỗi trang, có thanh phân trang (Trước/Tiếp và số trang). Trang hiện tại ghi vào URL (`?page=`); đổi bộ lọc thì quay về trang 1. Thanh phân trang chỉ hiện khi có hơn 9 mẫu.

## Released - Khám phá mẫu không lọc theo loại thiệp (2026-12-03)

- Bỏ nhóm lọc "Loại thiệp" (Thiệp chúc / Thiệp mời) ở trang Khám phá và hai mục tương ứng trong menu "Khám phá mẫu": loại thiệp được chọn khi tạo thiết kế, bộ nào cũng dùng được cho cả hai. Liên kết cũ `?type=` được bỏ qua.
- Menu "Khám phá mẫu" gồm Tất cả, Thiệp theo dịp (Sinh nhật, Tốt nghiệp, Gặp gỡ, Giáng sinh) và Theo phong cách (Vintage, Y2K). Giáng sinh chuyển sang nhóm Dịp tặng.
- Thẻ bộ thiết kế hiện dịp/phong cách của bộ (ví dụ "Vintage · Gặp gỡ") thay cho nhãn loại thiệp.

## Released - Popup tạo thiệp, thanh biểu tượng Studio và giới hạn kéo vật phẩm (2026-12-03)

- "Tạo thiệp ngay", "Tạo thiết kế mới" và "Dùng bộ này" mở popup **Bạn muốn trao gửi điều gì?** (Thiệp mời / Lời chúc) thay vì chuyển trang. Từ "Dùng bộ này", popup ghi tên bộ đã chọn; chọn xong vào thẳng Studio với đúng loại và bộ. Trang chọn loại vẫn dùng khi mở trực tiếp `/design/new`.
- Mẫu xem trước trong hộp chọn ở trang chủ gắn sẵn loại thiệp (`&type=`).
- Studio dùng thanh biểu tượng kèm bảng theo ngữ cảnh: mặc định icon + nhãn ngắn, mục đang chọn có nền và vạch màu; nút **Mở rộng/Thu gọn** ở cuối thanh chuyển sang icon + tên một hàng và được trình duyệt ghi nhớ.
- Nút **Gửi thiệp** thấp hơn trên máy tính (38px); điện thoại giữ vùng chạm 44px.
- Kéo thiệp chính hoặc vật phẩm (chuột và phím mũi tên) không còn tràn khỏi phong thư: giữ trong mép trái/phải và đáy phong thư, không vượt khỏi khung hiển thị.

## Released - Xem mẫu khi chọn loại thiệp (2026-12-03)

- Hộp thoại tạo thiệp trên trang chủ hiển thị mẫu cho từng loại cùng lựa chọn bắt đầu từ trang trống.

## Released - Thu gọn bộ lọc chủ đề sticker (2026-12-03)

- Trong thư viện sticker của thiệp và phong thư, các chủ đề nằm trong một danh sách thả xuống để hàng sticker đầu tiên hiển thị ngay dưới bộ lọc.

## Released - 60 họ phông chữ tiếng Việt trong Card Studio (2026-12-03)

- Bảng Font chữ có 60 họ phông, gồm 21 kiểu viết tay. Arial và Times New Roman dùng phông trên thiết bị, với Arimo và Tinos dự phòng.

## Released - Thiệp chúc và Thiệp mời trong Card Studio (2026-12-03)

- Tạo thiết kế luôn hỏi loại thiệp: Thiệp chúc hoặc Thiệp mời, kể cả khi đến từ "Dùng bộ này". Loại thiệp được khoá theo lựa chọn ban đầu. Máy chủ nhận `cardMode` cùng bộ thiết kế.
- Studio hiện nhóm công cụ theo loại thiệp. Thiệp mời có thêm nhóm **Chi tiết** (danh sách khối + thông tin sự kiện) và khung xem Chi tiết trên canvas; thiệp chúc không có. Phản hồi là nhóm riêng.
- Thiệp mời có **nội dung chi tiết** dạng khối (14 loại: lời mời, thông tin, hình ảnh, video, Save the Date, đếm ngược, lịch trình, địa điểm, bản đồ, dress code, lưu ý, câu chuyện, RSVP, lời cảm ơn), thêm/sửa/sắp xếp/ẩn/xoá được, có bố cục gợi ý. Vùng này nằm dưới phong thư, chỉ hiện sau khi mở thư, kèm nút "Xem chi tiết sự kiện".
- Khối Bản đồ cho người gửi chọn nút mở Google Maps hoặc nhúng bản đồ Google (CSP thêm `frame-src https://www.google.com`). Save the Date thêm vào Google Calendar hoặc tải tệp `.ics`.
- RSVP của thiệp mời hiện tên khách, trạng thái tham dự (có / không / phân vân) và lời nhắn, nằm trong vùng chi tiết.
- Thiệp chúc không còn biểu mẫu nằm dưới phong thư: lời hồi âm (tên + lời nhắn) mở trong hộp thoại từ nút "Gửi lời hồi âm" trên phong thư; trang người nhận không cuộn.
- Vật phẩm mới **Hộp quà** trong phong thư: chọn màu hộp, màu nơ, tiêu đề, lời nhắn, ảnh; người nhận nhấn để mở nắp.
- Xem trước dùng cùng trình phát với trang người nhận: thiệp mời cuộn được trong khung xem trước, thiệp chúc không.
- Mô hình dùng chung thêm `details` và `items.gift`, kiểm tra chặt (khối lạ, trường lạ, ảnh/video chưa khai báo, vượt giới hạn, dữ liệu chi tiết trên thiệp chúc). Cần deploy lại Railway.

## Released - Ghép Thùng rác vào danh sách "Mục của bạn" (2026-12-03)

- Mục "Thùng rác" có dòng mô tả "Bản nháp đã xóa" như các mục khác.
- Số tổng của "Tất cả" không tính Thùng rác, khớp với danh sách mà "Tất cả" hiển thị.

## Released - Mật khẩu mở thiệp (2026-12-03)

- Khi xuất bản, người gửi có thể đặt mật khẩu từ 4 đến 64 ký tự. Người nhận nhập mật khẩu để mở thiệp từ link hoặc mã QR. Trình duyệt ghi nhớ riêng từng thiệp trong phiên.
- Hộp thoại xuất bản dùng nhãn ngắn cho ba quyền và đặt ô mật khẩu cùng hàng với lựa chọn bật. Khi dùng link mời, người gửi có thể mở phần so sánh quyền của từng link.

## Released - Sáu bộ sticker mới trong Card Studio (2026-12-03)

- Thêm 131 sticker PNG cho thiệp và phong thư. Bộ ánh bạc nằm trong Y2K. Năm bộ lọc mới gồm Kawaii, Pixel art, Doodle, Đất sét pastel và Pop art.
- Các mẫu giữ nguyên cụm mèo và sushi, cụm bạc ở mép ảnh và hai chùm móc khóa. Nét doodle có nền trong suốt cả bên trong hình.

## Released - Sticker Giáng sinh trong Card Studio (2026-12-03)

- Thêm 44 sticker vào cả hai bộ lọc Giáng sinh và Vintage. Chồng thư Bắc Cực, xe chở thông, chuông đôi buộc nơ và các cụm trang trí giữ nguyên bố cục trong ảnh gốc.
- Dây cờ Merry Christmas và áp phích Santa Claus hiển thị đúng chiều đọc khi chèn. Khung oval giữ nguyên bức tranh xe trượt tuyết.

## Released - Sticker cổ điển trong Card Studio (2026-12-03)

- Thư viện Vintage bổ sung 36 sticker từ bốn ảnh gốc. Các cụm như chồng thư buộc nơ, đôi thiên nga và bình hoa hồng có thể di chuyển nguyên cụm trên thiệp hoặc phong thư.
- Khung tim vàng có thể để trong suốt hoặc lồng một ảnh. Người gửi có thể thay ảnh hoặc chuyển lại sang khung trong suốt.

## Released - Tạo thiệp từ phong thư trắng (2026-12-03)

- Chọn **Thiệp mời**, **Lời chúc**, **Tự thiết kế từ trang trống** hoặc **Tạo thiệp ngay** sẽ mở tab **Phong thư** với phong thư trắng trên nền giấy kem nhạt. Người gửi có thể đổi nền ở mục **Phông nền** hoặc chuyển sang **Thiệp chính** để thêm chữ, ảnh hoặc sticker.
- Nút **Dùng bộ này** trên thẻ bộ thiết kế mở Studio với mẫu đã chọn.

## Released - CTA nổi xếp dọc, menu Khám phá mẫu và nút hỗ trợ trên mọi trang (2026-12-02)

- Hai CTA nổi "Tạo thiệp ngay" và "Khám phá mẫu ngay" xếp dọc trong một khung. Mỗi nút có icon, tiêu đề, dòng mô tả ngắn và mũi tên nhích khi rê chuột. Màu và nhịp sáng khi xuất hiện theo màu nhấn của mùa; màn nhỏ ẩn dòng mô tả.
- Menu "Bộ thiết kế" đổi tên thành "Khám phá mẫu". Rê chuột (hoặc focus bàn phím) mở danh mục Tất cả, Thiệp chúc, Thiệp mời, Thiệp theo dịp, mỗi mục có icon và mô tả. Có khoảng đệm để di chuột xuống không bị đóng; menu đóng khi rời chuột hoặc nhấn Escape. Chạm tay đi thẳng tới trang Khám phá; menu điện thoại liệt kê danh mục con.
- Trang Khám phá tách bộ lọc thành "Dịp tặng" (Sinh nhật, Tốt nghiệp, Gặp gỡ) và "Phong cách" (Vintage, Y2K). "Thiệp theo dịp" mở sẵn nhóm dịp tặng.
- Nút Liên hệ hỗ trợ và Lên đầu trang có trên mọi trang, kể cả trang chủ, khôi phục tài khoản và xác minh email. Ngoại lệ là Studio (soạn thiệp) và màn mở thiệp của người nhận. Hai nút không còn tự ẩn khi chạm footer hay đè lên nội dung; chỉ nhường khi có hộp thoại hoặc bàn phím ảo. Nút Lên đầu trang chỉ hiện sau khi đã cuộn xuống.

## Released - Danh sách mục trong Không gian của tôi (2026-12-02)

- Khối "Bộ lọc" ở Không gian của tôi đổi thành danh sách điều hướng "Mục của bạn". Mỗi mục có icon, tên, mô tả ngắn ("Thiệp đang soạn dở", "Link và lời hồi đáp", "Đã thanh toán") và số lượng.
- Mục đang chọn có vạch màu bên trái, nền nhạt, icon và số lượng nền màu nhấn (theo mùa), thay cho ô tô đặc. Mục "Tất cả" hiện tổng số mục.
- Trên desktop danh sách vẫn bám dưới header khi cuộn. Trên điện thoại các mục thành một hàng nút tròn vuốt ngang, ẩn dòng mô tả.

## Released - Thùng rác trong Không gian của tôi (2026-12-02)

- Nút **Xóa** chuyển một hoặc nhiều bản nháp vào **Thùng rác**. Mục này cũng hiển thị các bản nháp Card Studio đã xóa trước đây.
- Người gửi có thể tìm và khôi phục bản nháp hoặc xác nhận xóa vĩnh viễn các mục đã chọn. Thiệp đã gửi tiếp tục sử dụng bản đã xuất bản.
- Thùng rác có bộ lọc, tìm kiếm, phân trang và thao tác chọn nhiều trong Không gian của tôi.

## Released - Trang Khám phá hai cột có bộ lọc (2026-12-02)

- Trang Khám phá chia hai cột: bộ lọc bên trái bám ngay dưới header khi cuộn, các bộ thiết kế bên phải.
- Lọc theo loại thiệp (Tất cả, Thiệp chúc mừng, Thiệp mời) và phong cách/dịp (Vintage, Gặp gỡ, Y2K, Sinh nhật, Tốt nghiệp). Mỗi lựa chọn có số bộ tương ứng, dòng kết quả đếm số bộ phù hợp, có trạng thái trống và nút "Xóa bộ lọc".
- Lựa chọn lọc ghi vào URL (`?type=invitation&style=y2k`) để chia sẻ hoặc tải lại đúng kết quả.
- Trên điện thoại, bộ lọc nằm trên danh sách, mỗi nhóm là một hàng nút tròn vuốt ngang.

## Released - Gọn thanh công cụ Card Studio (2026-12-02)

- Bỏ nút chuyển "Thiệp chúc / Thiệp mời" trên thanh trên cùng. Loại thiệp do bộ thiết kế quyết định lúc tạo (Editorial Noir là thiệp mời, các bộ khác là thiệp chúc).
- Bỏ mục "Bộ thiết kế" trên thanh biểu tượng cùng bảng chọn bộ. Bộ thiết kế được chọn ở trang Khám phá hoặc hộp "Bạn muốn trao gửi điều gì?" trên trang chủ.
- Studio mở thẳng vào bảng Phong thư; thanh biểu tượng còn 11 nhóm. Dọn CSS và code không còn dùng (`.cs-mode`, `.cs-template`, `templatesPanel`).
- Test trình duyệt Card Studio kiểm tra bộ thiết kế và loại thiệp qua bản nháp đã lưu.

## Released - Đặt tên và xóa bản nháp trong Không gian của tôi (2026-12-02)

- Bản nháp mới được đặt tên theo bộ thiết kế và giờ tạo (ví dụ "Starlight Y2K - 21:40 2 thg 12"), thay vì cùng mang tên "Món quà của tôi". Tên được giữ cùng mã tạo để tải lại giữa chừng không sinh bản nháp trùng.
- Ô tên thiệp trên thanh Studio có gạch chân đứt nét, icon bút chì và chú thích "Bấm để đổi tên thiệp".
- Danh sách bản nháp hiện cả giờ cập nhật để phân biệt các bản nháp cũ trùng tên.
- Nút "Xóa" nằm ngay trên từng bản nháp, có hộp xác nhận. Thêm thanh chọn nhiều (chọn tất cả trên trang, đếm số đã chọn, "Xóa bản nháp đã chọn").
- Xóa dùng endpoint lưu trữ sẵn có: bản nháp biến mất khỏi Không gian của tôi và không mở lại được; thiệp đã gửi vẫn hoạt động. Không cần cập nhật backend.

## Released - Hộp Xem trước của Card Studio và chữ thương hiệu (2026-12-02)

- Hộp "Xem trước món quà" được thiết kế lại:
  - thanh tiêu đề có nhãn "Góc nhìn người nhận";
  - nút Phát lại và Gửi thiệp có icon, nút đóng tròn;
  - chọn khung Máy tính hoặc Điện thoại (khung điện thoại có viền máy và tai thỏ);
  - dòng ghi chú cho biết xem trước không thay đổi bản nháp.
- Trên điện thoại thật, hộp xem trước mở toàn màn hình. Hộp thoại có nền mờ phía sau, hiệu ứng mở nhẹ và tắt hiệu ứng khi người dùng chọn giảm chuyển động.
- Khi thư còn đóng, phong thư nằm chính giữa khung xem. Khi mở, phong thư trượt xuống nhẹ để thiệp có chỗ trồi lên.
- Gợi ý "Chạm vào phong thư để mở" luôn nằm dưới phong thư, cách 20px, thay vì neo theo đáy khung và có thể đè lên phong thư. Áp dụng cho xem trước, trang người nhận và trang chủ.
- Chữ "momevia." ở header, thanh trên cùng của Studio và footer dùng chung font Fraunces nghiêng.
- Thêm icon Lucide `monitor`, `smartphone`, `rotate-ccw`.

## Released - Giao diện Horizon theo mùa (2026-12-02)

- Các trang công khai và trang tài khoản (trừ Card Studio) dùng lớp giao diện mới `web/css/horizon.css`: tiêu đề Fraunces, tem và dấu bưu điện vintage, nền giấy kem, header và footer có đường chân trời. Màu nhấn, nút và họa tiết đổi theo dịp.
- Thêm các mùa Ngày phụ nữ (8/3, 20/10), Trung thu (theo âm lịch), Nhà giáo 20/11 và Tết 2028–2029, bên cạnh Giáng sinh, Năm mới, Tết và Valentine.
- Trang chủ có:
  - hero bầu trời theo mùa với nội dung riêng cho từng dịp;
  - dải chữ chạy có nút tạm dừng;
  - **Lịch của những lá thư**: 8 dịp, đếm ngày còn lại, cuộn ngang khi kéo trang trên desktop và vuốt ngang trên di động.
- Các khối phía dưới trang chủ cũng theo mùa: Trải nghiệm Momevia (sân khấu trời đêm có dãy đồi, bước đang chọn có gáy màu), Viết thử thiệp (bàn viết giấy kem), lịch Advent dạng vé giấy và Hỏi đáp dạng thẻ đánh số. Các biến màu cũ (`--purple`, `--cream`, `--line`…) nay đổi theo mùa.
- Sửa tiêu đề khối bộ thiết kế thành "Ba bộ phong thư, muôn cách mở đầu." cho đúng số bộ hiện có; thêm nhãn mở đầu cho khối Viết thử và Hỏi đáp.
- Nội dung có đủ tiếng Việt và tiếng Anh.
- Gỡ liên kết "Xem bảng giá" còn sót ở phần Hỏi đáp trên trang chủ.
- Xem trước từng mùa trên máy phát triển bằng `?seasonPreview=<mùa>`. Chi tiết trong `docs/HORIZON_SEASONAL_UI.md`.

## Released - Phím tắt và hiệu ứng tương tác trong Card Studio (2026-12-02)

- Bổ sung phím tắt cho thành phần đang chọn trên thiệp, mở rộng bộ sticker và hiệu ứng tương tác.

## Released - Ổn định trạng thái lưu trong Studio (2026-12-02)

- Giữ thanh chỉnh sửa ổn định khi trạng thái lưu thay đổi và đưa thông tin bản nháp vào mô tả trạng thái.
- Hỗ trợ phím tắt nhân bản, di chuyển, xóa, sao chép, cắt và dán thành phần trên thiệp chính.

## Released - Hiển thị bộ thiết kế đã chọn (2026-12-02)

- Khi chọn “Dùng bộ này”, Studio chỉ hiển thị bộ đã chọn, kể cả sau khi tải lại hoặc mở lại bản nháp.
- Tạo thiệp trống và chọn loại thiệp ở trang chủ tiếp tục hiển thị đầy đủ các bộ thiết kế.

## Released - Xác minh email lần đầu và khôi phục tài khoản (2026-12-02)

- Khi bật chính sách, tài khoản email đăng ký mới xác minh trước khi nhận phiên. Tài khoản cũ và OAuth giữ luồng đăng nhập hiện tại.
- Mã xác minh và đặt lại mật khẩu có vòng đời riêng. Danh sách cục bộ và HIBP kiểm tra mật khẩu mới ở ba luồng. JSON và MySQL dùng các trường mở rộng hiện có.
- Giao diện hỗ trợ tiếp tục xác minh, sửa địa chỉ khôi phục, dán OTP và nhận lỗi ở đúng trường nhập. Bổ sung focus bàn phím và chế độ tối cho các biểu mẫu xác thực.
- CI chạy hành trình Auth có hộp thư giả trên Chromium và kiểm tra các thao tác ghi trên MySQL 8.4 tách biệt.
- Chính sách xác minh mặc định tắt. Bật sau khi nhận thành công cả hai loại thư qua relay staging.

## Released - Đồng bộ PR #42 với Card Studio trên main (2026-12-02)

- Giữ Card Studio là trình thiết kế duy nhất và giữ việc gỡ kho mẫu, trình Canvas, trình phát quà cũ cùng các API/test tương ứng trên `main`.
- Không khôi phục bảy mẫu stationery, ảnh bìa catalog hay các module hỗ trợ luồng đã gỡ.
- Giữ bộ đồ họa gốc của PR tại `web/assets/envelope-studio/original-seven/` cùng `manifest.json` để đối chiếu SHA-256. Đây là tài nguyên nguồn, chưa tích hợp thành bộ thiết kế Card Studio.

## Released - Xoá kho mẫu dựng sẵn và quà cũ (2026-12-01)

- **Thiệp đã gửi:** Không gian của tôi chỉ liệt kê thiệp Card Studio. Thêm `scripts/maintenance/purge-legacy-gifts.mjs`:
  - xoá hẳn quà cũ (từ mẫu/Canvas cũ) ở mọi trạng thái, kèm hồi đáp;
  - giữ quà đã tiêu lượt xuất bản trả phí làm chứng từ;
  - mặc định chạy thử, thêm `--confirm` để thực hiện.
- **Xoá kho mẫu dựng sẵn:**
  - 67 mẫu (`BASIC_TEMPLATES`) và các module định nghĩa mẫu;
  - 203 ảnh bìa `web/assets/basic-templates` và bước build tạo chúng;
  - module `catalog`, thư viện Canvas (seed, rollout, xem trước, ảnh bìa), `database/updates`;
  - công cụ import JSON→MySQL và rollout thư viện.
- **Xoá phần chạy của trình cũ:**
  - trình phát quà cũ;
  - Design Engine Konva, Scene Engine Three.js;
  - ứng dụng Envelope Studio cũ, kèm ngoại lệ CSP riêng của nó;
  - gỡ gói `konva` và `three`.
- **Backend:**
  - `designs.service` chỉ còn bản nháp trống/Card Studio: bỏ mẫu, chỉnh thử, phiên bản Creator, quyền mẫu và gắn thiết kế với đơn mua mẫu;
  - tặng lại chỉ cho thiệp Card Studio;
  - đường dẫn `/api/*` không có module nhận trả 404 JSON.
- **Test:**
  - gỡ test của phần đã xoá;
  - `test:architecture`, `test:browser`, demo và sao lưu dùng thiệp Card Studio;
  - gỡ `test:motion:browser`.
- **Gộp với PR #41:**
  - giữ backend sửa lời đáp trong 24 giờ (migration `023_reply_author_edits`, API lời đáp) và cách dựng tham số người nhận;
  - gỡ giao diện sửa lời đáp gắn với trang quà cũ (`recipient-replies.js`, `reply-author-dialog.js`). Khi Card Studio có phần "Phản hồi" có thể lấy lại từ commit `957f313`;
  - gỡ phần chỉnh thử mẫu, giá mẫu của Creator và mua mẫu (`mvp-commerce`).

## Released - Gỡ route backend của kho mẫu, Creator và mua mẫu (2026-12-01)

- **Gỡ route API.** Các route sau không còn tồn tại:
  - kho mẫu công khai, Yêu thích;
  - Creator: mẫu, khu làm việc, hàng đợi duyệt;
  - quyền mẫu, mua thử, tạo đơn và mua thêm, báo cáo Creator;
  - tạo quà trực tiếp từ mẫu;
  - thư viện mẫu và nhạc của Admin, ảnh bìa mẫu, chỉnh thử mẫu, đổi phong cách.

  Bản nháp mới chỉ tạo được từ thiệp trống hoặc Card Studio; tạo từ mẫu trả 410.
- **Gỡ dữ liệu kho mẫu nhúng sẵn trong HTML** và script preload kho mẫu.
- **Giữ lại:** tầng service đọc dữ liệu cũ; tra cứu, đối soát, hoàn tiền, webhook và lịch sử đơn cũ; RSVP, phản hồi và tải ảnh/âm thanh vào bản nháp.
- **Demo:** dữ liệu mẫu giờ là bản nháp và thiệp Card Studio, không còn tài khoản Creator.
- **Test và CI:**
  - gỡ bộ kiểm tra API của trình Canvas cũ (`test:canvas*` trừ `test:canvas:mysql`);
  - smoke `legacy` đổi thành `retired`;
  - Auth gate bỏ `recovery-center`;
  - kiểm tra kiến trúc tạo quà qua Card Studio.

## Released - Gỡ kho mẫu, Creator, Bảng giá và mua mẫu (2026-12-01)

- **Đã gỡ khỏi giao diện:**
  - Yêu thích, Creator, Bảng giá và mua mẫu theo từng thiệp;
  - menu thả "Khám phá mẫu", thẻ mẫu, nút yêu thích;
  - trang biên nhận mua mẫu;
  - hàng đợi duyệt mẫu và thư viện mẫu/nhạc trong trang quản trị.

  Menu chính còn Trang chủ, Bộ thiết kế và Về chúng tôi. Gửi thiệp Card Studio miễn phí.
- **Link cũ.** `/favorites`, `/creator`, `/pricing` chuyển về `/explore`; `/payment-result/<id>` chuyển về `/studio`. Đăng nhập xong có thể quay lại `/design/new?set=<mã bộ>`.
- **Trang chủ.** Hộp chọn loại thiệp mở thẳng Studio với bộ Editorial Noir (thiệp mời) hoặc Cherry Post (thiệp chúc mừng). Liên kết mùa lễ dẫn tới trang bộ thiết kế. Cây thông Giáng sinh vẫn ở Hero.
- **Mã nguồn.** Xoá 93 module frontend không còn dùng: trình Canvas, kho mẫu, Creator, Bảng giá, trình phát quà cũ, Hero xoay mẫu. Xoá các test đơn vị, trình duyệt và tích hợp chỉ phục vụ những phần này. `scripts/quality` giờ kiểm tra chuỗi giao diện của Card Studio.
- **Giữ lại:** đối soát thanh toán, hoàn tiền và hỗ trợ của Admin cho đơn cũ. Route API cũ ở backend đã gỡ ở mục ngay phía trên.

## Released - Card Studio là trình thiết kế duy nhất (2026-12-01)

- **Trang Khám phá** chỉ còn các bộ thiết kế của Card Studio (Cherry Post, Starlight Y2K, Editorial Noir). Mỗi bộ được vẽ bằng chính phong thư 3D của Studio; "Dùng bộ này" mở Studio với bộ đó. Khối nổi bật ở trang chủ cũng dùng các bộ này.
- **Gỡ khỏi người dùng:**
  - kho 299 mẫu Canvas và trang chi tiết mẫu (link cũ chuyển về Khám phá);
  - tạo thiệp từ mẫu (chuyển về Studio);
  - trình Canvas nhiều cảnh và Envelope Studio cũ;
  - trình phát thiệp cũ: thiệp cũ báo "không còn khả dụng".
- Không gian của tôi chỉ liệt kê bản nháp Card Studio.
- **Thêm `scripts/maintenance/purge-legacy-drafts.mjs`.** Mặc định chạy thử; `--confirm` mới thực hiện trong một transaction.
  - Bản nháp cũ chưa xuất bản hay thanh toán: xoá hẳn.
  - Bản nháp đã xuất bản hoặc có thanh toán: chỉ lưu trữ, để giữ chứng từ.

## Released - Card Studio (Envelope Studio bản nâng cấp), giai đoạn 1 (2026-12-01)

- `/design/new` mở **Card Studio**, gồm:
  - thanh trên: loại thiệp (chúc mừng / thiệp mời), hoàn tác, làm lại, lưu, xem trước, gửi thiệp;
  - 12 nhóm công cụ ở thanh trái và bảng chỉnh sửa cố định bên trái;
  - canvas bên phải cập nhật ngay khi chỉnh.

  Bản nháp Canvas và Envelope Studio cũ vẫn mở được.
- **Phong thư 3D.** Dựng bằng CSS 3D + SVG: mặt sau có địa chỉ, lớp lót, túi gấp, nắp hai mặt, độ dày giấy, nếp gấp, bóng đổ, dấu niêm (sáp, nơ, sticker). Kéo để xoay 360°, đứng yên khi không tương tác.
- **Tuỳ chỉnh phong thư:** kiểu dáng, màu bằng swatch tròn kèm swatch cầu vồng, chất liệu, texture, họa tiết, lớp lót, dấu niêm và sticker.
- **Mở thư.** Âm thanh tách sáp và tiếng giấy (WebAudio), nắp mở chậm, vật phẩm lần lượt nhô lên và nảy nhẹ, hiệu ứng bất ngờ theo chủ đề (PixiJS). Vật phẩm không xuyên qua giấy, lớp lót không lộ ra ngoài khi đóng. Nhấn vật phẩm để xem toàn màn hình rồi quay lại phong thư.
- **Thiệp chính** gồm các element độc lập: chữ gắn tên người nhận, người gửi, lời nhắn; ảnh luôn nằm gọn trong khung; sticker; đường kẻ.
  - Kéo, đổi cỡ, xoay bằng tay cầm; nhân bản, xoá, đổi thứ tự lớp, khoá, ẩn.
  - Phím tắt: Delete, Ctrl/⌘+D, phím mũi tên.
- **3 bộ thiết kế hoàn chỉnh:** Cherry Post, Starlight Y2K, Editorial Noir. Thêm 22 sticker SVG vẽ tay theo chủ đề, các tuỳ chọn phông nền, hiệu ứng mở có cường độ và nút bật/tắt âm thanh, và ô nhập thông tin sự kiện.
- **Dùng chung bộ render và backend hiện có.** Studio, Xem trước và trang người nhận dùng chung một bộ render và cùng dữ liệu `document.cardStudio`. Lưu nháp, xuất bản, link, QR và quyền truy cập dùng backend hiện có. Dữ liệu được kiểm tra chặt ở cả client lẫn server, và server kiểm quyền sở hữu ảnh.
- **Responsive.** Trên điện thoại: canvas ở trên, bảng chỉnh sửa ở dưới, thanh công cụ cuộn ngang; phong thư co theo khung chứa.
- Có đủ chuỗi tiếng Việt và tiếng Anh. Tài liệu: `docs/CARD_STUDIO.md`.

## Released - Trình thiết kế theo bố cục Studio, thiệp trong phong thư (2026-12-01)

- **Bố cục.** Trình thiết kế dùng bố cục của Envelope Studio:
  - thanh trên trắng, nút dạng viên;
  - thanh công cụ trái có nhãn, cùng một cột bảng;
  - vùng thiết kế rộng trên nền khăn caro hồng.
- **Bảng thuộc tính.** Bảng thuộc tính bên phải chuyển vào cột trái thành mục "Chỉnh".
  - Bấm một phần tử trên thiệp thì mở bảng Chỉnh.
  - Đang ở Thêm, Lớp hoặc Nội dung mà có phần tử được chọn thì bảng Chỉnh hiện ở nửa dưới cột, công cụ vẫn ở nửa trên. Thêm nhiều khối liên tiếp hay chọn nhiều lớp để gộp nhóm không bị nhảy bảng.
  - Mọi tính năng cũ giữ nguyên: cảnh, lớp, hiệu ứng, âm thanh, 3D.
- **Thiệp trong phong thư.**
  - Lần đầu mở bản nháp trong phiên, phong thư tự mở và tấm thiệp trượt ra. Màn này không chặn thao tác; khi giảm chuyển động thì bỏ qua.
  - Nút "Phong thư" mở phong thư với mỗi cảnh là một tấm thiệp; chọn tấm nào thì chỉnh cảnh đó.
  - Màu giấy, kiểu nắp và dấu niêm theo cấu hình gói thiệp.
- **Bỏ nền 3D của bàn.** Nền bàn chỉ còn CSS, không tạo WebGL context. Màn chào 3D được thay bằng phong thư.
- **Đa ngôn ngữ.** Có đủ chuỗi tiếng Việt và tiếng Anh cho phần mới.

## Released - Mọi điểm gọi đi qua engine, giai đoạn 5 (2026-12-01)

- `gift-runtime/index.js` chạy hiệu ứng qua `motionEngine()`. Trang người nhận, trình thiết kế và người gửi giờ dùng cùng một Animation Engine, kể cả engine hạt PixiJS.
- Mở thiệp 3D, phong thư người gửi, xem trước phong thư trong trình thiết kế và phong thư 3D trang chủ dùng `SceneEngine` thay cho import thẳng `three-card.js`. Thời gian chờ tải 1250 ms của màn mở thiệp được giữ nguyên nhờ `SceneEngine.preloadCard()`.
- Trang chủ tải composition root của engine theo kiểu import động, cùng lúc với mô hình 3D, nên không nặng thêm ở lần tải đầu.
- `tests/unit/engines.test.mjs` không còn ngoại lệ `pending`: mọi thư viện engine chỉ được gọi qua `web/js/engines/index.js`.

## Released - Hạt nặng bằng PixiJS, giai đoạn 4 (2026-12-01)

- Thêm hợp đồng `ParticleEngine` (`web/js/engines/particles`), mặc định PixiJS 8.23.0 (MIT). Gói PixiJS (~400 KB) chỉ tải ở lần phát hạt đầu tiên, và chỉ khi máy có WebGL thật.
- Pháo hoa, pháo giấy, cánh hoa rơi, sao trôi và đom đóm vẽ bằng GPU: nhiều hạt hơn, có trọng lực, lực cản, lắc và nhấp nháy; hạt không khí vẫn chỉ bay ở hai mép thiệp. Bong bóng, bướm, hoa giữ bản DOM.
- Không có WebGL, bật tiết kiệm dữ liệu hoặc không tải được PixiJS: tự quay về hiệu ứng DOM cũ. QA ép DOM bằng `localStorage 'momevia:engine:particles' = 'dom'`.
- Mỗi cảnh dùng một canvas (một WebGL context) cho mọi lượt phát và giải phóng sau 8 giây nghỉ. Giảm chuyển động và tạm dừng có hiệu lực ngay.
- Giữ nguyên CSP `script-src 'self'` nhờ bản vá `pixi.js/unsafe-eval`; build kiểm tra gói không có `<style>` nội tuyến hay Worker.
- `MotionEngine` có thêm `playCelebrations`. `gift-runtime/index.js` (đang sửa dở) vẫn gọi thẳng `effects.js`/`celebrations.js` và sẽ được chuyển sau.

## Released - HTML Studio bằng Moveable, giai đoạn 3 (2026-12-01)

- Vùng thiết kế chính dùng Moveable (MIT, 0.53.0) qua hợp đồng mới `TransformEngine` (`web/js/engines/transform`). Moveable chỉ tải khi mở trình thiết kế.
- Thêm 8 tay cầm đổi cỡ (cảm ứng: 4 góc, 24px) và tay cầm xoay ngay trên thiệp; Shift xoay theo bước 15°. Ảnh giữ tỉ lệ, Shift để đổi tự do; nhóm luôn co giãn đều.
- Bắt dính cả mép/tâm thiệp lẫn mép/tâm các lớp khác; Alt tạm tắt. Vị trí sát mép/tâm thiệp được đặt khít khi thả.
- Chạm đầu tiên trên mobile vừa chọn vừa kéo được (giữ node đang chạm qua lần vẽ lại).
- CSS của Moveable nạp bằng constructable stylesheet thay cho thẻ `<style>` nội tuyến, giữ nguyên CSP `style-src 'self'`.
- Bỏ tay cầm và phép tính kéo tự viết (`gestureLayout`, `snapLayout`, `logicalPoint`, `dragGroupCorner`). Một thao tác vẫn là một bước Hoàn tác; giấy thư tự chảy giữ đúng toạ độ lưu.

## Released - Design Engine Konva, bước 2.3: thay hẳn Fabric (2026-12-01)

- Konva là Design Engine mặc định. Fabric.js đã được gỡ: studio, chữ hoa đầu đoạn, phím tắt, surface và engine cũ, script build `fabric-vendor.mjs`, gói `fabric`. Bản build không còn `web/js/vendor/fabric.mjs` (khoảng 299 KB).
- Konva có thêm:
  - chữ hoa đầu đoạn hiển thị giống trang người nhận, sửa được bằng ô nhập HTML;
  - bố cục "giấy thư" tự chảy: chữ dài đẩy các dòng sau xuống, giấy dài ra, ảnh nền giấy giữ viền;
  - nền vân giấy;
  - chặn tải PNG khi chú thích ảnh tràn hoặc đè lên lớp khác.
- Sửa lỗi trôi bố cục: vị trí lưu được tính từ điểm neo thật của node, nên chữ tự giãn hoặc nằm trong giấy thư không bị lệch khi mở rồi Áp dụng. Căn chỉnh và bắt dính dùng tâm hiển thị.
- Sửa lỗi đóng studio khi ảnh còn đang tải: nút Đóng/Hủy và Esc (khi nhúng) giờ dùng được ngay, không phải chờ ảnh tải xong.
- Sửa lỗi xem trước cỡ chữ: bảng kiểu không còn đọc font của trang khi chỉ đổi cỡ, màu hay căn lề.
- `jsdom` 26.1.0 được khai báo trong `devDependencies` (trước đi kèm Fabric) cho các unit test dùng DOM.
- Test:
  - unit: `nodeShape`/`visualGeometry` cho chữ trong giấy thư; bảng i18n dùng `KonvaSurface` với node giả (`tests/unit/konva-fakes.mjs`);
  - trình duyệt `konva-studio.mjs`: Konva là mặc định; trang thư có lời nhắn dài làm giấy giãn, mở rồi Áp dụng không đổi lớp nào; sửa chữ hoa đầu đoạn chỉ đổi nội dung;
  - bỏ 3 bản kiểm tra thủ công gắn với nội bộ Fabric.

## Released - Design Engine Konva, bước 2.2 (2026-12-01)

- Thêm `DesignSurface`, giao diện trung lập giữa các bảng của chế độ thiết kế nâng cao và engine vẽ. Bảng thuộc tính số, bảng kiểu và thanh chỉnh nhanh giờ dùng chung cho Konva (`KonvaSurface`) và Fabric (`FabricSurface`, tạm thời).
- Konva có thêm:
  - chọn nhiều lớp (Shift+bấm, Ctrl+A);
  - nhân bản (Ctrl+D), sao chép/cắt/dán, xóa;
  - hoàn tác/làm lại trong phiên (60 bước);
  - xem trước kiểu: màu, chữ, viền, bo góc, độ mờ.
  Áp dụng ra cùng patch (`commands`, `styles`) với engine cũ.
- Sửa lỗi trải nghiệm trong Konva studio: sửa một ô số rồi bấm ngay sang bảng lớp thì cú bấm bị mất, do bảng lớp bị dựng lại. Giờ bảng lớp chỉ dựng lại khi danh sách thật sự đổi.
- Test: `tests/unit/design-surface.test.mjs` (surface, lịch sử hoàn tác). Test trình duyệt Konva kiểm tra thêm bảng số, bảng kiểu, nhân bản/xóa/hoàn tác và bản nháp đã lưu có lớp nhân bản.
- Test trình duyệt Konva tự đăng ký tài khoản riêng, và test giao diện bàn dùng chung một phiên cho hai trang. Nhờ vậy `test:browser` không vượt hạn mức 10 lần đăng nhập/15 phút của tài khoản dùng chung `env-qa`; hạn mức của sản phẩm giữ nguyên.

## Released - Design Engine Konva, bước 2.1 (2026-12-01)

- Thêm Konva 10.12.0 (MIT), đóng gói cục bộ thành `web/js/vendor/konva.mjs` (khoảng 199 KB, Fabric khoảng 299 KB) và chỉ tải khi mở chế độ thiết kế nâng cao.
- `KonvaDesignEngine` chạy song song Fabric, chưa phải mặc định. Bật thử bằng `localStorage.setItem('momevia:engine:design', 'konva')`.
- Tính năng đã có:
  - chọn, kéo, co giãn, xoay; bắt dính; dịch bằng phím mũi tên;
  - căn chỉnh một hoặc nhiều lớp; ẩn/hiện, khóa tạm, đổi thứ tự lớp;
  - sửa chữ bằng ô nhập HTML, gõ tiếng Việt chuẩn;
  - tải PNG; Áp dụng ra cùng định dạng patch với engine cũ.
- Phần tử được vẽ bằng bộ vẽ SVG dùng chung với ảnh bìa và trang người nhận (tách ra `element-svg.js`; Fabric dùng lại bản này). Chữ dùng font thật của trang.
- Test: `tests/unit/konva-geometry.test.mjs`, thêm ranh giới import Konva trong `tests/unit/engines.test.mjs`. Test trình duyệt `tests/browser/konva-studio.mjs`: chọn lớp, dịch 30px, sửa chữ tiếng Việt, Áp dụng, kiểm tra bản nháp đã lưu và các lớp khác không đổi.
- Các tính năng Konva còn thiếu so với Fabric được liệt kê trong `docs/ENGINE_ARCHITECTURE.md`.

## Released - Kiến trúc engine, giai đoạn 1 (2026-11-30)

- Thêm `web/js/engines/` để thay engine theo từng chức năng mà không sửa phần còn lại của ứng dụng:
  - lớp trừu tượng `DesignEngine`, `MotionEngine`, `SceneEngine`;
  - `EngineRegistry` tải lười và chỉ nhận engine đã đăng ký;
  - adapter bọc code hiện có: Fabric (Design), Web Animations (Motion), Three.js (Scene).
- Canvas Editor, vùng thiết kế, ảnh thu nhỏ và renderer quà gọi hiệu ứng qua Animation Engine. Chế độ Chỉnh nâng cao/Chỉnh trực tiếp mở qua Design Engine. Khung Xem 3D, nền bàn, màn chào, hiệu ứng gửi và hộp thoại Mở thiệp 3D dựng mô hình qua Scene Engine.
- Chưa đổi hành vi. Engine mặc định vẫn là Fabric, Web Animations và Three.js.
- `tests/unit/engines.test.mjs` kiểm tra hợp đồng, sổ đăng ký và **ranh giới kiến trúc**: chỉ engine được import trực tiếp Fabric studio, `effects.js`, `three-card.js`, `desk-scene.js`.
- Tài liệu cho team: `docs/ENGINE_ARCHITECTURE.md`, gồm hợp đồng, cách thêm engine, lộ trình 5 giai đoạn và lý do không dùng GSAP.

## Released - Phong thư Envelope Studio trong Three.js và thư viện Canvas (2026-11-30)

- Đường vẽ phong thư của `reference/MOMEVIA_Birthday_V28.html` (mặt sau, nắp, lót, ba túi, dấu sáp) và 5 bộ màu nằm chung trong `web/js/shared/canvas/studio-envelope.js`. Thêm class `SvgPath` đọc và biến đổi đường SVG.
- **Three.js:** thêm mô hình mở thiệp 3D "Phong thư Studio" (`letter`, class `StudioEnvelopeModel`).
  - Phong thư dựng từ đúng đường vẽ gốc. Nắp hai mặt xoay quanh bản lề, lớp lót lộ ra khi mở, dấu sáp 3D in chữ M, tấm thiệp có khung viền mảnh trồi lên và in cảnh đang sửa.
  - Thêm 5 bảng màu Cherry, Chủ nhật xanh, Mùa xuân, Hạt dẻ, Raspberry. Các mô hình 3D khác cũng dùng được các bảng màu này.
  - 5 mẫu thư tay mặc định mở bằng mô hình này với đúng bộ màu. Mô hình dùng được trong khung Xem 3D, hộp thoại Mở thiệp 3D, màn chào, hiệu ứng gửi và trang người nhận.
- **Canvas:** thêm nhóm thư viện "Thư tay Studio" (class `StudioEnvelopeKit`) gồm 8 thẻ:
  - phong thư đã dán theo 5 bộ màu;
  - phong thư mở nắp;
  - dấu sáp chữ M;
  - khung viền mảnh.
  Mỗi phần là một lớp riêng chọn và đổi màu được.
- Không tách ảnh nhúng base64 trong file reference vì chưa rõ nguồn gốc; chỉ dùng đường vẽ và bảng màu.
- Cập nhật số lượng thư viện trong test: 326 lên 334 phần tử, 605 lên 613 định nghĩa. Thêm unit test và test trình duyệt cho mô hình 3D và việc chèn thẻ thư viện.

## Released - Bộ đồ họa thư tay có giấy phép rõ ràng (2026-11-30)

- Thêm `web/assets/stationery-kit/` gồm 23 tài nguyên được phép dùng thương mại:
  - 16 sticker 3D từ Microsoft Fluent Emoji (MIT): thư tình, phong thư, nơ, hộp quà, hoa, bánh, pháo giấy, bóng bay, hòm thư…
  - 2 dấu sáp, 2 nơ và 2 khung hoa văn cổ điển từ Openclipart (CC0);
  - font viết tay Vujahday Script (OFL), có đủ bộ ký tự tiếng Việt.
- `npm run stationery:install` tải lại bộ đồ họa:
  - chỉ qua HTTPS, từ danh sách máy chủ cho phép, không đi theo chuyển hướng;
  - nguồn GitHub ghim theo commit;
  - PNG kiểm tra chữ ký và kích thước rồi nén sang WebP;
  - SVG từ chối script, sự kiện, liên kết ngoài, `@import` và ảnh nhúng, đồng thời gỡ metadata của trình vẽ;
  - font bắt buộc có bộ `vietnamese` và kèm tệp OFL.
- `manifest.json` ghi SHA-256 từng tệp và `LICENSES.md` ghi nguồn, tác giả, giấy phép. `npm run check` chạy thêm `stationery:check` (không cần mạng) để phát hiện tệp bị sửa hoặc giấy phép lạ.
- `.gitattributes` giữ nguyên byte của thư mục này để checksum khớp trên Windows và Linux.
- Chưa gắn vào Canvas Editor; bước tiếp theo sẽ đưa sticker, dấu sáp, nơ, khung và font vào thư viện thiết kế.

## Released - Năm mẫu thiệp phong cách Envelope Studio (2026-11-30)

- Thêm năm mẫu Canvas sửa được, dựng lại theo năm bộ trong `reference/MOMEVIA_Birthday_V28.html`. Màu phong thư, giấy và mực lấy đúng bộ gốc.
  - Lá thư Cherry (thiệp chúc);
  - Chủ nhật xanh (thiệp chúc);
  - Thân gửi mùa xuân (thiệp chúc);
  - Vượt thời gian (thiệp chúc);
  - Tiệc tối sinh nhật (thiệp mời).
- Luồng mỗi thiệp: phong thư có dấu sáp, rồi trang vật phẩm trong thư (ảnh polaroid, đĩa than có nhãn theo màu bộ, mẩu giấy lật), lá thư có khung viền mảnh góc khuyết, hồi đáp và lời kết. Thiệp mời có thêm trang thời gian, địa điểm, bản đồ, lưu lịch và xác nhận tham dự.
- Mẫu dùng chung trang sự kiện, thư và hồi đáp của nhóm thư từ (correspondence) nên tự có trong Catalog, ảnh bìa VI/EN và thư viện Canvas. Phần riêng nằm trong class `StationeryCollection`; bảng màu nằm trong `stationery-meta.js`.
- Đủ chữ tiếng Việt và tiếng Anh. Catalog có thêm tông `rose` và `cream` cho bảng màu giấy.
- Cập nhật số lượng mẫu trong test (59 lên 64 mẫu, 600 lên 605 định nghĩa thư viện). Thêm test kiểm tra màu đúng bộ gốc, luồng cảnh, khung viền nằm dưới chữ và xuất bản VI/EN.

## Released - Giao diện "Bàn làm thiệp ấm" cho Canvas Editor (2026-11-30)

- Canvas Editor đổi sang chất liệu giấy kem: thanh trên, bảng công cụ, ô nhập và dải cảnh dạng bưu thiếp, có băng dính giấy đánh dấu cảnh đang mở. Nút Xuất bản là con dấu tím có biểu tượng phong bì.
- Sân khấu là mặt bàn. Nền Three.js có phong bì, tem, giấy thư trôi nhẹ quanh mép bàn và đổi góc nhìn theo chuột. Tấm thiệp có bóng đổ như giấy thật, nghiêng nhẹ về phía con trỏ khi con trỏ ở ngoài thiệp và nằm phẳng khi chỉnh hoặc đang chọn phần tử.
- Mở một bản nháp lần đầu trong phiên: hộp quà 3D mở ra rồi tấm thiệp trượt vào bàn. Bấm Lưu nháp: dấu sáp 3D ấn xuống cạnh nút. Xuất bản: thiệp thu vào mô hình rồi bay đi, không làm chậm việc chuyển sang trang thành công.
- Mọi hiệu ứng chỉ để trang trí, không chặn thao tác, tải Three.js khi cần, tự dừng vòng vẽ khi không tương tác. Khi bật giảm chuyển động hoặc tiết kiệm dữ liệu thì bỏ màn chào và hiệu ứng.
- Mã 3D của Editor tổ chức theo class, trạng thái để trong trường private:
  - `LiveThreePreview` (khung Xem 3D), `DeskExperience` điều phối `DeskBackdrop`, `CardTilt` và `DeskIntro`;
  - `DeskScene` (nền Three.js);
  - `SaveStampEffect` và `SendOffEffect` kế thừa lớp trừu tượng `OverlayEffect`;
  - `MotionPreferences` và `GpuResources` dùng chung.
- Tối ưu: geometry và texture dùng chung theo loại vật thể, nền dừng vẽ khi sân khấu bị khuất, mỗi frame đo layout tối đa một lần.
- An toàn dữ liệu:
  - khoá màn chào trong sessionStorage là mã băm, không chứa mã bản nháp;
  - lớp hiệu ứng có in nội dung thiệp tự gỡ khi rời trang và bỏ tham chiếu tới bản nháp sau khi chạy xong;
  - bản in 3D chỉ dựng trong trình duyệt, không gửi đi đâu.
- Test `three-opening` chỉ đếm lần tải Three.js trên trang xem mẫu, vì hero trang chủ đã chủ động tải trước.
- Thêm unit test và test trình duyệt cho giao diện mới.

## Released - Xem 3D trực tiếp trong Canvas Editor (2026-11-30)

- Thanh công cụ sân khấu có nút "Xem 3D". Khung 3D in cảnh đang sửa lên mô hình mở thiệp (Three.js) và in lại sau mỗi chỉnh sửa, kể cả khi đổi cảnh, hoàn tác hoặc làm lại.
- Kéo ngang để xoay, gập hoặc mở thiệp ngay trong khung. Góc xoay chỉ để xem, không ghi vào bản nháp. Mô hình, bảng màu và bề mặt theo thiết lập "Mở thiệp 3D" của bản nháp.
- Desktop: khung nổi ở góc phải và canvas 2D tự căn sang chỗ trống. Màn hình nhỏ: khung 3D thay chỗ canvas, đóng lại để quay về 2D.
- Three.js chỉ tải khi mở khung; đóng khung, chuyển chế độ nhanh hoặc rời trang đều giải phóng WebGL. Thiết bị không có WebGL vẫn thiết kế bình thường.
- Thêm unit test và test trình duyệt cho khung 3D trực tiếp.
## Released - Tích hợp bảy mẫu stationery (2026-12-01)

- Giữ bảy mẫu stationery khi cập nhật từ `main`, gồm quyền sửa lời đáp và biên nhận sau hoàn tiền.
- Ảnh bìa catalog và mùa lễ dùng đúng kích thước chung; lời chúc Graduation Pink có độ tương phản tối thiểu 4,5:1 trên nền giấy.
- Thiệp dùng bố cục cuộn vẫn mở được trình xem trước và trang nhận khi không có phong bì stationery.
- Phong bì stationery và các nút thao tác nằm trọn trong khung xem trên màn hình ngang thấp, không tạo vùng cuộn bên trong.

## Released - Sửa lời đáp trên cùng trình duyệt (2026-11-30)

- Người nhận có thể mở lại thiệp, xem lời đáp đã gửi từ trình duyệt này và sửa nội dung trong 24 giờ tính từ lần gửi đầu. Khi thiệp còn hiệu lực, họ vẫn xem được lời của mình sau hạn sửa.
- Trình duyệt lưu mã riêng cho từng lời đáp. Máy chủ đối chiếu bằng mã băm. Khi chuyển sang máy khác hoặc xóa dữ liệu trang, người nhận cần dùng lại trình duyệt còn lưu mã để sửa. Quyền đọc chung vẫn do Sender chọn.
- Migration `023_reply_author_edits` lưu bằng chứng tác giả và phiên bản của lời đáp mới trên MySQL. Lời đáp cũ chỉ có thể được xem theo quyền của thiệp.

## Released - Dùng thử, quyền xuất bản và giao dịch (2026-11-30)

- Khám phá và trang chi tiết kiểm tra khả năng dùng thử của mẫu. Khách có thể sửa ba trường của Confetti trên cùng cảnh, đăng nhập và lưu lại vào đúng tài khoản sau khi mất phản hồi.
- Creator có thể điều chỉnh giá cũ ngoài khoảng thanh toán. Giá miễn phí là 0 đồng, giá trả phí từ 1.000 đến 500.000 đồng. Trong môi trường thử, một lượt xuất bản áp dụng cho một thiệp chúc đến một người nhận chính hoặc một sự kiện có nhiều khách.
- Người mua có thể theo dõi đơn đang chờ khi mất phản hồi tạo liên kết thanh toán và xem lại biên nhận gốc sau hoàn tiền mô phỏng. Hộp viết lời đáp thông báo cho người nhận biết ai được đọc.
- Tính tỷ lệ từ lượt ghé đến chỉnh sửa trên toàn bộ loại thiệp. Khi xuất ảnh bìa, đợi phông chữ tải xong để giữ đúng kiểu chữ.
- Báo cáo Admin tính riêng từng phiên đã chỉnh cùng một nháp. Nhật ký lỗi HTTP và relay chỉ ghi thông tin chẩn đoán kỹ thuật.

## Released - Kiểm thử nâng cấp MySQL và hồi đáp trên điện thoại (2026-11-30)

- Bộ kiểm thử MySQL áp dụng các migration mới sau bước nâng cấp phiên đăng nhập, rồi kiểm tra đầy đủ schema hiện tại và việc giữ nguyên phiên cũ.
- Kiểm thử trình duyệt mở màn viết hồi đáp trên điện thoại trước khi nhập và gửi, rồi quay về thiệp để kiểm tra lời đáp đã lưu, kể cả hành trình Creator và giữ nguyên ô nhập, nội dung đang soạn khi đổi ngôn ngữ.

## Released - Envelope Studio bị chặn trên Hostinger (2026-11-30)

- `.htaccess` của Hostinger cho phép `/assets/envelope-studio/index.html` chạy trong iframe cùng origin (`SAMEORIGIN`), giống gateway Node. Mọi trang khác vẫn gửi `X-Frame-Options: DENY`.
- Thêm test kiểm tra hai môi trường cùng giữ ngoại lệ này.

## Released - Tìm kiếm và phân trang Không gian của tôi (2026-11-29)

- Không gian của tôi có ô tìm kiếm theo tên thiệp, bản nháp hoặc người nhận, tìm được cả khi gõ không dấu. Bản nháp, thiệp đã gửi và biên nhận chia trang 10 mục.
- API mới `/api/studio/drafts`, `/api/studio/gifts` và `/api/studio/receipts` yêu cầu đăng nhập, lọc và phân trang ngay trong MySQL. Từ khóa được truyền dạng tham số.
- `api-relay.php` trên Hostinger chuyển tiếp thêm đường dẫn `/api/studio`.
- Link chia sẻ trong `/api/studio/gifts` đọc `baseUrl` khi xử lý request, giống các API thiệp khác, nên không bị sai địa chỉ khi cấu hình thay đổi sau lúc khởi động.

## Released - Tạo, gửi và quản lý thiệp MVP (2026-11-29)

- Khách có thể chỉnh nội dung Sunny Wishes và Confetti trước khi đăng nhập, rồi nhận lại nháp trong tài khoản đã chọn.
- Chủ quà có thể đính chính lịch và địa điểm trên cùng liên kết, giữ các phản hồi RSVP và tải ảnh bìa PNG từ quà đã phát hành. Với thiệp cũ thiếu thông tin liên kết đồng hồ, chủ quà chọn đồng hồ đi theo lịch mới.
- Dùng mã cảnh ổn định khi điều hướng giữa các cảnh tương tác. Đồng bộ thư viện Canvas giữa các cấu hình lưu trữ và khôi phục bản xem trước sau khi dựng lại giao diện.
- Identity bảo vệ Admin cuối cùng và ghi lịch sử đổi quyền trong 90 ngày. Admin có báo cáo tổng hợp hành trình tạo và nhận thiệp với thời hạn lưu sự kiện 30 ngày.

## Released - Hero phong bì, menu Khám phá và màn bắt đầu thiết kế (2026-11-29)

- Hero trang chủ là phong bì: chạm để mở và xem lá thư mẫu, kéo ngang để xoay hoặc đổi phong bì. Chạm vào lá thư để mở Preview.
- Menu Khám phá ở header có lối tắt theo dịp, tất cả mẫu và tự thiết kế thiệp.
- Màn bắt đầu thiết kế giải thích từng cách bắt đầu. Preview trong Creator có chế độ Thiết kế/Người nhận và danh sách lớp trong thiệp.
- Cập nhật hai test kiểm tra test trình duyệt Hero theo bố cục phong bì.

## Released - PR #35 CI regression compatibility (2026-11-29)

- Verify the complete curated MySQL catalog by template ID instead of the obsolete 22-card count.
- Include the popup-card insertion in the 326-element browser regression while retaining the original 100-element check.
- Select synthetic interaction scenes by ID in both preview and every public keyboard/touch navigation step so newly added blocks cannot shift regression targets.
- Sample the running cap-turn animation at a fixed timeline position instead of a timing-sensitive 480ms pose.

## Released - PR #35 merge compatibility (2026-11-29)

- Preserve restored interactive and correspondence templates alongside the current stationery upgrades, 3D opening flow and sender controls.
- Keep client build revision checks, Three.js licensing, localized copy and screen-fit previews together after merging main.

## Released - Thư mẫu tương tác và hành trình trang chủ (2026-11-29)

- Mục "Cách hoạt động" có thư mẫu cho chọn màu và nhập lời chúc, xem trước ngay trên trang. Các bước dùng biểu tượng thay cho số thứ tự.
- Hành trình trang chủ thêm thanh tiến độ, phong bì và nơ hộp quà. Phần điều hướng bước gọn hơn.
- Mũi tên dãy mẫu thiệp dùng biểu tượng Material Icons (Apache 2.0), giấy phép đi kèm ở `web/assets/material-icons-LICENSE.txt`.

## Released - FAQ trang chủ và bộ lọc Catalog dạng thanh bên (2026-11-29)

- FAQ trở thành một mục riêng ở cuối trang chủ, không còn nằm trong footer. Footer giống nhau trên mọi trang.
- Hero tự chuyển mẫu bằng một đồng hồ ẩn, bỏ hàng nút chọn mẫu bên dưới.
- Bộ lọc Catalog chia thành các nhóm thu gọn được trong thanh bên, có nút ẩn hoặc hiện bộ lọc.

## Released - Sửa deploy Railway thiếu Lottie (2026-11-29)

- Railway bỏ sót `web/js/vendor/lottie-light.mjs` khi upload vì `.gitignore` chặn cả thư mục vendor, làm build production lỗi. Giờ chỉ chặn file vendor do build sinh ra.
- Thêm test báo lỗi khi có file đã commit mà vẫn bị `.gitignore` chặn.

## Released - Thông số kiểu chữ header (2026-11-29)

- Điều hướng desktop dùng Be Vietnam Pro 15 px, độ đậm 500 và 600 khi đang chọn. Hàng header cao tối thiểu 72 px.
- Nút và bộ chọn VI/EN dùng 14 px. Mục trong menu tài khoản dùng 15 px và giữ vùng chạm tối thiểu 44 px.

## Released - Gọn điều khiển trang chủ (2026-11-29)

- Bỏ nút tắt hiệu ứng lễ và nút tạm dừng chuyển mẫu. Hiệu ứng lễ và tự chuyển tuân theo tùy chọn giảm chuyển động của thiết bị.

## Released - Header và dãy mẫu thiệp trang chủ (2026-11-29)

- Đồng nhất cỡ chữ điều hướng, tăng độ rõ của tên và vai trò trong menu tài khoản.
- Thay hàng nút theo dịp bằng hai mũi tên chuyển mẫu và giữ cơ chế tự chạy của dãy thiệp.

## Released - Dùng chung bộ đổi ngôn ngữ ở header (2026-11-29)

- Một bộ chọn VI/EN cho toàn website trên desktop và điện thoại. Canvas Editor và trình xem thiệp Canvas dùng header gọn.
- Gỡ các bộ chọn lặp trong menu, cửa sổ xem trước, trình chỉnh thiệp và hộp thoại.

## Released - Chỉnh cảnh mở 3D trong Canvas Editor (2026-11-29)

- Chọn mô hình, bảng màu, bề mặt, góc xoay và hạt sáng ngay trong editor. Cho kéo xoay, xem thử và hoàn tác cài đặt.
- Lưu tùy chọn cùng bản nháp và dùng lại trong link nhận. Bề mặt thiệp 3D lấy nội dung từ cảnh được mở.

## Released - Mở thiệp bằng Three.js (2026-11-29)

- Thêm bốn mô hình mở thiệp cho 14 Originals theo dịp, sử dụng minh họa của từng mẫu trong cảnh 3D.
- Dùng chung hiệu ứng trong bản xem trước và link nhận. Phong thư 3D dùng màu giấy, loại nắp, dấu niêm và nền do người gửi chọn.
- Tải Three.js theo thao tác mở thiệp. Hỗ trợ giảm chuyển động và mở theo giao diện tiêu chuẩn trên thiết bị thiếu WebGL2.

## Released - Bàn viết thiệp dành cho Sender (2026-11-29)

- Thêm ba bước Lời nhắn, Gói thiệp và Xem và gửi cho luồng tạo nhanh từ mẫu.
- Cho xem trực tiếp phong thư, dấu niêm, chất giấy và nền. Phong thư dùng tên người nhận và lưu trong cùng bản nháp.
- Người nhận có thể mở phong thư hoặc xem thiệp ngay. Bản xem trước dùng cùng cách trình bày với link đã gửi.

## Released - Thiệp minh họa Momevia Originals (2026-11-29)

- Thiết kế lại 14 mẫu Giáng sinh, Sinh nhật, Tốt nghiệp và Đám cưới bằng minh họa vector riêng, gồm bìa, bản thu nhỏ, giấy mời và khung ảnh.
- Bổ sung chuyển động lật thiệp và lời dẫn VI/EN. Giữ mã mẫu, luồng tương tác, RSVP và hồi đáp.
- Cập nhật định nghĩa hệ thống có nội dung trùng bản cũ trong thư viện MySQL và lưu lịch sử revision.

## Released - Phong bì lớn và sticker ló đầu (2026-11-29)

- Làm gọn hai thiệp một trang, đưa phong bì lên làm trọng tâm. Bốn sticker giấy cắt thay nhãn ngoài, phần dưới nằm sau mép phong bì. Tên và nội dung hiện khi mở popup.

## Released - Phong bì giấy gấp cho hai mẫu một trang (2026-11-29)

- Giữ nguyên mặt trước khi nắp mở. Bốn hình minh họa ngắn gọn nhô lên từ bên trong, mỗi hình mở một nội dung riêng.
- Canvas cho đổi kiểu phong bì, màu nhấn, hình từng ngăn và nhịp mở. Giao diện thấp thu cụm hình theo không gian còn lại, popup giữ nguyên cụm ký tự khi chia trang.

## Released - Đồng bộ giao diện và khôi phục bản xem thử (2026-11-29)

- Tải lại đúng mẫu đang chọn khi tab cũ không tải được tài nguyên của trình xem và máy chủ đã phục vụ bản dựng mới. Lỗi dữ liệu mẫu tiếp tục thử lại như trước.
- Bản dev chuyển sang bản dựng tương thích khi build hoàn tất. Gói Hostinger trả 404 đúng cho tệp giao diện bị thiếu.
- Toàn bộ bản xem thử hiển thị vừa màn hình, kể cả mẫu có bố cục đã lưu ở chế độ đọc cuộn.
- Bản dùng kho JSON có thể đọc chung một thư viện Canvas MySQL. Cấu hình này giữ riêng tài khoản, nháp và quà của từng môi trường.

## Released - Vừa màn hình và thiệp popup một trang (2026-11-29)

- Thêm chế độ Vừa màn hình, giữ bố cục trong khung và phân trang phần chữ dài. Mẫu hệ thống mới bắt đầu với lựa chọn này.
- Thêm phần tử Phong bì bốn ngăn trong Canvas. Popup có hỗ trợ bàn phím, chia trang, giảm chuyển động và quà bật mí.
- Thêm hai mẫu miễn phí Dạ tiệc sau rèm và Bưu tiệc hoa giấy.

## Released - Khôi phục ba mẫu có sẵn (2026-11-29)

- Thêm các bố cục còn thiếu của Lời mời bên hiên, Cuộn phim ngày ấy và Bản đồ ngày ra trường cho kho Canvas đã có dữ liệu. Ba mẫu miễn phí xuất hiện lại trong danh mục, theo trạng thái Catalog và Canvas hiện có.
- Giữ cỡ chữ trên điện thoại, để nút điều hướng ở chân thiệp và dùng chuyển cảnh giấy. Cuộn phim có hiệu ứng chuyển ảnh, ảnh vẫn là trường tùy chọn.

## Released - Rà soát thư viện và thêm hai mẫu (2026-11-29)

- Thêm hai mẫu Canvas miễn phí Mật mã đom đóm và Bưu kiện gửi ngày mai, với bìa gốc, hiệu ứng mở và hồi đáp.
- Áp dụng cách đọc giữ cỡ chữ cho 47 mẫu hệ thống đã đo trên màn hình hẹp. Những mẫu cũ chưa có chuyển động mở hoặc chuyển trang được bổ sung hiệu ứng chọn được trong Canvas.
- Cải thiện bản xem thử của mẫu Creator và vùng bấm ngày trên lịch. Các bản đã phát hành tiếp tục dùng trạng thái bố cục đã lưu.

## Released - Năm mẫu thiệp tương tác miễn phí (2026-11-29)

- Thêm Hồ sơ đêm tốt nghiệp, Ga hẹn bạn cũ, Bưu thiếp hai mùa, Vườn ép trong thư và Vé vào mây cho thư viện. Nội dung Việt–Anh và các lớp Canvas có thể chỉnh sửa.
- Dùng ảnh minh họa gốc cho bìa, phong bì có nếp gấp vật lý và hoạt ảnh hộp quà có sẵn. Ba mẫu mời đặt đường dẫn RSVP ngay trong thông tin cuộc hẹn.
- Thêm các mẫu mới vào kho có sẵn theo ID ổn định và giữ các phiên bản Admin đã lưu. Giá mặc định của năm mẫu là 0 đồng.

## Released - Giải conflict PR #34 (2026-11-29)

- Hợp 45 mẫu hiện có với năm mẫu Drive mới, giữ Garden Tea nâng cấp và reader/Canvas có phiên bản; danh mục quảng bá 16 Originals cùng sáu mẫu Drive/Garden Tea.
- Giữ auth/consent, hiệu ứng Signature/Christmas, fit một trang, thư viện và hồi quy từ main; bảo toàn giá, source, quyền và snapshot. Video/dữ liệu QA vẫn local.
- Giải conflict bằng merge main vào nhánh PR, không merge PR vào main hoặc deploy.
- Đồng bộ kiểm MySQL HTTP/API với danh mục 16 Originals cộng sáu mẫu Drive/Garden Tea; giữ vòng tạo đủ 50 ID và toàn bộ kiểm giá/quyền/receipt/media.

## Released - Giấy gấp, Polaroid, vé cào và vé xé (2026-11-28)

- Thêm kiểu Canvas tactile-v2 có độ sâu 0–16: thư có nếp mở, Polaroid xếp lớp/đổi thẻ, foil cào và cuống vé lật/xé. Chữ/ảnh/màu vẫn chỉnh được; chữ dài đọc đủ, chú thích album có dialog riêng, vé SVG không cắt mất trường dài.
- Tích hợp đúng các cảnh đang dùng bốn loại thành phần trong sáu mẫu; giữ reader của nháp/quà cũ. Nhịp hữu hạn, reset/rapid, reduced/off và hủy khi rời theo cơ chế chung.
- Thêm scope rollout 10 hàng có baseline/CAS/rollback; scope Drive 19 hàng cũ giữ nguyên. QA, video và dữ liệu thử chỉ ở local; chưa merge/deploy.

## Released - Máy ảnh, mũ và lịch có chiều sâu (2026-11-28)

- Thêm lựa chọn Canvas dimensional-v2 cho ba card: máy ảnh có thân/ống kính nổi và feed ảnh theo nhịp; mũ xoay lộ mặt dưới, tua lệch pha và hạ dưới vùng tiêu đề; lịch có lớp giấy/khoen, sticker hai mặt và marker ngày thật.
- Chỉnh được độ sâu/nhịp, depth 0 và motion-off/reduced. Zoom chỉ bật sau lượt in hiện hành; reset/in lại nhanh không nhận callback cũ. Các bản minh họa và style không dùng enum giữ nguyên.
- Rà sáu mẫu, kiểm geometry/media/date/serialization và reader cũ; video/dữ liệu QA giữ local, chưa merge/deploy.

## Released - Nắp phong bì có bản lề và bằng cuộn giấy (2026-11-28)

- Thêm lựa chọn Canvas physical-v2: phong bì có mặt cắt, nắp hai mặt/cạnh xoay quanh nếp gấp; thư nằm sau túi rồi trượt ra. Giữ reader minh họa/relief đã lưu.
- Bằng dùng trụ và vòng giấy, bỏ cảm giác chốt gỗ; nơ rời trước, cuộn lăn khi giấy trải. Chữ vẫn sửa được, nội dung dài đọc đủ, vùng nút cố định.
- Kiểm lưu/nhân bản/0/tắt, 3D giữa nhịp, reset/replay, reduced/off/abort và tương thích snapshot. Video/dữ liệu QA chỉ local, chưa merge/deploy.

## Released - Chiều sâu giấy và nhịp mở phong bì/bằng (2026-11-28)

- Thêm tùy chọn Canvas cho chiều sâu giấy 0–16 ở phong bì Source và bằng Studio: gradient mặt/cuộn, bóng mép và phối cảnh nhẹ; giữ chữ thật và vùng bấm cố định.
- Dấu sáp hoặc nơ rời trước, giấy mở sau rồi hạ ổn định để đọc. Có bật/tắt, depth 0, reset/replay và reduced/off; hủy lead/tail khi rời cảnh. Tài liệu cũ thiếu thuộc tính giữ nguyên kiểu đã lưu.
- Giữ nguồn/giấy phép, ID, dữ liệu và quyền. Thêm kiểm tương thích, serialize, SVG và browser; video và dữ liệu QA chỉ lưu local. Chưa merge/deploy.

## Released - Phong bì, bằng, mũ và ảnh in rõ hơn (2026-11-28)

- Thêm kiểu Canvas có phiên bản cho phong bì mở bằng nguồn vector/timeline đồng bộ, giấy cuộn/tháo nơ và mũ có tua bay rồi hạ còn hiện. Chữ, màu, ảnh và nhịp sửa được; giữ reader của nháp/quà cũ.
- Camera giữ thân/khe native, cho xem lớn ảnh đã in bằng chạm hoặc bàn phím; Escape trả focus, rời cảnh đóng ảnh. Tái sử dụng dialog album và kiểm hồi quy.
- Rà 54 cảnh của sáu mẫu, làm rõ chấm chương trình trên nền tối và giảm độ đậm đường kẻ. Thêm kiểm vị trí nút, reset, off/reduced, cleanup và chữ dài; lưu nguồn/giấy phép và kiểm hash. Video/dữ liệu QA chỉ ở local, chưa merge/deploy.

## Released - Hộp nguồn đồng bộ và vật thể chuyển động mềm hơn (2026-11-28)

- Thay hộp mới bằng trọn bộ vector/timeline Gift Box Opening của Goodeisgn; bìa xuất từ cùng animation, màu chỉnh được, chiều sâu 2.5D nhẹ có thể chỉnh/tắt. Đóng gói player SVG light local theo giấy phép, chỉ tải khi tương tác; có fallback và hủy khi rời cảnh. Giữ reader hộp v4 cũ.
- Thêm kiểu crafted cho các khối Drive trong Canvas: máy ảnh có khe in gắn thân và ảnh trượt trong vùng cố định; lịch có gáy/mép giấy; bằng cuộn, mũ, dấu, băng keo và cuống vé có phản hồi phù hợp vật liệu. Giữ ảnh cá nhân, dữ liệu sự kiện, RSVP/reply và các ID/quyền.
- Rà sáu mẫu, thêm kiểm geometry/chạm đôi/độ nổi/giảm chuyển động/hủy player và bảo toàn snapshot. Các kiểu mới chỉ dùng khi tạo/chọn rõ ràng; video và dữ liệu QA giữ local.
- Sửa nhóm thông/thẻ Santa bằng nhánh vector CC0, thẻ có lỗ và dây; tách lá/quả khỏi chữ. Giữ nhóm và bản sao độc lập, tối ưu contour để không vượt budget. Chỉ thông đung đưa, giấy/chữ không dịch theo.

## Released - Vật thể Canvas và hộp có chiều sâu (2026-11-28)

- Rà lại sáu mẫu và dùng tài nguyên sẵn có trong Canvas cho phong bì giấy, dấu sáp, nơ satin, camera và mũ/bằng. Những thành phần giấy/lịch/vé phù hợp dạng phẳng được giữ đúng vai trò.
- Thêm biến thể hộp có các mặt ngoài, lòng hộp, đáy, hai mặt nắp và bản lề 3D; thiệp nằm sau thành hộp khi đóng và trượt lên sau khi nắp mở. Loại phương án cắt ảnh hộp đóng gây dải trắng xuyên thân. Biến thể ảnh thử cũ chỉ mở ảnh/thư, không tiếp tục tách nắp giả.
- Các kiểu mới chỉnh được màu, chữ thiệp/dấu, nhịp và ảnh trang trí trong Canvas. Chèn/đổi kiểu nhập hình qua cơ chế asset sở hữu hiện hành, giữ tham chiếu ảnh cá nhân đã có và không ghi đè sửa đổi đồng thời.
- Tham chiếu hình trong vật thể đi qua cùng validator, clone, public projection, owner/invite/revoke và snapshot pins; không thêm kiểu lưu trữ hay URL ảnh tùy ý. Kiểu v1/v2 và các ID/giá/quyền cũ giữ nguyên.
- Thêm hồi quy so sánh ảnh để phát hiện thiệp lộ qua thành hộp lúc đóng và xác nhận thiệp xuất hiện sau khi mở. Video và dữ liệu QA tiếp tục chỉ lưu local.

## Released - Trang thiệp vừa màn hình và màu rõ hơn (2026-11-28)

- Sửa player Canvas dùng chung theo cả chiều rộng/cao và chiều cao thực của thanh điều khiển, áp dụng cho mẫu cũ, mới và tài liệu tạo sau này. Nội dung được đo/co thực, footer nằm trong viewport; bỏ thanh cuộn nội dung cảnh, không cắt phần tràn.
- Thêm phần đọc tiếp cho lời nhắn dài, giữ đầy đủ chữ/khoảng trắng/dấu và trạng thái tương tác; không sửa scene/binding/snapshot đã lưu. Đổi ngôn ngữ và chuyển phần dừng typewriter cũ.
- Sáu mẫu mới tạo có nền đậm xen vùng đọc sáng, màu nhấn rõ hơn, sticker Canvas có thể sửa/xóa và chuyển động giới hạn. Thu gọn khoảng trống ở thông tin sự kiện và tăng tương phản của nút chữ trên nền tối.
- Thêm hồi quy trình duyệt cho mọi cảnh của thư viện và Canvas tùy biến dọc/ngang, kiểm cả tràn viewport và mất chữ. Video/dữ liệu QA tiếp tục chỉ lưu local.

## Released - Video local và hoàn thiện tương tác Drive (2026-11-28)

- Thêm khối video WebM chọn được trong Canvas khi bật QA local JSON: tải/thay/gỡ, nhân bản, lưu và mở lại; tệp bất biến có chủ sở hữu, snapshot pins, invite/revoke và đọc Range để tua. Không lưu video vào Git, public assets, MySQL hoặc profile production.
- Thêm biến thể mềm opt-in cho chín tương tác Drive, hộp quà/phong bì, thư gấp, album, vé cào và RSVP; chỉnh được bo góc, nhịp chuyển động, màu chữ/nhấn/chi tiết. Bản đã lưu kiểu cũ giữ nguyên.
- Làm nơ, khung ảnh, lưới lịch, cuống vé và mũ sống động hơn; có nút thử lại tương tác, vẫn giữ tên trên vé và dữ liệu media. Nối reaction đã chọn trong Canvas vào thao tác của khối Drive; sửa/tắt reaction được lưu và phản ánh khi xem.
- Phối các sắc độ theo từng cảnh, dùng lại chuyển trang T07/T08, E02, giấy cotton, bóng giấy và chuyển động ảnh đã có trong thư viện; chuyển động dừng theo vòng đời cảnh và chế độ giảm chuyển động.
- Các mẫu mới tạo có video tùy chọn, bỏ trống thì thu gọn. Các quà QA bản trước được giữ để đối chiếu; không push, merge, deploy hoặc sửa cơ sở dữ liệu phục vụ.

## Released - Bộ sáu thiệp Drive, local QA (2026-11-28)

- Thêm Secret Santa, Midnight Soirée, Graduation Countdown, Graduation Mixtape và The Last Chapter V2 bằng tài liệu Canvas VI/EN; nâng Garden Tea với âm thanh tùy chọn, giữ ID hiện có.
- Thêm 13 mục Canvas tái dùng: lịch bóc ngày theo múi giờ, máy ảnh thay ảnh, lấy nét, học bạ, bằng tháo nơ, quiz bốn đáp án/câu hỏi độc lập, thư bóc, vé SVG, tung mũ, hai kiểu mở thiệp, đĩa theo nhạc và cụm nhánh thông. Tìm thư viện được bằng ID, tên VI/EN và từ khóa.
- RSVP có kiểu giấy tùy chọn; lời hồi đáp có kiểu gấp sau khi máy chủ xác nhận. Preview mô phỏng, gửi lỗi giữ chữ; các biểu mẫu Canvas chủ động thay thế biểu mẫu ngoài để tránh trùng. Kiểu cũ vẫn là mặc định.
- Nhạc chỉ phát sau thao tác, đĩa (kể cả khi chèn độc lập) chỉ quay lúc thực phát, dừng âm thanh khi rời cảnh của các mẫu thuộc phạm vi; tôn trọng tắt/giảm chuyển động, có đường chạm và bàn phím thay cử chỉ.
- Có gói thư viện theo ID/fingerprint/revision, retry và rollback; kiểm JSON và MySQL QA cô lập, giữ Admin edits, nháp và snapshot. Giá 0 của năm ID mới chỉ là fixture local; chưa push, merge, deploy hoặc ghi DB phục vụ. Video tùy chọn còn thiếu hợp đồng asset/quyền và chưa hoàn thành.
## Released - PR #33 browser CI compatibility (2026-11-28)

- Align the Auth browser regression with the shared 12px control radius while retaining responsive layout, validation, consent and OAuth checks.
- Run card viewport regressions with Playwright Chromium by default, honoring BROWSER_CHANNEL when explicitly selected.

## Released - PR #33 merge compatibility (2026-11-28)

- Preserve Garden Tea and responsive Canvas playback alongside the current Auth, festival UI and 16 Originals.
- Regenerate localized covers from the merged documents and fit the new layered Originals to Catalog and seasonal cover viewports.
- Keep the 16-item public library while verifying all 45 templates through direct links.

## Released - Auth V5.2B Acceptance & Schema Verification (2026-11-28)

- Bổ sung audit metadata chỉ đọc cho migration 020; pin checksum migration và chặn nghiệm thu nếu cấu trúc session không khớp.
- Mở rộng MySQL QA hiện có để kiểm tra phiên legacy, thu hồi từng phiên và đổi mật khẩu cạnh tranh qua hai kết nối; ghi rõ điều kiện nghiệm thu Auth.

## Released - Auth V5.2A Production Preflight (2026-11-28)

- Kiểm tra cặp credential OAuth/email relay và callback cùng public origin; thêm chế độ nghiệm thu đầy đủ --auth-ready, không in secret.
- Giữ cookie Secure với HTTPS không phân biệt hoa/thường; chuyển tiếp Sec-Fetch-Site qua Hostinger PHP relay.
- Bổ sung kiểm thử và runbook triển khai; không đổi database, không tự bật strict hoặc gọi provider.

## Released - Auth V5.1B.2 Technical Audit Fix (2026-11-28)

- Đăng ký chính xác cạnh import JSON bản lưu chính sách 2026-11-28.1 trong Technical Audit; giữ kiểm tra tồn tại và từ chối cạnh chưa rà soát.
- Thêm kiểm thử hồi quy, không đổi snapshot, digest, runtime hoặc migration.

## Released - Auth V5.1B.1 Browser Regression Fix (2026-11-28)

- Đồng bộ kiểm thử trình duyệt với bán kính input 13px, validation theo từng trường và nút đăng ký chỉ khóa trong lúc gửi.
- Kiểm tra consent theo phiên bản khi đăng ký email/OAuth, từ chối redirect ngoài provider và thử lại; không thay đổi giao diện hoặc runtime.

## Released - Auth V5.1B (2026-11-28)

- Tách factory Gateway để kiểm thử HTTP trên cổng loopback; giữ nguyên tuyến production/legacy và cấu hình khởi động.
- Nghiệm thu Origin, cookie, cache và các thao tác ghi Auth qua Gateway; dùng chung kịch bản với kiểm thử hai topology hiện có.
- Thêm lệnh test:auth; lỗi upstream 502 không được cache. Không thêm dependency hoặc migration.

## Released - Auth V5.1A Integration & Security (2026-11-28)

- Kiểm tra session trong cùng thao tác ghi credential; khóa user và session theo thứ tự chung với thu hồi phiên.
- Thêm nghiệm thu HTTP Identity bằng JSON cô lập, kiểm thử transaction MySQL mô phỏng; form đổi mật khẩu không fallback sang GET.
- Không thêm migration, dependency hoặc thay đổi nghiệp vụ consent.

## Released - Auth V4D.3B (2026-11-28)

- Thu hồi riêng từng phiên đã xác minh từ danh sách tài khoản, có xác nhận và làm mới dữ liệu.
- Tham chiếu HMAC ràng buộc với phiên yêu cầu, không trả JWT/JTI; kiểm tra chủ sở hữu, credential version và khóa MySQL.
- Giữ phiên hiện tại, chức năng thu hồi mọi phiên khác và migration 020; không thêm schema hoặc dependency.

## Released - Auth V4D.3A (2026-11-28)

- Thêm danh sách phiên đăng nhập đã xác minh theo credential version; phiên cũ chưa có metadata không được suy đoán.
- Thêm migration 020, API chỉ đọc, trang tài khoản VI/EN; không trả JWT/JTI, IP hoặc thiết bị.

## Released - Auth V4D.2B (2026-11-28)

- Đổi mật khẩu local từ Privacy Center, kiểm tra mật khẩu hiện tại và xác nhận đăng xuất mọi phiên.
- Kiểm tra lại phiên, hash và credential version trước khi cập nhật; xóa challenge cũ và không cấp JWT mới.
- Bổ sung kiểm thử hồi quy và nội dung VI/EN.

## Released - Auth V4D.2A (2026-11-28)

- Xác thực OTP trước khi chạy scrypt; kiểm tra lại challenge, thời hạn và phiên bản credential trong mutate trước khi ghi mật khẩu.
- Từ chối challenge hoặc password hash sai cấu trúc, giữ giới hạn lượt thử và luồng xác minh email.
- Bổ sung kiểm thử hồi quy đồng thời, mã hết hạn và lỗi băm mật khẩu.

## Released - Auth V4D.1 (2026-11-28)

- Thêm thao tác đăng xuất các phiên khác từ Privacy Center, xác nhận rõ ràng, giữ phiên hiện tại.
- Kiểm tra session phía server, giới hạn tần suất và khóa hàng MySQL; không trả token hoặc định danh phiên về client.

## Released - Auth V4C.3B (2026-11-28)

- Bổ sung lịch sử xác nhận chính sách và xác nhận tự nguyện theo phiên bản, ngôn ngữ và digest; giữ nguyên bằng chứng đăng ký.
- Dùng thao tác mutate có transaction trên MySQL để chống ghi trùng; không tự thực thi thu hồi hoặc bắt buộc xác nhận lại để đăng nhập.
- Hiển thị cảnh báo dự thảo, lịch sử cá nhân và trạng thái phiên bản trong Privacy Center, hỗ trợ VI/EN.

## Released - Auth V4C.3A (2026-11-28)

- Tiếp nhận yêu cầu thu hồi qua Support Ticket gắn với session; hiển thị lịch sử và tiến độ xử lý riêng của tài khoản.
- Không tự thu hồi consent, xóa tài khoản hoặc thiệp; giữ nguyên bằng chứng đăng ký.

## Released - Auth V4C.2 (2026-11-28)

- Thêm trang quyền riêng tư trong menu tài khoản, đọc bằng chứng consent của session hiện tại và bản lưu chính sách đúng ngôn ngữ.
- Phân biệt lỗi tải, thiếu bằng chứng và trạng thái đối chiếu digest; không tự xác nhận hoặc thu hồi consent.
- Hỗ trợ VI/EN, responsive và hủy request khi rời trang.

## Released - Auth V4C.1 (2026-11-28)

- Lưu bản chụp chính sách đăng ký VI/EN theo phiên bản và SHA-256 cùng bằng chứng đồng ý mới.
- Bổ sung API đọc bằng chứng của chính tài khoản và đọc nội dung chính sách theo phiên bản; không tự gán consent cũ.
- Hiển thị phiên bản trên trang chính sách, giữ cảnh báo dự thảo; bổ sung kiểm thử hồi quy.

## Released - Auth V4B (2026-11-28)

- Xác thực consent phía server trước khi bắt đầu OAuth đăng ký Google/Zalo; lưu bằng chứng cùng tài khoản mới.
- Cookie state/PKCE có chữ ký, thời hạn server và ràng buộc provider; Google bổ sung PKCE S256.
- Giữ đăng nhập và khôi phục tài khoản đã liên kết; chuyển người dùng OAuth mới đến đăng ký nếu chưa đồng ý.
- Giữ nhãn provider ngắn và giao diện VI/EN; không thêm migration hoặc dependency.

## Released - Auth Provider Labels (2026-11-28)

- Rút gọn nhãn nút OAuth thành Google và Zalo trên cả Login/Register; giữ nguyên nhãn trợ năng, trạng thái và luồng xác thực.

## Released - Auth Password UX (2026-11-28)

- Rút gọn checklist mật khẩu: tối thiểu 8 ký tự, ít nhất một chữ hoa A–Z và một chữ số; giữ giới hạn kỹ thuật 128 ký tự.
- Đồng bộ kiểm tra mật khẩu mới ở client/server và đặt lại mật khẩu; không áp quy tắc mới cho đăng nhập tài khoản cũ.
- Bỏ thông báo tổng quát khi form đăng ký có lỗi tại từng trường; giữ thông báo lỗi API và cơ chế khóa gửi lặp.

## Released - Auth Experience V3 (2026-11-28)

- Aside đăng nhập và đăng ký dùng artwork vector và nội dung VI/EN riêng.
- Form đăng ký luôn cho phép nhấn gửi khi chưa xử lý API; kiểm tra từng trường, hai checkbox và khóa gửi lặp trong thời gian chờ.
- Giữ nguyên API và luồng đăng nhập; chưa thay đổi lưu bằng chứng consent phía server.

## Released - Auth V4A (2026-11-28)

- Kiểm tra consent và phiên bản chính sách tại API đăng ký email; lưu bằng chứng cùng bản ghi tài khoản, không trả qua API công khai.
- Cập nhật client và fixture kiểm thử; giữ nguyên đăng nhập và OAuth hiện tại. Không tự ghi nhận đồng ý cho tài khoản cũ.
- Cần triển khai frontend/backend đồng bộ; OAuth consent xử lý trong giai đoạn riêng.

## Released - Đồng bộ Auth UI trên source hiện tại (2026-11-28)

- Thống nhất bố cục, typography, input, icon, OAuth và khối chuyển trang Login/Register; giữ màu theo mùa và artwork hiện tại.
- Giữ nguyên hai checkbox đồng ý, trạng thái provider và nghiệp vụ xác thực; phân biệt nút chưa đủ điều kiện và đang gửi yêu cầu.
- Bổ sung kiểm thử hồi quy giao diện và cache version mới.

## Released - Giao diện xác thực (2026-11-28)

- Làm lại bố cục đăng nhập và đăng ký với form sáng, vùng bấm dễ thao tác và bảng màu Giáng sinh theo lịch chung.
- Hiển thị yêu cầu mật khẩu khi nhập, đưa focus về ô xác nhận khi không khớp và phản hồi trạng thái gửi form bằng VI/EN.
- Dùng chung bố cục hai cột trên desktop cho đăng nhập và đăng ký. Giữ form đăng ký một cột, ô nhập bo tròn, hai ô xác nhận điều khoản và quyền riêng tư, cùng Google/Zalo theo cấu hình xác thực. Cập nhật gợi ý email và mật khẩu ở cả hai ngôn ngữ.

## Released - Giao diện mùa lễ (2026-11-28)

- Thêm theme theo lịch, tuyết nhiều lớp, đèn header, đếm ngược và lối vào kho thiệp Giáng sinh.
- Thêm cây thông tương tác, lịch Advent 24 ô và xe trượt tuyết trên desktop.
- Mở hộp 3D và nhạc bật theo yêu cầu trên thiệp Giáng sinh. Giữ quyền truy cập, dữ liệu thiệp và bản nháp.
- Tải hiệu ứng khi cần, giảm mật độ trên điện thoại, lưu lựa chọn tắt hiệu ứng và hỗ trợ reduced motion.

## Released - Fabric Studio trên Hostinger và số cảnh Catalog (2026-11-28)

- Hostinger trả .mjs là text/plain; kèm nosniff, trình duyệt chặn Fabric Studio và bộ đọc Excel danh sách người nhận. Thêm AddType text/javascript .mjs vào .htaccess.
- Catalog tính số cảnh và hiệu ứng của 16 Originals theo thiết kế hiện tại, không dùng giá trị cũ còn lưu trong MySQL (mẫu có nhánh hiển thị 6 cảnh).
- Sửa lỗi kiểm tra mã (no-undef) trong scripts/build/originals-console.mjs làm CI của hai commit trước thất bại.
- Thêm test cho kiểu MIME .mjs trên Hostinger và số cảnh Catalog.
- Đưa railpack.json vào gói phát hành để test trong bản đóng gói tìm thấy cấu hình font.

## Released - Sửa font ảnh bìa trên Railway (2026-11-28)

- Thêm railpack.json cài fontconfig và fonts-dejavu-core khi deploy: ảnh bìa Catalog do server vẽ bằng sharp không còn hiện chữ thành ô vuông.
- Giữ các gói hệ thống mặc định của Railpack bằng mục "..." trong deploy.aptPackages, chỉ thêm hai gói font.
- Thêm test giữ cấu hình font; đã tái hiện lỗi và xác nhận cách sửa trong container node:24-bookworm-slim.

## Released - 16 thiệp kể chuyện theo góc nhìn người nhận (2026-11-28)

- Dựng lại 16 Originals: mỗi mẫu có bìa tối với một trong sáu cơ chế mở 3D (hộp quà, dấu sáp, cửa đôi, máy ảnh in ảnh, bóc lịch, ống kính), tương tác riêng và lời kết gắn với câu chuyện.
- Ba mẫu có hai nhánh do người nhận chọn; thiệp mời có vé sự kiện và đồng hồ đếm ngược tự lấy ngày giờ của thiệp mời.
- Thư viện và trang chủ chỉ liệt kê 16 Originals và mẫu Creator; mẫu hệ thống cũ vẫn mở, tạo và xuất bản được qua link trực tiếp.
- Nút trong thiệp tự chọn màu chữ đọc được theo nền; bỏ chữ "(minh họa)" trên bản xem thử; ẩn chữ alt khi ảnh bìa đang tải.
- Nội dung VI/EN cùng khóa, cùng bố cục (scripts/build/originals-copy.mjs); cập nhật báo cáo docs/danh-gia-ma-nguon.md.
- Dữ liệu demo lấy mẫu trả phí qua link trực tiếp khi Thư viện không còn mẫu trả phí (sửa CI demo:web --prepare).
- Lưu ý: cả 16 mẫu hiện miễn phí; cần quyết định mẫu Premium. Thư viện MySQL production cần áp dụng đề xuất originals-update để thấy thiết kế mới.

## Released - Rà thư viện và chốt WIP (2026-11-28)

- Đồng bộ token/UI và xử lý nhãn nút Studio EN ở 391–700 px theo kích thước nội dung; giữ bố cục cột trên màn hình nhỏ.
- Đưa fit một trang và đọc lời nhắn dài theo phần vào viewer dùng chung của 45 mẫu; giữ source/ID/dữ liệu và 16 mẫu mới từ main.
- Rà 45 mẫu, 1.393 unit tests, Canvas browser, UI regression và Garden Tea MySQL QA cô lập; sửa fixture thư viện còn thiếu Garden Tea.
- Sinh lại bìa VI/EN từ tài liệu hiện hành; video, dữ liệu và bằng chứng QA chỉ giữ local.

## Released - Khắc phục browser CI (2026-11-28)

- Thu gọn khoảng cách giữa bộ mẫu và phần hành trình trên desktop, giữ kiểm tra giới hạn khoảng trắng hiện có.
- Đồng bộ kỳ vọng Catalog/MySQL với bộ 16 Originals và kiểm tra carousel quay vòng đủ 16 mẫu.

## Released - UI theo mùa và bộ 16 thiệp (2026-11-27)

- Làm lại hero, chữ, màu và chuyển động CSS 3D; dùng cùng bố cục VI/EN.
- Thêm chiến dịch Giáng sinh, năm mới, đoàn viên, có tắt hiệu ứng và hỗ trợ giảm chuyển động/tiết kiệm dữ liệu.
- Thiết kế lại 16 Originals với lời dẫn riêng, 4 cảnh nối tiếp, đường bỏ qua hiệu ứng và ảnh cover phù hợp Catalog.
- Ưu tiên 16 mẫu hệ thống, giữ nguyên giá, quyền, nháp và quà đã phát hành.
- Bổ sung nguồn cấu hình và build Hostinger, đề xuất cập nhật thư viện có revision, cùng báo cáo kỹ thuật/nghiệp vụ.
- Chưa triển khai lên Hostinger/Railway hoặc áp dụng cập nhật MySQL.

## Released - Signature S5B (2026-11-27)

- Thêm sáu hiệu ứng mở thiệp riêng trên layer Signature, sử dụng nút chạm/bàn phím và lifecycle motion hiện có.
- Giữ rotation, opacity và artwork của Sender; nhận diện qua kind để hoạt động khi nhân bản.
- Bổ sung nhãn VI/EN, giảm chuyển động và hủy animation khi rời cảnh; tiếp tục giữ Catalog QA riêng.

## Released - Signature S5A Local Review (2026-11-27)

- Cho phép xem và tạo nháp sáu mẫu Signature trong Catalog profile demo JSON riêng qua `--signature`; giữ production mặc định tắt.
- Nạp ảnh cover từ Canvas renderer theo quyền đọc Catalog, bổ sung metadata VI/EN và slot sự kiện cho Sender.
- Không chèn mẫu vào seed thương mại hoặc MySQL; chưa khôi phục animation đặc trưng.

## Released - Signature S4 (2026-11-27)

- Tạo sáu Canvas template nghiệm thu nội bộ VI/EN với artwork Signature riêng, bốn cảnh và slot sự kiện, ảnh tùy chọn.
- Bổ sung factory và công cụ xuất JSON/SVG local; chưa kích hoạt Catalog hoặc MySQL seed, chưa triển khai opening riêng.
- Không thêm dependency, migration hoặc ảnh cá nhân.

## Released - Signature S3 (2026-11-27)

- Cho phép đổi màu vector Signature chỉ có nét viền, giữ màu cố định và đường nét khi áp dụng Fabric.
- Giới hạn Inspector của vector Signature ở các thuộc tính có tác dụng; giữ điều khiển hình học và ảnh hiện tại.
- Cho phép sắp xếp ô ảnh tùy chọn chưa tải ảnh trong Fabric Studio, không thay đổi quyền Creator hoặc cho phép xuất ảnh placeholder.
- Bổ sung kiểm thử hồi quy theo 6 concept; không thêm dependency hoặc migration.

## Released - Signature S2 (2026-11-27)

- Đăng ký sáu cụm artwork Signature vào thư viện Elements, hỗ trợ chèn 34 layer độc lập và tìm kiếm VI/EN.
- Bổ sung các mục thiếu trong MySQL theo giao dịch, giữ nguyên chỉnh sửa và trạng thái Admin; không tạo template công khai hoặc migration mới.
- Cập nhật kiểm thử số lượng Elements, giữ nguyên 293 mục cũ.

## Released - Momevia Originals 16 (2026-11-27)

- Thêm 16 mẫu Canvas gốc VI/EN, 4 scene tương tác, artwork SVG và khung ảnh cá nhân hóa; giữ nguyên 28 mẫu cũ.
- Thêm dữ liệu thư viện thiếu theo giao dịch, không ghi đè bản sửa Admin; giá mẫu mới mặc định 0 VND để nghiệm thu.
- Bổ sung đếm ngược, bản đồ và lịch sự kiện theo thông tin công khai đã xác thực; tạm dừng nhạc khi phát bản ghi cá nhân.
- Không thêm dependency hoặc migration.

## Released - Phase 4.6A Auth Aurora (2026-11-27)

- Làm mới bố cục Login/Register tối với artwork 3D tách khỏi nội dung, nút dùng gradient thương hiệu và typography tự xuống dòng.
- Giới hạn animation giới thiệu một lần trên desktop, giữ vùng bấm ổn định, focus rõ ràng và hỗ trợ reduced motion.
- Giữ nguyên OAuth, biểu mẫu, bản dịch VI/EN, tài khoản, phân quyền và dữ liệu; không thêm dependency.

## Released - Phase 4.5H Catalog Acceptance (2026-11-27)

- Bổ sung kiểm thử liên kết renderer, giá mẫu, phân trang, quyền yêu thích Guest/Customer và phiên bản Creator bằng fixture.
- Nghiệm thu Catalog trên sáu cấu hình VI/EN bằng Browser E2E, đối chiếu giá API, bộ lọc, Preview, focus và điều hướng Back; lưu ảnh khi có thư mục artifact.
- Không thay đổi runtime, dữ liệu, dependency hoặc migration.

## Released - Phase 4.5G Catalog Cover Loading (2026-11-27)

- Trì hoãn ảnh bộ sưu tập theo mùa và ảnh Creator trong lưới danh mục/yêu thích bằng bộ tải ảnh theo viewport hiện có.
- Giữ nguyên URL, kích thước ảnh, giá, bản dịch, ảnh Hero và ảnh trang chi tiết; không thêm cache dữ liệu người dùng hoặc dependency.
- Bổ sung kiểm thử markup, chuyển trạng thái tải ảnh và tái sử dụng ảnh khi lọc.

## Released - Phase 4.5F.1 Preview Price Marker (2026-11-27)

- Đổi marker giá Preview để tránh trùng tiền tố với nút mở Preview; giữ nguyên giá và luồng tạo thiệp.
- Bổ sung kiểm thử hồi quy marker, không nới lỏng các kiểm thử Hero hiện có.

## Released - Phase 4.5F Catalog Price Discovery (2026-11-27)

- Phân loại giá mẫu theo số nguyên VND hợp lệ; không coi giá thiếu, rỗng hoặc sai kiểu là miễn phí.
- Hiển thị giá và nhãn trả phí rõ ràng; đồng bộ giá trong Preview khi Hero đổi mẫu, giải thích phạm vi giá và quyền xuất bản bằng VI/EN.
- Giữ tuyến tạo thiệp, quyền sử dụng, thanh toán, dữ liệu và phân trang; không thêm dependency hoặc migration.

## Released - Phase 4.5E Seasonal Collections (2026-11-27)

- Ưu tiên chiến dịch đang diễn ra, mùa sắp tới, sau đó các mùa đã qua; dữ liệu lịch thiếu không làm lỗi danh mục.
- Hiển thị nhãn theo mùa, tên dịp, giá thật và số mẫu; đồng bộ VI/EN, token, responsive, focus và reduced motion.
- Giữ danh sách chính, bộ lọc, quyền sử dụng mẫu và dữ liệu seed; không thêm dependency hoặc migration.

## Released - Phase 4.5D Template Preview Experience (2026-11-27)

- Chuẩn hóa giao diện xem thử theo token, ưu tiên CTA dùng mẫu, trạng thái tải/lỗi rõ ràng và bố cục responsive.
- Giữ ghi chú mô phỏng trong suốt phiên xem; đặt lại trạng thái tải và vị trí cuộn khi mở lại, giữ cơ chế hủy request và dispose player.
- Giữ URL tạo thiệp, phiên bản mẫu, quyền truy cập và runtime hiện có; không thêm dependency hoặc migration.

## Released - Phase 4.5C Catalog Card Motion (2026-11-27)

- Hiệu ứng nghiêng CSS 3D chỉ trên artwork khi dùng chuột, giữ nguyên vị trí nút yêu thích, vùng xem mẫu và metadata.
- Nhãn xem mẫu luôn hiện; tăng vùng chạm yêu thích, giữ focus và tắt chuyển động trên thiết bị cảm ứng hoặc khi giảm chuyển động.
- Đăng ký CSS trong cả gói đầy đủ và gói Catalog; bổ sung kiểm thử hợp đồng và hồi quy trình duyệt. Không thêm dependency hoặc migration.

## Released - Phase 4.5B Catalog Active Filters (2026-11-27)

- Hiển thị điều kiện đang áp dụng, xóa từng chip và giữ các điều kiện còn lại; đồng bộ control, URL, focus và phân trang.
- Dùng nhãn VI/EN và token giao diện hiện có, escape dữ liệu; giữ API, giá, quyền và thuật toán lọc.
- Bổ sung sáu kiểm thử hồi quy, không thêm dependency hoặc migration.

## Released - Phase 4.5A Catalog Layout (2026-11-27)

- Làm mới bố cục Catalog bằng token màu, spacing, radius và elevation hiện có.
- Chuẩn hóa lưới ba, hai và một cột; giữ focus, reduced motion và giao diện VI/EN.
- Giữ renderer, bộ lọc, phân trang, artwork, giá và quyền sử dụng mẫu. Không thêm dependency hoặc migration.
- Bổ sung năm kiểm thử hợp đồng CSS và cập nhật phiên bản stylesheet.

## Released - Phase 4.4H.2 Marketing Performance Gate (2026-11-27)

- Bổ sung nghiệm thu báo cáo local-lab v2 theo ngân sách p75, kiểm tra đủ dữ liệu VI/EN và viewport.
- Phát hiện lỗi JavaScript, tràn ngang và cảnh báo suy giảm so với baseline; không thay đổi runtime hoặc database.
- Bổ sung 13 Unit Test; chưa đo INP và không suy diễn kết quả production từ lab.

## Released - Phase 4.4H.1 Landing Performance (2026-11-27)

- Tạm ẩn Floating CTA khi nhập liệu trên thiết bị cảm ứng.
- Hạn chế đo DOM khi không cần kiểm tra va chạm.
- Bảo toàn Home Construction, Hero Carousel và reduced motion.

## Released - Phase 4.4G.2 Carousel Accessibility (2026-11-27)

- Thêm điều khiển tạm dừng và tiếp tục Hero Carousel trên desktop; giữ chọn mẫu thủ công trên mobile và hỗ trợ bàn phím, VI/EN, reduced motion.
- CTA nổi nhường chỗ cho CTA sau khi mở quà và trong hiệu ứng dựng trang chủ. Giữ cơ chế animation, phân quyền và nghiệp vụ hiện có.
- Cập nhật kiểm thử Hero Carousel và CTA; không thêm dependency hoặc migration.

## Released - Đồng bộ UI và responsive Momevia (2026-11-27)

- Dùng chung bo góc điều khiển 12 px, khối nội dung 20 px, khoảng cách lưới và thang chữ co giãn cho các màn công khai, Studio, Creator, Admin, form và hộp thoại. Gói CSS rút gọn của Catalog cũng nhận quy chuẩn này.
- Trình xem mẫu và thiệp đã chia sẻ dùng chung cách co giãn chữ theo vai trò; khung thiệp tính cả không gian điều khiển phía ngoài. Nút Canvas có thuộc tính bo góc có thể sửa và được kiểm tra/lưu cùng tài liệu.
- Giữ khung ổn định cho cả các mẫu đã có trước; nội dung dài cuộn trong thân thiệp. Album chưa có ảnh dùng lời nhắn phù hợp cho người nhận, chữ co giãn và ẩn điều hướng khi chỉ có một trang.
- Thu gọn RSVP, tự đổi giữa một và hai cột theo khung thực tế, giữ ô nhập dễ đọc và giảm khoảng trống/trang trí thừa. Tên mẫu trong xem trước nhất quán với phần nội dung đã cá nhân hóa.
- Thêm hai hiệu ứng Canvas: Trượt giấy dịu và Lật giấy mềm. Chuyển tiếp/quay lại có hướng tương ứng; hàng điều hướng cố định và khung đứng yên, giữ hiệu ứng mở cửa, giảm chuyển động và dọn lớp chuyển cảnh khi hủy.
- Thay dải nút chọn cảnh trong xem trước bằng bộ chọn gọn, giữ focus khi dùng bàn phím và đổi ngôn ngữ. Hộp thoại đo phần tiêu đề thực tế để hạn chế cuộn ngoài; thao tác vừa khung Canvas chừa dung sai cho viền và làm đều hàng nút ở màn hình nhỏ.
- Các thay đổi và kiểm thử ở local; không đổi API nghiệp vụ, quyền, giá hoặc dữ liệu thiệp đã phát hành.

## Released - Garden Tea local (2026-11-27)

- Thêm mẫu Trà chiều vườn xuân với hai cánh cửa và nhóm hoa lá có thể chỉnh sửa, ảnh tùy chọn, lời mời, lịch hẹn, chương trình, trang phục, vé cào, RSVP và lời kết.
- RSVP lưu trạng thái, tổng số người và lời nhắn theo từng lượt nhận; người gửi xem được thông tin này. Sự kiện đã qua vẫn xem được, nhưng không cập nhật RSVP mới. Đếm ngược dùng cùng dữ liệu ngày giờ với sự kiện.
- Vé cào mới vẽ nét liên tục và đo diện tích đã cào ở bên trong element. Chỉ tự mở hết khi người dùng thả tay sau khi vượt 90%; không hiển thị thanh tiến độ, tỷ lệ hay câu hướng dẫn về ngưỡng này. Vé cào đã có trước giữ cách hoạt động cũ.
- Làm lại đồ họa cành lá, gân lá, hoa, bề mặt cửa và dấu mở. Cửa chuyển động theo hai mặt phẳng có phối cảnh, dựng trang đích bên dưới và giữ khung đứng yên trong lúc mở.
- Thiết kế lại RSVP bằng bảng màu vườn trà, hình tách trà, bộ tăng/giảm số người và hiệu ứng xác nhận nhẹ. Form có chiều cao theo nội dung; khung thiệp thích nghi theo cả hai chiều màn hình và giữ cuộn dọc cho nội dung dài.
- Phối màu cả chín cảnh, bổ sung hoa lá màu nước, giấy thư, khung vòm, khay trà và chuyển động trên từng chi tiết. Thêm bộ 13 khối Garden Tea vào Canvas; giữ hình vẽ riêng khi lưu/chèn qua thư viện, và thay dãy chấm trang phục bằng cánh hoa bay ở viền.
- Ưu tiên nội dung trên các trang đọc: thu gọn khối ảnh tùy chọn khi chưa có ảnh, giảm độ nổi hoa lá, dừng chuyển động sau vài nhịp và dùng nút chữ cho điều hướng quay lại. Canvas có lựa chọn kiểu nút và cách hiển thị khi thiếu ảnh; ảnh đã thêm vẫn giữ khung và vị trí đã thiết kế.
- Đồng bộ khung Garden Tea và hàng điều hướng trên tất cả trang nội dung. Nút đọc tiếp/quay lại dùng cùng cỡ chữ, kích thước, màu và khoảng cách; nội dung dài, ảnh tùy chọn và RSVP không làm đổi chiều cao khung. Canvas hỗ trợ nút cố định cuối thiệp, còn nội dung dài cuộn riêng ở phía trên.
- Có bản dựng và vùng dữ liệu kiểm thử local riêng; chưa triển khai lên môi trường vận hành.


## Released - Kiểm định thiết kế Canvas và thư viện thiệp (2026-11-27)

- Sửa bản xuất PNG trong Fabric Studio để giữ chú thích, mặt nạ ảnh, chữ cái mở đoạn và thứ tự các lớp hình. Hoàn tác, làm lại và nhân bản giữ đúng nội dung và kiểu dáng đã chỉnh.
- Cho nền giấy giãn theo lời chúc dài, chỉnh khoảng cách và độ tương phản trên thiệp. Bìa Catalog, bìa theo mùa và ảnh thu nhỏ tiếng Việt, tiếng Anh dùng cùng phiên bản thư viện.
- Cập nhật hình minh họa, biểu tượng, nhãn thư viện và bộ chọn màu nét để chi tiết dễ nhìn trên cả nền sáng lẫn nền tối.

## Released - Nhóm khối trên canvas (2026-11-27)

- Khi thêm một khối nhiều lớp từ thư viện, người gửi có thể di chuyển, xoay, đổi kích thước hoặc nhân bản cả khối và vẫn chỉnh được từng ảnh, đoạn chữ. Các lớp rời trong nháp cũ có thể nhóm lại bằng thao tác chọn nhiều lớp.


## Released - Phase 4.4F CTA Conversion (2026-11-27)

- Bổ sung CTA tạo thiệp sau khi mở quà mẫu, dùng chung hộp thoại chọn loại thiệp với Hero; chuyển replay thành hành động phụ, giữ focus, giao diện VI/EN và reduced motion. Không phát sinh giao dịch hoặc dữ liệu nghiệp vụ.

## Released - Phase 4.4E Interactive Product Showcase (2026-11-27)

- Bổ sung mở/đóng quà mẫu tại bước Open của Interactive Journey, đồng bộ trạng thái ARIA và VI/EN; không gọi API, giữ chức năng vuốt và reduced motion.

## Released - Phase 4.4D Interactive Bento (2026-11-27)

- Chuyển nhóm điều khiển hành trình thành Bento hai cột trên desktop, làm nổi bật bước tạo thiệp; giữ rail vuốt trên mobile, cảnh 3D, nội dung VI/EN và nghiệp vụ hiện có. Bổ sung liên kết ARIA, hướng dẫn bàn phím và kiểm thử bố cục.

## Released - Phase 4.4C Scroll Reveal (2026-11-27)

- Thay reveal ẩn toàn section bằng hiệu ứng tiêu đề và chi tiết theo viewport, giới hạn stagger trên desktop; giữ nội dung luôn đọc được, bỏ chuyển động khi tab ẩn hoặc chế độ tĩnh, không dịch chuyển bố cục và CTA.

## Released - Phase 4.4B Hero Mesh (2026-11-27)

- Bổ sung nền mesh gradient sau thiệp Hero, một lượt chuyển động 4,4 giây trên desktop; dùng chung vòng đời ambient, giữ nền tĩnh trên mobile và reduced motion, không thay đổi bố cục hoặc nghiệp vụ.

## Released - Phase 4.4A.1 Featured Spacing Hotfix (2026-11-27)

- Dùng token khoảng đệm 24px cho mục mẫu thiệp từ 681px, đồng nhất VI/EN và giữ ngưỡng kiểm thử khoảng cách Hero–Featured hiện tại.

## Released - Phase 4.4A Hero Visual Depth (2026-11-27)

- Làm mới sân khấu thiệp với phong bì CSS 3D, ánh sáng và màu nhận diện; giới hạn lớp trang trí trên màn hình hẹp, tôn trọng reduced motion và giữ preview, CTA, VI/EN, Canvas cùng nghiệp vụ hiện tại.

## Released - Phase 4.3E.1 Accessibility Hotfix (2026-11-27)

- Phối hợp khóa inert giữa modal và animation CTA; giữ khóa còn hiệu lực khi animation dừng hoặc hoàn tất. Bổ sung regression, không bỏ assertion browser smoke.

## Released - Phase 4.3E Accessibility (2026-11-27)

- Củng cố skip link, focus và cô lập vùng nền modal, tắt cuộn mượt khi giảm chuyển động; bổ sung regression VI/EN, giữ nguyên nghiệp vụ và Canvas.

## Released - Phase 4.3D Typography Scale (2026-11-27)

- Chuẩn hóa cỡ chữ responsive cho Hero, Catalog và Pricing bằng token rem/clamp, đồng bộ cascade và chiều cao dòng; giữ typography Canvas, Auth và Workspace.

## Released - Phase 4.3C Card & Feedback (2026-11-27)

- Đồng bộ thẻ mẫu, nhãn giá và trạng thái rỗng Catalog; tách điều khiển focus hộp thoại app shell và thông báo toast, giữ binding VI/EN, hỗ trợ reduced motion và bảo toàn nghiệp vụ giá, Canvas, database.

## Released - Phase 4.3B.1 Browser Test Hotfix (2026-11-27)

- Sửa kiểm thử focus của ô tìm kiếm Catalog bằng ownerDocument của phần tử để tương thích ESLint no-undef trong Node.js, giữ nguyên điều kiện kiểm thử và hành vi ứng dụng.

## Released - Phase 4.3B Interactive Controls (2026-11-27)

- Chuẩn hóa nút marketing, trường tìm kiếm và bộ lọc danh mục bằng token chung; bổ sung nút xóa riêng từ khóa có nhãn VI/EN, giữ bộ lọc và focus. Giữ nguyên Auth, Canvas, thanh toán và database.

## Released - Phase 4.3A Layout Foundation (2026-11-27)

- Chuẩn hóa thang khoảng cách, container responsive, độ bo góc và bóng đổ marketing; giữ breakpoint, hình học Canvas và bố cục Auth hiện tại. Đồng bộ Hero, carousel, hành trình và hộp thoại tạo thiệp qua token chung.

## Released - Phase 4.2 Hệ màu nhận diện (2026-11-27)

- Chuẩn hóa token màu thương hiệu, trạng thái, gradient và CTA marketing; tăng tương phản viền điều khiển và khoảng cách dòng tiêu đề. Giữ màu Auth, Workspace và Canvas cũ. Bổ sung kiểm thử tương phản và nghiệm thu VI/EN.

## Released - Phase 4.1.1 Bảo toàn giấy phép font (2026-11-26)

- Giữ nguyên byte ba giấy phép OFL mới, miễn kiểm tra khoảng trắng cuối dòng riêng ba file license; cập nhật tài liệu nguồn font self-hosted. Không đổi font, CSS, nghiệp vụ hoặc database.

## Released - Phase 4.1 Typography (2026-11-26)

- Đổi token nhận diện sang Bricolage Grotesque, Be Vietnam Pro và Fraunces; giữ bộ font nội dung Canvas cũ, sửa phân cấp tiêu đề marketing. Thêm công cụ tải WOFF2 và OFL thủ công, xác minh checksum trước build; không tải font từ bên ngoài khi chạy website.

## Released - Phase 3.8 Nghiệm thu kỹ thuật (2026-11-26)

- Tổng hợp audit kiến trúc, CSS, font, migration và nợ kỹ thuật; chặn import tương đối chưa rà soát, yêu cầu vendor đã build trong Quality Gate. Phân biệt nghiệm thu source và production readiness; không đổi runtime, dữ liệu hoặc giao diện.

## Released - Phase 3.7C Chuẩn hóa CSS và kiểm kê tài nguyên (2026-11-26)

- Mở rộng kiểm tra toàn bộ stylesheet nguồn, bao gồm @font-face; tách các rule viết dồn dòng và giữ nguyên thứ tự cascade. Thêm audit tài nguyên chỉ đọc, thống kê dung lượng, bản sao byte và kiểm tra manifest font; không xóa tài nguyên hoặc đổi dependency.

## Released - Phase 3.7B Chuẩn hóa thời gian MySQL (2026-11-26)

- Gom chuyển đổi thời gian UTC vào tầng Infrastructure, giảm phụ thuộc Repository vào Identity; giữ export tương thích, hành vi null và lỗi hiện tại. Không đổi SQL, schema, API hoặc giao diện.

## Released - Tách và hợp con trỏ dựng trang chủ (2026-11-27)

- Các con trỏ ảo tách ra từ vị trí chuột khi bắt đầu dựng trang; sau khi hết phần tử và nội dung đang tải, trang cuộn lên đầu rồi các con trỏ hội tụ về vị trí chuột hiện tại.
- Giữ cơ chế chia việc cho 15 con trỏ, hủy hiệu ứng theo vòng đời trang và tùy chọn giảm chuyển động; kiểm thử hội tụ khi chuột di chuyển và hủy giữa chừng.

## Released - Hiệu ứng con trỏ dựng trang chủ (2026-11-26)

- Thêm 15 con trỏ dựng từng phần tử trên trang chủ, nhận việc từ hàng đợi chung theo vùng hiển thị và cập nhật khi đổi kích thước cửa sổ hoặc tải xong danh mục.
- Giữ chuyển động liên tục giữa các phần tử và khu vực; tự cuộn để mở thêm nội dung rồi quay lại đầu trang khi hoàn tất. Tạm dừng vòng quay thiệp và carousel trong lượt dựng.
- Hỗ trợ giảm chuyển động, tiết kiệm dữ liệu và dọn animation khi rời trang; bổ sung kiểm thử phân việc, phụ thuộc khung cha, nhiều khu vực cùng hiển thị, resize và hủy route.


## Released - Khôi phục giao diện Auth tối từ d36c664 (2026-11-26)

- Khôi phục nguyên stylesheet Auth tại `d36c664` cho nền tím–mận có lưới, thẻ kính, chữ sáng và nút gradient hồng–tím của Login/Register, gồm logo Zalo nội bộ đã có.
- Giới hạn lớp màu sáng dùng chung để không ghi đè Auth; giữ nền sáng cho các trang khác và recovery. Đổi phiên bản URL CSS để tránh cache cũ.
- Bổ sung kiểm tra Chrome trên 24 màn VI/EN từ 320–1920 px, xác nhận màu sau cascade, responsive, toggle mật khẩu, ngôn ngữ, đăng ký và đăng nhập email. Không đổi logic xác thực, OAuth, mật khẩu hoặc dữ liệu.

## Released - Tiếp tục bàn giao UI/UX B1a, B2 và XLSX (2026-11-26)

- Trang chia sẻ ghi rõ nút sao chép link mời/link thường theo VI/EN; giữ thứ tự theo quyền mở, URL, chia sẻ, QR và mô tả quyền.
- Chi tiết mẫu trên mobile theo thứ tự tên, giá, bìa, hành động; desktop giữ hai cột. Gom toolbar preview, giữ phát lại, dùng mẫu, đóng và ngôn ngữ; nút nổi nhường chỗ khi CTA trong nội dung còn nhìn thấy.
- Nút tải danh sách XLSX giới hạn theo vùng chứa và xuống dòng ở màn nhỏ. Bổ sung kiểm tra Chrome VI/EN, chữ lớn, đúng phiên bản, retry, focus và quay lại bộ lọc; không đổi API, giá, dữ liệu hoặc dependency.

## Released - Phase 3.7A Rà soát mã dư thừa (2026-11-26)

- Bổ sung audit AST chỉ đọc cho export và module chưa thấy consumer; phân biệt test/tool, giữ module tương thích, thu hẹp hai hằng nội bộ. Không xóa tính năng, đổi API HTTP hoặc schema.

## Released - Phase 3.6E Đo tải Backend local (2026-11-26)

- Bổ sung benchmark GET loopback opt-in cho Catalog VI/EN và thumbnail 200/304, giới hạn tải, timeout, báo cáo tổng hợp và quy trình đánh giá chi phí Railway. Không đổi runtime, dữ liệu hoặc schema.

## Released - Phase 3.6D Tối ưu tải ảnh Frontend (2026-11-26)

- Chặn callback lazy loading cũ và giữ ưu tiên tải ảnh Carousel; không preload dự đoán Catalog khi bật tiết kiệm dữ liệu. Giữ giao diện, bản dịch, font, API và schema hiện tại.

## Released - Phase 3.6C Cache và luồng tài nguyên (2026-11-26)

- Bổ sung ETag/HTTP 304 cho thumbnail mẫu tĩnh công khai, luôn xác thực lại; giữ no-store cho cover động và tài nguyên riêng tư. Dùng pipeline để đóng file stream khi client ngắt kết nối, không đổi quyền truy cập hoặc schema.

## Released - Phase 3.6B Giới hạn tài nguyên thumbnail (2026-11-26)

- Giới hạn render thumbnail đồng thời, tách tác vụ đang xử lý khỏi LRU, giới hạn số tác vụ và dung lượng input/cache; từ chối quá tải rõ ràng và giải phóng slot khi lỗi. Giữ định dạng ảnh và schema.

## Released - Phase 3.6A Giám sát hiệu năng Backend (2026-11-26)

- Bổ sung log hiệu năng tổng hợp opt-in theo cửa sổ, histogram cố định cho HTTP và MySQL, CPU/RAM và event loop; không ghi URL, SQL hoặc dữ liệu khách hàng. Không thay đổi schema hay API.

## Released - Phase 3.5D Kiểm tra toàn vẹn dữ liệu (2026-11-26)

- Bổ sung audit 11 invariant liên bảng chỉ đọc theo opt-in, trả số lượng bất thường và không xuất ID khách hàng; kiểm thử rollback và phát hiện sai chủ/quyền, sai bằng chứng biên nhận. Không đổi schema hoặc dữ liệu.

## Released - Phase 3.5C Quản lý kết nối MySQL (2026-11-26)

- Dùng chung MySqlClient tại Composition Root, giữ client riêng cho service độc lập; đóng pool một lần sau khi dừng module, kể cả startup lỗi. Chờ thao tác SQL đang chạy, hủy kết nối nếu rollback lỗi và chặn transaction đã kết thúc. Không thay đổi migration hoặc cấu hình kết nối.

## Released - Phase 3.5B Tối ưu truy vấn và audit index (2026-11-26)

- Gom INSERT liên kết tài sản Canvas thành batch tối đa 100 dòng, giữ transaction và quyền sở hữu; bổ sung kiểm tra prefix index MySQL chỉ đọc và kiểm thử rollback. Không thay đổi migration.

## Released - Phase 3.5A Sửa đóng gói release (2026-11-26)

- Đưa migration baseline vào allowlist release và kiểm thử nội dung, checksum manifest; tiếp tục loại dữ liệu xuất riêng tư. Không thay đổi SQL hoặc schema.

## Released - Phase 3.5A Kiểm tra schema và migration (2026-11-26)

- Bổ sung audit migration offline, checksum lịch sử và kiểm tra metadata MySQL chỉ đọc theo prefix đã áp dụng. Không thay đổi migration, schema hoặc dữ liệu.

## Released - Phase 3.4E Hồi quy kiến trúc Frontend (2026-11-26)

- Bổ sung kiểm thử vòng đời Featured Carousel sau PR #29, bao gồm focus, visibility, tiết kiệm dữ liệu, dispose và mount lại.
- Không tải trước ảnh ngoài cửa sổ khi carousel dừng; chặn observer trễ và cleanup lặp. Giữ API, schema, giá, giao diện và dependency hiện tại.

## Released - Phase 3.4D Vòng đời Canvas Editor (2026-11-26)

- Cô lập listener theo dialog; giải phóng khi đóng, Escape hoặc hủy route, không giữ callback cũ. Chặn mở Fabric/Sound Editor muộn; hủy fetch âm thanh khi đóng.
- Dọn Clipboard, cache và Stage an toàn, giữ luồng lưu nháp và recovery. Bổ sung tám ca hồi quy; không đổi API, schema, CSS hoặc dependency.

## Released - Phase 3.4C Tách xử lý sự kiện và Clipboard Canvas (2026-11-25)

- Tách keyboard handler, helper selection và clipboard action theo từng lần mount; giữ Store, commit, history, session, Fabric và API hiện có.
- Chặn phím đổi thứ tự layer rơi vào nhánh xóa khi bị khóa; xóa selection cũ khi chuyển cảnh trực tiếp hoặc khởi tạo lại. Mở rộng audit i18n và thêm kiểm thử hồi quy; không đổi CSS, schema hay dependency.

## Released - Phase 3.4B Tách panel Canvas Designer (2026-11-25)

- Tách Inspector và bảng tài sản khỏi Designer; dùng getter lấy document, quyền, selection và clipboard hiện hành, giữ commit và event handler tại controller.
- Giữ cấu trúc control, focus, cache thumbnail và cơ chế khóa mẫu; mở rộng kiểm tra i18n sang hai file mới và bổ sung kiểm thử panel. Không đổi API, schema, CSS hoặc dependency.

## Released - Phase 3.4A Điều phối hành động frontend (2026-11-25)

- Tách 56 action thành năm nhóm chuyên biệt, giữ listener và trạng thái hiện hành tại Application Controller; bổ sung dispatcher chống đăng ký trùng.
- Giữ API, guard bất đồng bộ và lazy loading; mở rộng kiểm tra i18n và thêm tám ca hồi quy. Không thay đổi UI, schema hay dependency.

## Released - Phase 3.3 Chuẩn hóa Designs Repository (2026-11-25)

- Tách mapping SQL, helper transaction, tài sản và checkout context khỏi MySqlDesignsRepository; giữ class, export cũ, SQL và phạm vi transaction.
- JSON Repository chờ callback validation bất đồng bộ trước khi lưu, đồng nhất với MySQL; bổ sung kiểm thử contract và MySQL QA. Không đổi API, schema, dependency hoặc giao diện.

## Released - Phase 3.2B Tách trách nhiệm thiết kế (2026-11-25)

- Tách hash, projection, chính sách khóa chỉnh sửa và preflight khỏi DesignsService; giữ constructor, method, export và callback transaction cũ.
- Bổ sung sáu ca hồi quy về quyền xuất bản, tài sản, projection và khóa mẫu; không đổi API, schema, GUI hoặc chính sách production.

## Released - Phase 3.2A Tách phụ thuộc cấu hình (2026-11-25)

- Đưa policy cấu hình quota, gia hạn và validation thông tin đăng nhập về shared, giữ method và đường import cũ; sửa thông báo mật khẩu tài khoản test cho khớp giới hạn hiện hành.
- Loại bỏ vòng import tĩnh và ba cạnh phụ thuộc ngược đã ghi nhận; thu hẹp architecture baseline về rỗng, bổ sung sáu ca kiểm thử. Không đổi API, schema, frontend hoặc chính sách production.

## Released - Phase 3.1 Kiểm tra kiến trúc (2026-11-25)

- Bổ sung audit AST, baseline cạnh phụ thuộc hiện hữu và quality gate chống phát sinh vòng import tĩnh/phụ thuộc ngược.
- Ghi nhận hotspot OOP, frontend, repository và pool MySQL; bổ sung sáu ca kiểm thử, không thay đổi runtime hoặc GUI.

## Released - Phase 2.8 Nghiệm thu hồi quy nghiệp vụ (2026-11-25)

- Bổ sung năm ca liên kết service/repository JSON: duyệt mẫu, Free, Premium, RSVP/gia hạn/lưu trữ, hạ quyền Creator. Tất cả fixture dùng thư mục tạm và không gọi nhà cung cấp thanh toán.
- Bổ sung ma trận quyền Guest/Sender/Creator/Admin trên HTTP fixture hiện có; kiểm tra từ chối sai role trước khi xử lý báo cáo tài chính MySQL.
- Tài liệu nghiệm thu phân biệt kết quả CI, QA mô phỏng và điều kiện release production. Không thay đổi nghiệp vụ, schema, cấu hình triển khai hoặc GUI.

## Released - Phase 2.7B Mô phỏng nhất quán hoàn tiền (2026-11-25)

- Bổ sung module nội bộ chỉ dành cho MySQL QA cô lập; mặc định tắt, không đăng ký API hoàn tiền hoặc gọi provider.
- Mô phỏng hoàn toàn phần cho đơn Sandbox có credit chưa tiêu hao, đối soát giao dịch gốc và đảo đúng bút toán Creator trong cùng transaction; giữ biên nhận gốc, khóa checkout và hồ sơ chờ provider.
- Bổ sung kiểm thử replay, rollback, dữ liệu sai, credit đã dùng và cạnh tranh hai kết nối. Không migration hoặc thay đổi production.

## Released - Phase 2.7A Rà soát hoàn tiền (2026-11-25)

- Dùng chung chính sách biên nhận với yêu cầu hoàn tiền; từ chối hồ sơ mới khi đơn và bằng chứng nội bộ không nhất quán.
- Admin xem dữ liệu đối soát quyền, credit và số bút toán Creator; chưa có migration 018 thì báo chưa có dữ liệu credit. Không trả thêm dữ liệu giao dịch cho Buyer.
- Không thực hiện hoàn tiền, sửa ledger, thu hồi quyền hoặc kích hoạt quota; bổ sung unit và MySQL QA regression, VI/EN.

## Released - Bộ bố cục thiệp Open Me (2026-11-26)

- Thêm ba tài liệu canvas VI/EN chỉnh sửa được với ID ổn định: club-22-invitation, cozy-christmas-invitation, tet-phong-thu; sinh bìa qua pipeline hiện hữu.
- Giữ binding, ngày/nơi hẹn, tương tác bàn phím, hồi đáp và nhạc chủ động. Nhận đúng slot sự kiện và focus RSVP của bố cục mới.
- Không thêm sản phẩm vào Catalog/seed, không gán giá, không migration hoặc cập nhật đè nháp/quà cũ. Đã loại đăng ký dữ liệu thử/cờ QA khỏi luồng sản phẩm.

## Released - Điều khiển tên người nhận canvas (2026-11-26)

- Thêm vị trí gắn bộ chọn ngôn ngữ/đổi tên cho quà canvas ở chế độ người nhận tự điền tên.
- Giữ giao diện nhập tên và hồi đáp theo mã nhận riêng; kiểm thử đi qua hành động thật của thiệp, không dùng thanh cảnh của preview.

## Released - Bố cục trình sửa canvas (2026-11-26)

- Tách rail công cụ/thư viện khối, tên cảnh hiện hành, canvas/thuộc tính và thumbnail cảnh; giữ hành động chính trên mobile.
- Giữ vị trí cuộn lớp khi chọn/đổi tên; quick mode không lộ công cụ layout. Hướng dẫn RSVP theo cấu hình sự kiện, không đổi quyền/lưu/Fabric.

## Released - Không gian quản lý thiệp (2026-11-26)

- Gom phần giới thiệu Studio, giữ liên kết đến đúng mục nháp/quà/biên nhận và bộ lọc hiện có.
- Thẻ quà đã gửi dùng bố cục riêng để nhiều hành động không ép cột tên/nội dung quá hẹp. Không đổi API hay dữ liệu.

## Released - Khám phá và mẫu nổi bật chuyển động (2026-11-26)

- Hero xoay vòng năm mẫu, mẫu tiếp theo hé sau; giữ hai tab nổi, góc 5° và khung gọn. Tạo thiệp chọn đúng loại và preview giữ nguồn/phiên bản.
- Mẫu nổi bật chọn tối đa 15 bản ghi Catalog, trượt trái từng thẻ mỗi 5 giây; giữ giá, yêu thích, Tab và vòng đời. Thu gọn bộ lọc và sửa wrap/focus toolbar preview ở cỡ chữ lớn.

## Released - Đồng bộ hệ màu giao diện (2026-11-26)

- Dùng token chung cho nền giấy, bảng trắng, chữ, nút, trạng thái chọn và focus trên website, tài khoản và các vai trò.
- Giữ màu của canvas/thiệp và các animation; bổ sung stylesheet vào bundle đầy đủ và Catalog. Bỏ qua profile/đầu ra đánh giá giao diện cục bộ trong Git.

## Released - Bố cục trải nghiệm và CTA responsive (2026-11-25)

- Gom tiêu đề, các bước và nút khám phá của phần trải nghiệm trang chủ vào cùng bố cục; xếp dọc trên tablet/điện thoại và giữ bước đang chọn trong thanh cuộn ngang.
- CTA nổi chuyển từ hàng ngang sang hai nút xếp dọc ở màn hình tối đa 600 px; giữ cỡ chữ, icon và vùng chạm trên điện thoại, căn cụm công cụ phía trên CTA.
- CTA trang Bảng giá hiện ổn định sau phần giới thiệu; giữ logic ẩn ở footer, hiện lại khi cuộn lên và nhường chỗ cho hộp thoại. Bổ sung kiểm thử hồi quy điều kiện hiển thị.


## Released - Phase 2.6B Bằng chứng thanh toán (2026-11-25)

- Chuẩn hóa reference của payOS giữa inquiry và webhook; kiểm tra ID link, không tự xác nhận khoản chuyển nhiều lần.
- Chặn dữ liệu MoMo bị ép kiểu thành thành công; replay khác reference bị từ chối trước khi ghi. Hỗ trợ đối soát đơn bị mất ACK tạo link.
- Không migration, không mở khóa checkout hoặc kích hoạt quota production; thêm unit và MySQL QA regression.

## Released - Phase 2.6A Đối soát biên nhận (2026-11-25)

- Kiểm tra biên nhận khớp đơn đã thanh toán, intent, nhà cung cấp, số tiền và mã tham chiếu; dùng chung điều kiện với báo cáo ngoại lệ Admin.
- Hiển thị mã đơn, ngày xác nhận UTC, nhãn thử nghiệm và lưu ý không phải hóa đơn VAT; giữ giao diện VI/EN và nút in hiện tại.
- Không migration, không sửa dữ liệu lịch sử hoặc thay đổi chính sách thanh toán; bổ sung kiểm thử unit, MySQL QA và browser.

## Released - Sửa kiểm thử trình duyệt CI của PR #28 (2026-11-25)

- Giữ nhãn và bộ chọn bộ lọc trên cùng hàng ở màn hình hẹp để thẻ mẫu đầu tiên vẫn xuất hiện trong màn hình 390 px ở cả VI/EN.
- Khôi phục vùng chạm tối thiểu 44 px cho Undo/Redo của Editor trên màn hình nhỏ.
- Kiểm thử Editor mở menu Công cụ qua summary trước khi đổi ngôn ngữ, chuyển chế độ hoặc mở Fabric; giữ các kiểm tra nội dung, lưu nháp và quyền truy cập hiện có.
- Kiểm thử nhận quà Canvas dùng nút trong thiệp, xác minh không có thanh chuyển cảnh/CTA bên ngoài và giữ kiểm tra điều hướng, tải dữ liệu, hồi đáp độc lập với Auth/Catalog.


## Released - Phase 2.5B Cảnh báo hết hạn và gia hạn (2026-11-25)

- Cảnh báo Sender khi thiệp còn tối đa 7 ngày; gia hạn một lần theo cấu hình 0–30 ngày, mặc định tắt.
- Kiểm tra chủ thiệp, trạng thái và hạn hiện tại trong thao tác ghi; giữ link, RSVP và quyền truy cập. MySQL cập nhật cột thời hạn cùng payload.
- Không mở lại thiệp đã đóng, không thay đổi giá hoặc quyền Premium, không migration.

## Released - Phase 2.5A Vòng đời và kho thiệp (2026-11-25)

- Sender có thể lưu trữ/đưa về danh sách thiệp hết hạn hoặc thu hồi, giữ nội dung, lời đáp, RSVP và trạng thái đóng.
- Backend từ chối thời hạn không hợp lệ; kiểm tra lại thu hồi khi đọc tài nguyên Canvas MySQL. Kiểm tra chủ thiệp và trạng thái trong thao tác ghi.
- Không migration, không tự gia hạn hoặc hoàn lượt; chưa thay đổi điều khoản Free/Premium. Thêm kiểm thử JSON, MySQL và giao diện VI/EN.

## Released - Gộp tài liệu frontend hiện hành (2026-11-25)

- Thay 25 ghi chú UI/kiểm kê theo phase hoặc phiên bản cũ bằng một hướng dẫn bảo trì frontend, liên kết với Canvas, API, icon và vận hành hiện hành.
- Giữ các hợp đồng về tài liệu Canvas, snapshot, media bất biến, quyền, CAS, thao tác lớp và khả năng tiếp cận; lịch sử chi tiết tiếp tục nằm trong Git.

## Released - Dọn đầu ra build web không còn dùng (2026-11-25)

- Build ghi đủ manifest JS/CSS và dọn tệp sinh ra không thuộc bản hiện tại hoặc bản liền trước, gồm các bản nén; giữ nguyên URL còn được tham chiếu.
- Bỏ qua dọn khi manifest cũ thiếu/hỏng; không đi theo liên kết thư mục/tệp và kiểm đường dẫn trước khi xóa. Bổ sung kiểm thử bảo toàn đầu ra và giới hạn phạm vi dọn.

## Released - Loại tài nguyên QA và dữ liệu công cụ đã cũ (2026-11-25)

- Bỏ 64 tệp minh chứng trong tài nguyên web, gói xuất 50 icon không còn được đọc và script chèn changelog một lần đã hoàn tất.
- Chặn thư mục tài nguyên QA trong Git và gói nguồn; giữ media sản phẩm, fixture hồi quy, dữ liệu và các gói nâng cấp còn được dùng.

## Released - Kiểm thử chuyển động có thể chạy lại (2026-11-25)

- Giữ kiểm thử hợp đồng, tương thích bản cũ, tài nguyên ảnh và xung đột gói cập nhật cho 56 icon.
- Thêm lệnh kiểm hình học trên renderer thật bằng Chrome/Chromium hoặc WebKit; tự mở cổng trống, không dùng DB/tài khoản/phiên QA đã lưu và không sinh minh chứng vào repo. Bổ sung hướng dẫn bảo trì ngắn thay các báo cáo theo đợt.

## Released - Gói cập nhật thư viện 56 icon có kiểm phiên bản (2026-11-25)

- Tạo gói cập nhật cho đúng 56 ID hiện hữu, giữ trạng thái và thứ tự thư viện; yêu cầu revision và fingerprint của dữ liệu trước sửa.
- Bộ áp dụng kiểm toàn bộ ID, số lượng, phụ thuộc và xung đột; giữ cơ chế chạy lại và hoàn tác theo lịch sử. Không kèm gói dữ liệu hoặc cấu hình chỉ dành cho một máy cục bộ.

## Released - Chỉnh chuyển động 56 icon Studio (2026-11-25)

- Dựng lại hoặc tinh chỉnh 50 vector và 6 mẫu ảnh theo điểm gắn, vùng che, lớp trước/sau và nhịp vật liệu; giữ ID, khả năng chọn một vật thể và hai dòng điều khiển của vector.
- Đổi nhãn mặt dây chuyền, bồ câu và sao, giữ từ khóa cũ; tim mới mặc định tắt xoay, quà/giấy chạy một lượt và tia cát kết thúc cùng lượng cát.

## Released - Cấu trúc icon chuyển động có phiên bản (2026-11-25)

- Thêm tư thế đường nét đồng cấu, vùng che theo biên, tư thế nghỉ và lớp ảnh nội bộ đã duyệt; giữ bộ đọc cấu hình cũ và các giới hạn dữ liệu hiện hành.
- Ngòi đi theo chính chiều dài đường mực; dựng hình, ảnh bìa và chế độ giảm chuyển động dùng cùng cấu trúc bộ phận. Bổ sung cách cập nhật đường nét cho trình duyệt chưa hỗ trợ nội suy trực tiếp, có dừng và giải phóng theo cảnh.

## Released - Dọn repo và tách tệp phát sinh (2026-11-25)

- Loại các gallery/mẫu thử, ảnh/video, báo cáo và script QA theo đợt; giữ tài nguyên sản phẩm, giấy phép và fixture hồi quy đang dùng.
- Chặn thư mục bằng chứng phát sinh trong Git và gói nguồn, chuyển báo cáo dựng artwork vào local; cập nhật liên kết tài liệu và bỏ mục đóng gói trùng.

## Released - Thiệp nhận quà sát mép trên điện thoại (2026-11-25)

- Điện thoại và màn hình dọc dùng toàn bộ chiều rộng, bỏ khoảng đệm và góc bo tạo viền trắng. Nền thiệp kéo hết chiều cao màn hình khi nội dung ngắn, đổi theo màu cảnh đang mở.
- Chỉ căn giữa/giới hạn chiều cao trên màn hình rộng từ 1025 px và tỷ lệ ngang/dọc từ 3:2; điện thoại xoay ngang vẫn ưu tiên sát mép. Giữ đúng tỷ lệ nội dung, cuộn dọc và responsive của chữ/form, không cắt thiệp hoặc sửa snapshot.

## Released - Link nhận quà không hiển thị điều hướng cảnh (2026-11-25)

- Không dựng thanh tiến trình, các nút chọn cảnh và nhãn số cảnh trên link nhận quà; người nhận chuyển cảnh bằng các tương tác nằm trong thiệp.
- Bỏ bộ chọn ngôn ngữ, thông báo chuyển tiếp, nút báo cáo và khối gợi ý/tạo quà nằm ngoài thiệp ở trang Canvas nhận quà. Giữ tương tác trong thiệp, âm thanh/chuyển động khi có cấu hình và RSVP của thiệp mời.
- Giữ điều hướng cảnh trong chế độ xem thử, các hiệu ứng chuyển cảnh, phản hồi lỗi cần thiết và luồng hồi đáp hiện có.

## Released - Ô cảnh nhỏ gọn và bố cục link nhận quà (2026-11-25)

- Giảm ô cảnh xuống khoảng 128 × 64 px, thumbnail nhỏ hơn, tên tối đa hai dòng và có tooltip; giữ nút ba chấm trong ô và vùng chạm 44 px trên màn hình nhỏ.
- Canvas gửi qua link vốn co giãn theo chiều rộng, chữ tối thiểu 16 px và tự nới chiều cao khi nội dung dài. Bổ sung khung nhận quà theo tỷ lệ thiệp, chiều cao màn hình và giới hạn tác giả; giảm khoảng đệm đầu trang để nút mở không bị đẩy quá xa trên máy tính.
- Giữ cuộn dọc, thứ tự lớp, nội dung/snapshot và quyền mở/hồi đáp; preview và Editor không thay đổi tỷ lệ thiết kế. Không thay đổi dữ liệu thiệp hoặc cơ chế gửi link.

## Released - Menu cảnh gọn và chuyển cảnh trong Editor (2026-11-25)

- Đặt nút ba chấm dọc bên trong từng ô cảnh; menu mở nổi phía trên/cạnh nút, không kéo dài dải cảnh hoặc làm vùng thiệp co lại. Đóng khi bấm ngoài, Escape, cuộn hay đổi kích thước màn hình.
- Chọn cảnh khác trong Editor có hiệu ứng hiện nhẹ 180 ms; không chạy lại khi chỉ chọn/chỉnh một lớp, không thay đổi mức thu phóng, hủy đúng khi đổi nhanh hoặc yêu cầu giảm chuyển động. Xem thử/nhận quà tiếp tục dùng hiệu ứng từng cảnh đã cấu hình.

## Released - Không gian chỉnh sửa thích ứng màn hình (2026-11-25)

- Gọn thanh thao tác: giữ Lưu/Xem trước/Xuất bản, chuyển chế độ và các công cụ mở rộng vào menu Công cụ; bỏ tiêu đề/hướng dẫn lặp quanh Canvas và chỉ hiện mô tả lưu khi cần chú ý.
- Bố cục chỉnh sửa vừa chiều cao màn hình, các bảng cuộn riêng, thiệp tự vừa khung; dưới 1024 px dùng các bảng mở theo mục, có khóa focus và đóng bằng Escape. Cá nhân hóa nhanh vẫn giữ bảng nhập nội dung.
- Thu gọn phần hiệu ứng và hướng dẫn biến tên, bỏ mô tả nhạc/hiệu ứng thừa; giữ thông tin lỗi, giới hạn tải ảnh, quyền chỉnh sửa, nhập danh sách và trạng thái lưu. Không thay đổi dữ liệu thiệp, API hay quyền.

## Released - CTA ở chi tiết mẫu (2026-11-25)

- Trang chi tiết mẫu dùng một popup “Tạo thiệp ngay” màu tím, không khung nền, cùng nhịp đập/gợn sóng và chuyển động vào/ra của thư viện.
- Popup dùng đúng mẫu, chế độ nhanh và phiên bản đang xem; ẩn trong lúc tải/lỗi, khi footer xuất hiện hoặc mở xem thử, hiện lại khi rời footer/đóng xem thử. Rời trang chi tiết trả lại đích tạo thiệp mới.

## Released - Menu và chuyển trang nhẹ (2026-11-25)

- Bỏ mục “Cách hoạt động” ở menu desktop và menu thu gọn; giữ phần hướng dẫn trong trang chủ.
- Khi đi giữa các trang công khai, giữ nội dung hiện tại trong lúc tải và chỉ đổi bố cục/cuộn khi trang mới sẵn sàng, kèm hiệu ứng hiện nhẹ 220 ms và thanh báo tải nhỏ nếu phải chờ.
- Hủy hiệu ứng cũ khi chuyển nhanh, tôn trọng tùy chọn giảm chuyển động; liên kết cùng trang không dựng lại toàn bộ nội dung, giữ cảnh báo rời trình chỉnh sửa và vị trí quay lại thư viện.

## Released - CTA tạo thiệp trong thư viện (2026-11-25)

- Thêm nút “Tạo thiệp ngay” ở đầu thư viện, dẫn đến trình tạo thiệp. Popup chỉ hiện khi nút đầu trang bị khuất từ 50% trở lên, tính cả phần bị header cố định che; cuộn lên thì ẩn popup.
- Thư viện dùng một CTA nổi tạo thiệp, giữ hiệu ứng vào/ra, nhịp chậm và điều kiện ẩn tại footer/modal. Đổi nhãn “Tạo mẫu ngay” thành “Tạo thiệp ngay”, đồng bộ VI/EN.
- CTA nổi là nút tím chữ trắng, không có khung nền bên ngoài, kèm nhịp đập và vòng sóng tím chậm; nền thư viện trung tính và từng thẻ mẫu có viền riêng, chữ/giá rõ hơn.

## Released - Chuyển động CTA từ banner xuống cụm nổi (2026-11-25)

- Thêm nhịp đập và vòng sóng lan ngắn cho hai CTA, giữ vùng bấm cố định; khi cần ẩn, cả cụm trượt phải rồi mới biến mất. Hủy đúng chuyển động khi cuộn ngược nhanh và hỗ trợ reduced motion.
- Khi hiện lại, CTA trượt từ mép phải vào; đảo chiều liên tục dùng vị trí hiện tại để không giật. Lần rời banner đầu tiên vẫn dùng chuyển động từ banner.
- Trên trang chủ, CTA giữ hiển thị qua phần nội dung và FAQ, chỉ ẩn khi footer logo/liên kết thực sự vào màn hình hoặc mở modal; theo dõi lại đúng footer khi giao diện được dựng lại.
- Hai nút nổi trượt từ vị trí CTA trong banner về góc dưới khi cuộn qua banner; chỉ chạy một lần cho mỗi lượt rời banner, sẵn sàng lại khi cuộn lên.
- Giữ đích và chức năng các nút hiện có; trang khác tiếp tục tránh che nội dung, trang chủ chỉ ẩn ở footer thật/modal, không thêm khoảng đệm hoặc dịch chuyển bố cục trang.
- Tạm ngăn tương tác trong lúc nút đang di chuyển, bỏ hiệu ứng khi người dùng yêu cầu giảm chuyển động; hủy sạch chuyển động khi đổi trang hoặc ẩn cụm nút.

## Released - Creator, bố cục trang và ảnh thư viện (2026-11-25)

- Đồng bộ trang Creator với màu/font Momevia, thêm hướng dẫn tạo mẫu, trạng thái bộ sưu tập và phản hồi thao tác; giữ nội dung form khi chuyển khu vực và quay về Creator sau đăng nhập.
- Bỏ khoảng đệm thừa dưới trang; nút nổi nhường chỗ cho nội dung, footer, modal và các luồng tài khoản/quản lý/thiết kế/nhận quà. Chỉ giữ chiều cao dự phòng khi nội dung đang tải.
- Thêm ảnh bìa WebP theo kích thước và mật độ màn hình, giữ lazy loading khi cuộn, tái sử dụng ảnh khi lọc/phân trang và đổi đúng VI/EN. Ảnh nhúng WebP được chuẩn hóa trong bộ nhớ trước khi dựng; ảnh SVG gốc và nội dung quà được giữ nguyên.
- Rà soát 22 trang/luồng tại 130 vị trí; kiểm 28 ảnh bìa và bổ sung kiểm thử tải ảnh, cache, focus và trạng thái mẫu. Phép đo thư viện 1440/390 px đạt 0 lỗi, 0 cảnh báo; ảnh tải trên mobile giảm khoảng 96%. Không có migration hoặc thay đổi dữ liệu người dùng; chưa kiểm tra thiết bị vật lý/Safari.

## Released - Phase 2.4B4 Mua thêm lượt xuất bản QA (2026-11-24)

- Migration 019 lưu liên kết đơn đã tiêu hao với intent mua tiếp; khóa chủ tài khoản, giữ khóa cũ và chống tạo đơn mới khi retry.
- Checkout Canvas/Legacy lấy đề xuất mua thêm từ backend, đồng bộ VI/EN, chỉ mở trên MySQL QA với quota, khóa scope và MoMo Sandbox.
- Giữ quyền lịch sử, dữ liệu thiệp, Motion Stack và Floating CTA; chưa kích hoạt trên production, chưa hỗ trợ mua lại demo hay giải phóng đơn pending.

## Released - Phase 2.4B3 Quota xuất bản QA (2026-11-24)

- Migration 018 tạo credit theo entitlement, cấp và tiêu hao cùng transaction ở MySQL Canvas/Legacy.
- Chỉ bật trên profile MySQL QA cô lập; bảo toàn quyền cũ không có credit, không backfill hoặc thay đổi production.
- Chưa mở mua thêm lượt, chưa kích hoạt quota production; bổ sung test cạnh tranh, retry và rollback.

## Released - Phase 2.4B2 Khóa checkout theo môi trường (2026-11-24)

- Thêm khóa checkout theo user/mẫu/sandbox-live, giữ khóa cũ và truy vấn lại đơn cũ đúng scope.
- Migration 017 bổ sung bảng, không sửa dữ liệu cũ; chỉ bật chính sách sau nghiệm thu và kiểm tra production.
- Không thay đổi entitlement lịch sử, giá hoặc hạn mức xuất bản.

## Released - Phase 2.4B1 Ranh giới xác nhận thanh toán (2026-11-24)

- Ghim scope sandbox/live do server xác định vào webhook và đối soát; kiểm tra đơn trong transaction trước ghi dữ liệu hoặc replay.
- Chỉ trả đường dẫn thanh toán pending đúng scope; giữ lịch sử đơn, quyền cũ và khóa checkout.
- Chưa đổi schema hoặc tiêu hao lượt Premium; ghi rõ điều kiện migration và chính sách quyền lịch sử trước khi triển khai quota.

## Released - Hai CTA nổi tạo mới và khám phá mẫu (2026-11-24)

- Giữ nút ổn định trong lúc bấm chuột/touch để form gửi ngay ở lần bấm đầu; focus bằng bàn phím hoặc sau thao tác bấm vẫn đưa control ra khỏi dock khi cần.
- Thêm ô nổi góc dưới phải với “Tạo mẫu ngay” mở Studio và “Khám phá mẫu ngay” mở thư viện. Luôn hiện khi duyệt trang, ẩn ngay trong các route editor và hiện lại khi rời đi; không tự lấy focus hoặc chuyển thông tin riêng của quà vào đích.
- Trên điện thoại dùng hai nút cạnh nhau, có safe-area, vùng chạm tối thiểu 44 px, khoảng cuối trang và tránh che control đang focus. Giữ màu/font Momevia; CSS có trong cả bundle đầy đủ và bundle catalog; đủ VI/EN và reduced motion.
- Bấm thật hai đích, đăng nhập/quay lại tạo mới, canvas thật, năm kích cỡ 320–1440 px và nhận quà/mở hộp/hồi đáp ẩn danh trên MySQL chính đạt. Build/check và 769 unit tests đạt; ảnh và bằng chứng tại `docs/FLOATING_CREATION_CTA.md`.

## Released - Đưa 50 element động vào MySQL cục bộ (2026-11-24)

- Cập nhật đúng thư viện `momevia_dev` đang phục vụ Studio 4100: 50 ID mới và tim; API có 293 element / 56 mục Chuyển động. Dùng gói baseline thật với revision/fingerprint, nối thứ tự mới và giữ các hàng thư viện khác.
- Sao lưu SQL đầy đủ và 14 media, khôi phục thử 36 bảng trên schema riêng và so hash dữ liệu trước khi áp dụng. Lệnh live mới có xác nhận target cụ thể, kiểm checksum, dry-run/áp dụng/rollback; giữ nguyên guard của các lệnh QA cũ. Chạy lại ghi 0, rollback chỉ xem trước.
- Kiểm đủ 50 mẫu qua Studio, lưu/reload, preview và link quà trên DB chính bằng tài khoản tổng hợp riêng; giữ hash tất cả hàng nghiệp vụ đã có. SQL, tài khoản và cookie giữ trong thư mục private/local được gitignore.

## Released - 50 vật thể động và chuyển động nhiều dòng (2026-11-24)

- Thêm đúng 50 thiết kế vector nội bộ, năm nhóm × mười ID; tìm VI có dấu/không dấu và EN trong Thêm → Chuyển động, thumbnail tĩnh, phát thử riêng và chỉnh màu trong cùng mục.
- Canvas 4 giữ danh sách chuyển động có ID, tối đa ba dòng chính kể cả emphasis cũ; lớp vị trí/vùng bấm tách khỏi chuyển động, xuất hiện và phản hồi. Studio giữ pha từng dòng, hỗ trợ bật/tắt, tham số, phát thử/xóa, lịch sử, lưu/clone và snapshot.
- Tim mới đập hai đỉnh trong 1,8 giây và tự xoay độc lập 360°/8 giây. Giữ reader 1/2/3, sáu fixture vòng lặp cũ, A05 một lượt và snapshot đã phát hành.
- Gói riêng 51 mục có preview, revision/fingerprint, gián đoạn/chạy tiếp, chạy lại và rollback; chỉ cho phép CLI ghi MySQL QA loopback có opt-in. Seed DB mới và gói cập nhật dùng chung định nghĩa.
- Đối chiếu SHA nguồn QA với toàn bộ thay đổi từ baseline, kể cả file đã stage/commit và các contract giữ nguyên. Kiểm 50/50 Studio/preview/player, API MySQL và Admin; đo ma trận tim, kết hợp góc/opacity, reduced motion, thao tác di động, frame pacing và chi phí mở lạnh. Build/check, 767 unit và Canvas browser regression đạt; phạm vi và giới hạn thiết bị/trình duyệt được ghi trong `docs/ANIMATED_ELEMENTS_50.md`. Chưa phát hành ra môi trường người dùng thật.

## Released - Phase 2.4A Đối soát xuất bản (2026-11-24)

- API chỉ đọc số thiệp đã lưu theo mẫu và chủ thiệp trên MySQL, tách legacy và Canvas; không suy ra số lượt còn lại.
- Chặn trả lại checkout sandbox/live khác môi trường, giữ nguyên khóa giao dịch để đối soát.
- Không tiêu hao entitlement, không thay đổi dữ liệu hoặc schema; bổ sung kiểm thử trước khi áp dụng hạn mức.

## Released - Phase 2.3B Vòng đời quyền sử dụng (2026-11-24)

- Thống kê quyền live, sandbox, demo và chưa xác định; phân biệt active, revoked và inactive, với API chỉ đọc theo chủ quyền hoặc Admin.
- Dùng chung điều kiện entitlement cho kiểm tra quyền và transaction xuất bản; không cấp lại đơn demo đã thu hồi khi retry.
- Không đổi quyền lịch sử, schema, giá hoặc khóa thanh toán; cần đối soát trước khi áp dụng chính sách loại quyền thử nghiệm trong production.

## Released - Phase 2.3A Quyền sử dụng mẫu (2026-11-24)

- Tách fixture browser cho phản hồi methods rỗng/không cấp demo khỏi quyền demo được bật rõ ràng để kiểm tra cấp license về sau trong cùng luồng.
- Chỉ cấp giao dịch demo mới khi cả hai cờ demo bật, production và thanh toán đều tắt.
- API kiểm tra quyền mẫu theo người dùng đã xác thực; form legacy không suy quyền từ trạng thái đơn hàng và không quảng cáo mua thử khi chưa bật.
- Không đổi quyền đã mua, giá, số lượt xuất bản, dữ liệu thiệp hay schema MySQL. Tách kiểm soát quyền demo lịch sử và lượt xuất bản sang bước riêng.

## Released - Phase 2.2 RSVP (2026-11-24)

- Thêm xác nhận tham dự cho thiệp mời có thông tin sự kiện và mã nhận riêng hoặc tự điền tên.
- Lưu một trạng thái theo lượt nhận, kiểm tra quyền và hạn sự kiện phía server; chủ thiệp xem thống kê riêng.
- Không đổi schema MySQL, không mở RSVP trên thiệp cũ hoặc link chung không định danh.

## Released - Phase 2.1B Thông tin sự kiện (2026-11-24)

- Bổ sung nhập ngày giờ, múi giờ và địa điểm có cấu trúc cho thiệp mời hỗ trợ; không ép chuyển đổi nháp/thiệp cũ.
- Kiểm tra ngày giờ, vùng nội dung, thời hạn và chiếu dữ liệu công khai riêng, giữ tương thích trình xem cũ.
- Bảo toàn dữ liệu khi nhân bản nháp và loại thông tin sự kiện riêng khi tặng lại; RSVP sẽ triển khai sau.

## Released - Phase 2.1A Phân loại thiệp (2026-11-24)

- Phân biệt loại thiệp và dịp sử dụng; API và danh mục VI/EN có bộ lọc loại thiệp, giữ tương thích với API cũ.
- Mẫu Creator chưa xác định giữ trạng thái chưa phân loại; không đổi giá, quyền, dữ liệu thiệp hoặc snapshot đã phát hành.
- Bổ sung kiểm thử phân loại và lọc; nhập thông tin sự kiện và RSVP triển khai ở các bản tiếp theo.

## Released - Phase 1 Security & Production Stability (2026-11-24)

- Bổ sung preflight production và startup strict opt-in; giữ nguyên dữ liệu, secret và storage hiện có.
- Mặc định bảo vệ lời đáp thiệp mới, giữ quyền thiệp cũ; kiểm tra Origin, JSON MIME, URL và bảo vệ cache/index của trang thiệp Node.
- Xử lý lỗi stream ảnh, cấu hình giới hạn pool MySQL; bổ sung test và hướng dẫn Hostinger/Railway tại `docs/PHASE01_SECURITY.md`.
- 20 test mục tiêu đạt; bộ unit rộng chưa hoàn tất do dependency thiếu. Chưa nghiệm thu production.

## Released - Sửa hồi quy CI PR #26 (2026-11-24)

- Cập nhật dữ liệu kỳ vọng của test vòng đời 28 mẫu theo cấu hình người nhận mặc định của nháp Sender mới; giữ so sánh đầy đủ document, ảnh riêng, lưu/tải lại và snapshot xuất bản.
- Giữ các ca tương thích template cũ và kiểm tra retry mất ACK độc lập với phần đánh dấu cá nhân hóa mới.

## Released - Đổi dấu phân cách giao diện sang gạch ngang (2026-11-24)

- Thay dấu chấm nổi phân cách bằng `-` trong giao diện VI/EN, Studio, quyền/trạng thái, thư viện, âm thanh và các lựa chọn tương tác. Nhãn lấy từ phiên bản thư viện cũ cũng hiển thị theo quy tắc mới.
- Định dạng mẫu câu trước khi ghép tham số; giữ nguyên tên, lời nhắn, nội dung thiệp đã lưu, dữ liệu thư viện gốc, gói cập nhật có hash và các hạt chấm trang trí. Không thay ký tự `*` trong mã/công thức.
- Build/check, 757 unit tests và trình duyệt cho thiệp tương tác/lượt nhận đạt; đối chiếu 245 mẫu câu VI/EN, tên chứa dấu chấm vẫn được bảo toàn.

## Released - Ba cách ghi tên người nhận (2026-11-24)

- Lưu chế độ thủ công/danh sách/tự điền theo nháp; nhập XLSX/CSV có xem trước và lỗi dòng gốc; xuất bản một nội dung cho các link cá nhân hoặc một link chung.
- Thêm biến `{người nhận}`, ô xác nhận tên, khôi phục lượt khi thử lại, quyền theo lượt và kết quả trong Studio. Bảo toàn snapshot cũ, quyền Creator và số chưa đọc.
- Xuất bảng XLSX an toàn với tên giống công thức, link/QR và danh sách chỉ dành cho chủ. Migration 016 tương thích dữ liệu cũ; cờ bật theo chủ và dừng writer riêng với reader.
- Build/check, 757 unit, JSON/MySQL + browser và bộ Canvas regression đạt. Có ảnh, số đo trước/sau, backup/migration cục bộ và hướng quay lui tại `docs/RECIPIENT_NAMING.md`.

## Released - Sửa browser regression của CI PR #25 (2026-11-23)

- Cập nhật kiểm tra bìa Hero VI/EN theo biến thể `-catalog.svg` đang dùng, giữ kiểm tra chính xác template và thư mục ngôn ngữ.
- Ca bìa lỗi chặn đúng URL catalog và xác minh yêu cầu đã bị chặn trước khi kiểm tra giữ bìa/player hiện tại.

## Released - Chốt xác minh chuyển động và bàn phím trên bản chạy (2026-11-23)

- Xác minh 6 mục vòng lặp vô hạn revision 2 trên DB đang dùng; bảo toàn 34 bảng nghiệp vụ và 11 ảnh hiện có. Bổ sung ảnh bìa DB VI/EN đúng biến thể.
- Kiểm phím nhanh liên tiếp trong Fabric; giữ vai trò giấy hồi đáp khi sao chép, nguồn/quyền, media và lớp khóa. Build/check và 754 unit đạt; bộ kiểm kéo-thả, vòng lặp, bàn phím, lưu/tải lại và hồi quy Canvas đạt.
- Ghi nhận tổng 12 commit, backup riêng ngoài Git và bản chạy tại 4100.

## Released - Chuyển động trực tiếp và phím tắt Canvas (2026-11-23)

- Sáu element Chuyển động mặc định lặp vô hạn bằng dữ liệu keyframe; kéo-thả hoặc chèn là chạy ngay trong Studio. Tạm dừng lúc kéo, nhập chữ hoặc ẩn trang; tôn trọng giảm chuyển động, không ghi lại document theo từng khung hình.
- Có điều khiển lặp và nâng cấp rõ ràng cho element cũ; giữ nguyên snapshot quà đã phát. Gói riêng cập nhật sáu mục theo revision, giữ nguyên gói Natural v2 đã áp dụng.
- Bổ sung Delete/Backspace, Ctrl/Cmd X/C/V/D/A, di chuyển bằng mũi tên/Shift, undo/redo và lưu; có nút sao chép/cắt/dán. Không chiếm phím khi đang nhập chữ, không sửa lớp khóa hoặc vượt quyền Creator.
- Fabric nhận bàn phím trên vùng vẽ, hỗ trợ nhân bản/cắt/sao chép/dán/xóa/chọn nhiều và undo/redo tạm; chỉ chuyển thành document khi Áp dụng. Giữ ảnh riêng, artwork, binding, nguồn và policy.

## Released - Giữ đúng biến thể bìa từ DB khi đổi ngôn ngữ (2026-11-23)

- Gắn variant vào URL ảnh trước khi tạo thuộc tính dịch, giữ metadata i18n hợp lệ. Danh mục lấy đúng khung ngang và kệ mùa lấy đúng khung mùa từ cùng phiên bản DB.
- Kiểm hồi quy cả nguồn revision công khai và snapshot thư viện; thêm lượt kiểm chỉ đọc URL ảnh VI/EN và ảnh 4100 sau tải đầy đủ.

## Released - Bằng chứng bản chạy 4100 đầy đủ (2026-11-23)

- Lưu kiểm tra chỉ đọc 21 mẫu từ DB thật, VI/EN, bìa và ba cảnh; ảnh danh mục được chụp sau khi các thẻ và ảnh tải đầy đủ. Không tạo hay sửa bản ghi người dùng.

## Released - Áp dụng mẫu vào DB đang dùng và kiểm 4100 (2026-11-23)

- Cập nhật 87 mục thư viện trong momevia_dev theo snapshot/revision đã rà; backup đủ 36 bảng và 4 ảnh trước ghi. Giữ thứ tự thật, 34 bảng nghiệp vụ và byte ảnh cũ; chạy lại ghi thêm 0 mục.
- Kiểm 21 mẫu từ DB thật, VI/EN và ba cảnh bằng bàn phím trên 4100. Lưu ảnh và báo cáo; unit bổ sung đạt 746/746.
- Quy định LF cả SVG EN để build không tạo thay đổi giả trên Windows; giữ bí mật và backup riêng ngoài Git.

## Released - Mẫu quà tự nhiên · 8/8 (2026-11-23)

- Lưu bằng chứng trực quan, sổ nguồn và kết quả áp dụng trên DB đang dùng; không đưa backup riêng hoặc bí mật vào Git.

## Released - Mẫu quà tự nhiên · 7/8 (2026-11-23)

- Bổ sung kiểm hồi quy cho 21 mẫu, 243 element, ảnh tùy chọn, quyền, DB và tải trang.

## Released - Mẫu quà tự nhiên · 6/8 (2026-11-23)

- Thêm gói cập nhật theo revision, backup toàn DB, đối chiếu nội dung Admin và bảo toàn thứ tự thật.

## Released - Mẫu quà tự nhiên · 5/8 (2026-11-23)

- Giữ ảnh người gửi, nguồn/quyền qua initializer/restyle; chỉ tải dữ liệu preview khi mở.

## Released - Mẫu quà tự nhiên · 4/8 (2026-11-23)

- Giữ artwork/effect, ảnh contain, tọa độ lẻ và kiểu hồi đáp trong Studio/Fabric/trình nhận.

## Released - Mẫu quà tự nhiên · 3/8 (2026-11-23)

- Thêm bộ lọc element và đưa ảnh thư viện qua upload riêng của chủ nháp, kiểm hash và chống lặp.

## Released - Mẫu quà tự nhiên · 2/8 (2026-11-23)

- Dựng lại 21 mẫu ba cảnh và bìa danh mục/theo mùa từ cùng document.

## Released - Mẫu quà tự nhiên · 1/8 (2026-11-23)

- Bổ sung ảnh, hoa lá, chất liệu và đồ họa có nguồn/giấy phép; giữ tệp hash cũ.

## Released - Bỏ nút tạm dừng chuyển mẫu ở trang chủ (2026-11-23)

- Chỉ bỏ nút Tạm dừng/Tiếp tục dưới hình mẫu; giữ nguyên hiệu ứng, tự chuyển mẫu và ba nút chọn mẫu. Cập nhật kiểm thử theo giao diện này.

## Released - Chuyển tiếp cuộn ở biên các cột thư viện (2026-11-23)

- Cả danh sách, biểu mẫu và xem trước của Thư viện canvas/Âm thanh cho phép cuộn tiếp toàn trang khi cột đã đến đầu hoặc cuối. Khi cột còn khoảng cuộn, trang và các cột khác đứng yên.
- Kiểm bằng wheel hai hướng trên cả sáu vùng cuộn trong MySQL QA; xác minh thêm ba vùng Âm thanh trên ứng dụng local 4100, không sửa metadata Admin.

## Released - Đồng bộ riêng giao diện Âm thanh (2026-11-23)

- Dùng cùng bố cục và thành phần ba cột như các tab Canvas khác: danh sách, thông tin mục và nghe thử; thanh Lưu/Tắt hoặc Bật/Bỏ thay đổi/Nghe thử theo cùng phương pháp thao tác.
- Bỏ mã nội bộ, phiên bản và mã băm khỏi phần hiển thị âm thanh. API, bằng chứng nguồn, quyền Admin, revision và media giữ nguyên.
- Vùng thông tin và nghe thử chuyển tiếp cuộn xuống trang tại biên; danh sách vẫn giữ vùng cuộn riêng. Các quy tắc thay đổi chỉ nằm trong phạm vi tab Âm thanh.
- Nghe thử dùng bộ phát hiện có, bổ sung âm lượng và tiến độ xem thử; mở tab vẫn im lặng và chọn sẵn thông tin bài đầu tiên.
- Bỏ danh sách dịch vụ tham khảo khỏi giao diện nghe thử; chỉ giữ nguồn và giấy phép của mục đang chọn. Hai bộ lọc Loại âm thanh/Trạng thái nằm cùng hàng, giữ kích thước chạm trên mobile.

## Released - Cuộn và bố cục thư viện Admin (2026-11-23)

- Giữ các nút danh sách Canvas/Âm thanh khi chỉ đổi lựa chọn; các cột desktop cuộn độc lập và giữ bản nháp, bộ lọc, vị trí cuộn khi đổi tab.
- Giữ nhóm thông tin mở, tiêu điểm và vị trí con trỏ qua cập nhật/lưu Ctrl+S; khóa ô âm thanh trong lúc chờ phản hồi lưu để không mất chỉnh sửa mới.
- Thu gọn tab Âm thanh: chọn sẵn bài đầu tiên để hiển thị thông tin, hàng chọn gọn, biểu mẫu hai cột, bộ lọc phụ và nguồn bản quyền có thể mở rộng. Mở tab không phát/tải tệp âm và không ghi metadata.
- Sửa cùng nguyên nhân dựng lại nút trong danh sách lớp Studio; ca browser kiểm trực tiếp DOM và cuộn với hơn 30 lớp.
- Ca kiểm tra panel dùng schema MySQL QA riêng có thư viện hợp lệ, kiểm API trước UI; giữ nguyên các assertion. Kiểm JSON cũ tiếp tục chạy riêng. Không chạy migration trên DB vận hành để phục vụ ca này.

## Released - SFX và nhạc nguồn tác giả (2026-11-23)

- Bộ chọn SFX dùng 50 tệp v2 nhập từ tác giả bên ngoài, có bản thu vật thật/thiên nhiên, hiệu ứng giao diện và nhạc hiệu; giữ nguyên âm v1 đã ghim trong quà cũ.
- Thêm 50 bản nhạc theo chủ đề: 44 CC0 từ Alex McCulloch / Pro Sensory và Emma_MA, 6 bản Hàn từ Korea Copyright Commission với ghi công, có cả nhạc có lời; bộ chọn mới không dùng các vòng nhạc tự tổng hợp. Mười ID nhạc cũ vẫn đọc/phát được để không đổi quà đã gửi.
- Giữ nguồn, giấy phép, hash nguồn/đích, thời lượng đo, chỉnh sửa và credit tác giả trong repo; trình nhập chỉ tải/giải mã/cắt/chuẩn hóa, không sinh âm thay thế. Kho lưu generator tổng hợp cũ để bảo vệ các tệp đã ghim.
- Bổ sung tab Âm thanh trong thư viện Admin (`/admin/library`), giữ `/admin/music-library` để mở thẳng tab này: quản lý nhạc/SFX, tên VI/EN, chủ đề, từ khóa và ngừng chọn mới; CAS/lịch sử trên JSON và MySQL qua migration 015; giữ âm đã ghim. Các dịch vụ nhạc trả phí chưa kết nối.
- Sửa danh sách nhạc 50 mục trong cột Studio hẹp: mỗi mục một hàng, chiều cao theo nội dung và vùng cuộn riêng, tránh chữ chồng nhau.
- Hiện nguồn nhạc trong Studio và player; hiển thị đúng phút/giây cho bản dài, bảo toàn lựa chọn cũ khi mở nháp, sửa tràn ngang thanh nhạc/credit trên mobile.
- Kiểm chứng và danh mục được gom tại `docs/SYSTEM_CONTENT_INVENTORY_20261122.md`; raw downloads và công cụ QA nằm trong `local/`, không đóng gói. Chưa nghe duyệt bởi người hoặc kiểm trên thiết bị di động thật.

## Released - Canvas Mobile History V16 (2026-11-23)

- Đặt hai nút Hoàn tác/Làm lại bên cạnh vùng Canvas khi chỉnh bố cục trên mobile (320–800px), vùng chạm 48px; không làm chật header. Desktop và chế độ điền nhanh giữ nguyên bố cục.
- Đồng bộ trạng thái disabled của toàn bộ nút Undo/Redo từ cùng Canvas store, tránh tình trạng nút mobile không phản ánh lịch sử thực.
- Bổ sung nhãn VI/EN ngắn gọn, focus-visible rõ ràng và regression test cho responsive, touch target và trạng thái history.
- Không thay đổi cấu trúc tài liệu, API lưu nháp, phân quyền, thanh toán, nhạc hoặc hệ thống undo/redo hiện tại.

## Released - V15: Canvas mobile bottom sheet và keyboard accessibility (2026-11-23)

- Nâng cấp các bảng Thêm, Lớp, Thuộc tính và Cảnh trên mobile thành bottom sheet có nền che, chạm nền để đóng, tránh chạm nhầm vùng Canvas phía sau.
- Chuẩn hóa vòng focus bằng Tab/Shift+Tab; khi mở ưu tiên nút Đóng, khi đóng trả focus về nút đã mở, đóng khi đổi breakpoint và hoàn nguyên `inert` nếu rời Designer.
- Trong lúc sheet mở, chặn shortcut Undo/Redo/chỉnh lớp đi xuyên xuống Canvas; Escape đóng sheet trước thay vì huỷ thao tác nền.
- Tách logic điều hướng focus sang `mobile-sheet.js`, thêm 10 unit regression test và mở rộng browser regression ở 320/390/768px. Không thay đổi API, dữ liệu thiệp, thanh toán hoặc OAuth.

## Released - V14.1: Khắc phục browser regression Preview (2026-11-23)

- Sửa thứ tự thao tác trong `tests/browser/home.mjs`: mở hộp thoại Preview trước, đợi hiển thị rồi mới đọc CTA “Dùng mẫu”; tránh Playwright chờ 30 giây vì dialog chưa mở.
- Thêm unit guard kiểm tra thứ tự `Enter → dialog visible → CTA href` để hạn chế tái diễn lỗi trong CI. Giữ nguyên code ứng dụng, API, Canvas và dữ liệu người dùng.

## Released - V14: Xem trước và tạo thiệp liền mạch (2026-11-23)

- Bổ sung CTA “Dùng mẫu” ngay trong hộp thoại xem trước thiệp ở trang chủ và trang chi tiết, giảm thao tác đóng modal rồi tìm lại nút tạo.
- Đồng bộ URL tạo nhanh trong `template-create-url.js`, giữ `versionId` của mẫu Creator, mã hóa ID và đồng bộ lại CTA mỗi khi hero đổi slide.
- Cải thiện kích thước thao tác và responsive của toolbar xem trước; bổ sung unit test và browser regression cho ba slide. Không đổi API, dữ liệu Canvas, Auth/Zalo hay hệ thống thanh toán.

## Released - Marketing Occasion Discovery V13 (2026-11-23)

- Bổ sung bộ liên kết **Khám phá theo dịp** trên trang chủ, lấy số mẫu từ Catalog thật, ưu tiên dịp đang diễn ra và mở đúng bộ lọc `/explore?occasion=...` mà không thêm API hoặc migration.
- Tối đa 6 chip có tên và nhãn trợ năng VI/EN, vùng bấm từ 46px và cuộn ngang nội bộ trên mobile; không hiển thị số liệu giả lúc tải/lỗi và không dùng emoji.
- Tách logic chọn dịp ra module thuần, bổ sung 7 unit test và browser regression cho đường dẫn qua Explore trên nhiều kích thước màn hình. Giữ nguyên Auth, Canvas, SFX, Payment, Creator/Admin và các hiệu ứng 3D hiện hữu.

## Released - Marketing Performance V12: Data Saver & Motion (2026-11-23)

- Marketing Hero tạm dừng slideshow/teaser và chuyển nhãn điều khiển sang “Tiếp tục trình chiếu” khi trình duyệt bật `saveData` hoặc `prefers-reduced-data`; vẫn cho phép người dùng chủ động phát, nhưng không bỏ qua `prefers-reduced-motion`.
- Ngừng tilt/ánh sáng 3D và hủy animation frame khi bật tiết kiệm dữ liệu. Reveal chuyển sang hiển thị ngay, tránh nội dung bị ẩn sau khi tắt motion.
- Gom kiểm tra ưu tiên chuyển động vào `marketing/motion-preferences.js`, bổ sung test bật/tắt trong phiên và bảo toàn listener lifecycle. Không thay đổi Canvas, API, tài chính, OAuth, giao diện VI/EN hoặc nguồn ảnh/nhạc.

## Released - Sửa logo Zalo Social Login (2026-11-23)

- Thay biểu tượng Zalo giả (chữ Z) trên `/login` bằng SVG Zalo nhận diện bong bóng thoại và chữ “Zalo” được lưu nội bộ tại `web/assets/brand/zalo.svg`.
- Giữ nguyên Google, phân quyền OAuth đã cấu hình/chưa cấu hình, trang Đăng ký không có social login; bổ sung CSS và regression test, tài liệu nguồn logo.

## Released - Sửa release smoke-test thiếu bundle Interactive Cards (2026-11-22)

- Đóng gói duy nhất `database/updates/interactive-cards-20261122-v1.json` theo allowlist để bài test library rollout chạy được trong bản release độc lập; không đóng gói toàn bộ thư mục updates hoặc dữ liệu vận hành.
- Bổ sung regression test xác minh bundle có trong release manifest và từ chối đưa tệp update ngoài allowlist vào bản phát hành. Không thay đổi UI, Auth V10, database schema, dữ liệu hay logic rollout.

## Released - Auth Experience V10: tinh chỉnh social login, copy và mật khẩu (2026-11-22)

- Rút gọn phần mô tả ở `/login` để hiển thị gọn hơn trên desktop; giữ cấu trúc dark split layout và CTA chính của Momevia.
- Chỉ giữ Google/Zalo ở trang đăng nhập; bỏ hẳn khối social ở trang đăng ký để người dùng tập trung tạo tài khoản bằng email.
- Thay ký hiệu chữ cái tạm bằng inline SVG gần với nhận diện Google và Zalo, tinh gọn lại khu social login để bớt nặng giao diện.
- Giảm yêu cầu mật khẩu tối thiểu từ 10 xuống 8 ký tự ở UI, i18n, recovery flow và kiểm tra phía server; cập nhật regression test + cache-bust CSS V10. Không đổi API OAuth, session, database hay phân quyền.

## Released - Auth Experience V9: bố cục tối hai cột theo ảnh tham khảo (2026-11-22)

- Khi hợp nhất PR #22, cập nhật browser regression cho header/footer Auth V9: kiểm tra hai link điều khoản ngay trong form, đổi VI/EN ở header và kiểm tra menu mobile trên trang danh mục.
- Thiết kế lại `/login` và `/register` theo bố cục tham chiếu: nền tối tím–mận có lưới mờ, thẻ giới thiệu bên trái, form glass-card bên phải; giữ nhận diện Momevia, font Plus Jakarta Sans/Inter/Lora và chuyển động nhẹ có tùy chọn reduced motion.
- Trên trang xác thực, thu gọn site header còn logo và bộ chọn VI/EN chung, ẩn navigation/footer dài để form xuất hiện sớm hơn; các route khôi phục mật khẩu và phần còn lại của website không bị thay đổi.
- Chuyển Google/Zalo xuống sau form như bố cục tham khảo, giữ nguyên OAuth allowlist và trạng thái vô hiệu hóa khi backend chưa cấu hình; giữ link Đăng ký ngay, quên mật khẩu, điều khoản và form hỗ trợ.
- Tạo regression test V9 về layout, i18n, OAuth, responsiveness, reduced motion và cache CSS; cập nhật bài test V8 theo thứ tự UI mới. Không thay đổi API, database, mật khẩu, session hoặc quyền truy cập.

## Released - Sửa hồi quy catalog trong CI PR #22 (2026-11-22)

- Giữ DOM thiệp và ảnh bìa đã tải khi bộ lọc trả cùng nội dung, tránh thay ảnh khi chỉ đổi chữ hoa/thường của từ khóa. Bìa, bản dịch và nội dung thay đổi vẫn được cập nhật.
- Kiểm tra trình duyệt đợi bìa thực sự tải rồi xác minh cả thiệp và ảnh được giữ nguyên qua lần lọc tương đương.
- Ca lỗi/retry catalog loại bootstrap công khai khỏi HTML fixture để đi qua API thật; vẫn xác minh yêu cầu 503 và tải lại thành công.

## Released - Auth Experience V8: cải thiện form và khôi phục Google/Zalo (2026-11-22)

- Thiết kế lại Login/Register theo layout sáng, tập trung vào form một cột trên desktop và mobile, input 16px, nút 52–54px, khoảng cách/typography đồng bộ, giữ hình 3D hiện có và hỗ trợ reduced motion.
- Đưa hai lựa chọn Google/Zalo lên trước form email ở cả hai trang. Chỉ tạo liên kết `/api/auth/{provider}` khi backend xác nhận phương thức đã cấu hình; nếu chưa, hiển thị rõ trạng thái vô hiệu hóa thay vì ẩn hoàn toàn.
- Thêm nhãn VI/EN cho trạng thái OAuth và bộ chia email, loại bỏ logo phụ thuộc vào nguồn ảnh ngoài và các selector `.auth-page` legacy trùng trong `gift.css`; giữ CTA Đăng ký/Đăng nhập ngay, quên mật khẩu và quy trình xác thực phía server.
- Cập nhật regression test V7 theo contract V8 và thêm kiểm thử OAuth, accessibility, responsive và i18n. Không sửa cookie/session, database, Canvas, Payment hoặc Support API.

## Released - Hợp nhất Canvas/SFX và main cho PR #21 (2026-11-22)

- Giữ nhạc nền, SFX và dữ liệu Canvas v3 trong cùng thiết kế/quà; giữ Inspector đã tách module, bản dịch VI/EN và CSS thiệp sau khi hợp nhất hai nhánh.
- Bổ sung hồi quy cho snapshot có cả nhạc nền và âm tương tác, quyền khóa mẫu Creator, cùng các nút phát/âm lượng độc lập trên trình duyệt.

## Released - Âm thanh Canvas local (2026-11-22)

- Thêm nút âm thanh, âm khi nhấn độc lập với điều hướng, thư viện 40 WAV gốc CC0 có phiên bản/hồ sơ nguồn/hash và bộ chọn VI/EN.
- Thêm tải nguồn/tỉa trên thiết bị, waveform, mốc nhập giây, volume, xuất đoạn PCM16 mono 44,1 kHz, undo/autosave và replay upload an toàn.
- Canvas v3, migration 014, pin/quyền media cá nhân, Creator cover chỉ xử lý ảnh, làm sạch âm cá nhân khi tặng lại, backup/import/restore và công cụ kiểm kê orphan.
- Player preview/public chung mở im lặng, bật âm chủ động, một voice, chuẩn bị âm sau opt-in và hủy yêu cầu cũ. Các quà đã gửi còn đọc/phát khi tạm tắt tạo SFX mới.
- Bằng chứng, 40 âm, giới hạn trình duyệt/thiết bị và cách chạy tại `docs/SFX_LOCAL_HANDOFF_20261122.md`. Chỉ local, chưa push/deploy.

## Released - Tối ưu tải thiệp local (2026-11-22)

- Đóng gói ESM/CSS có hash, tải phần chỉnh sửa/QR/Creator/Admin theo nhu cầu, dùng metadata Catalog công khai trong HTML và tải bìa đúng viewport.
- Preview đọc riêng tài liệu VI/EN của một mẫu từ server, giữ nguồn DB, definition đã ghim và cùng player; từ chối mẫu chưa công khai.
- Giữ nguyên artwork và motion; phục vụ đúng font gốc từ local cùng giấy phép, tránh tải thừa latin-ext cho chữ Việt; nén Brotli công khai với gzip fallback.
- Sửa CSS modal/toast dùng chung và thông báo lỗi tải style có bản dịch. Kiểm thử 567 unit, Chrome đầy đủ, 96 tổ hợp, 56 ca đồng nhất CSS và 21 ca MySQL fixture.
- Ngưỡng LCP chốt theo yêu cầu là dưới 2,6 giây. Số đo, giới hạn lab và bằng chứng tại `docs/INTERACTIVE_CARDS_LCP.md`; chỉ local, không push/deploy.

## Released - Thiệp tương tác G0–G5 local (2026-11-22)

- Cải tiến Hai phong bì, Birthday Radiance và Proud of You cho thiết kế mới; thêm Lời mời bên hiên, Cuộn phim ngày ấy và Bản đồ ngày ra trường với nội dung VI/EN, artwork nguyên bản, album tùy chọn và điều hướng đọc được khi giảm chuyển động.
- Thêm tám recipe ghim phiên bản và chín cụm element trong thư viện hiện hữu; giữ một player cho Studio/preview/public, 10 loại element và các snapshot cũ.
- Bổ sung tám ảnh phong cách chụp thật nguyên bản, bóng đổ theo silhouette/bóng tiếp xúc, grain giấy, lớp lửa riêng, tua đu đưa, ảnh hạ nhẹ và thư gấp; giảm chuyển động vào trạng thái cuối, hủy motion khi rời cảnh.
- Catalog lọc dịp/bảng màu; thử Sunny Wishes ↔ Confetti trước khi tạo, hoặc tạo nháp độc lập từ draft với mapping semantic, quyền/asset, CAS và idempotency phía server.
- Gói đồng bộ thư viện 387 → 415 mục có preview, dependency, conflict theo revision, history, chạy lại và rollback; CLI chỉ cho schema QA loopback.
- Giảm tải tệp tĩnh bằng gzip, trì hoãn module thử đổi mẫu, ổn định vị trí footer khi tải và sửa reflow/vùng chạm. Album tùy chọn reset crop đúng ô khi thay ảnh, giữ quy ước ảnh/album cũ và policy Creator.
- Bàn giao local và bằng chứng tại `docs/INTERACTIVE_CARDS_G0_G5.md`. Giá ba mẫu mới là fixture 0đ, chờ quyết định sản phẩm. LCP lab còn vượt 2,5 giây; thử năm người và thiết bị thật chưa chạy. Không deploy/push/ghi production.

## Released - Auth Experience V7: thống nhất bố cục Login/Register (2026-11-22)

- Thiết kế lại Login/Register bằng layout hai cột thoáng trên desktop và form một cột khi tablet/mobile: font nhập liệu 16px, nhãn 14px, nút 54px, focus rõ, có thương hiệu Momevia trên mobile và ảnh 3D hiện có chuyển động nhẹ (tôn trọng reduced-motion).
- Giữ CTA “Đăng ký ngay”, liên kết “Đăng nhập ngay” và Quên mật khẩu. Chỉ hiển thị Google/Zalo khi thực sự được cấu hình; không đặt nút OAuth vô hiệu gây nhầm lẫn.
- Tập trung toàn bộ CSS Auth tại `auth-pages.css`, loại bỏ lớp override Auth tại `ui-polish.css`, chuẩn hóa CSS còn lại để tránh viết dồn dòng; đưa hai stylesheet vào quality gate, bổ sung kiểm thử layout, accessibility, provider và VI/EN.
- Không sửa session, xử lý mật khẩu, database, Canvas, Music Library, payment hoặc support workflow.

## Released - Auth Signup CTA & Support Locale UX (2026-11-22)

- Khôi phục liên kết “Đăng ký ngay” trên trang đăng nhập: sửa selector CSS ẩn nhầm link và đặt CTA đăng ký ngay dưới form, vẫn giữ liên kết quên mật khẩu và đăng nhập ở trang đăng ký.
- Bỏ bộ chuyển ngôn ngữ riêng trong form hỗ trợ và thông báo gửi yêu cầu thành công; nội dung vẫn dùng ngôn ngữ VI/EN của hệ thống, những hộp thoại khác không đổi.
- Bổ sung kiểm thử hồi quy markup/CSS, hành vi modal và chuyển ngôn ngữ; không sửa API, dữ liệu đăng ký hay phân quyền.

## Released - Visual System & CSS Quality V5 (2026-11-22)

- Chuẩn hóa 7 stylesheet trọng điểm (Admin Library, Template Preview, Gift Runtime, Canvas Editor, Recovery, Conflict Review và Upgrade): một khai báo CSS mỗi dòng, giữ thứ tự selector/media/keyframe và nội dung thiết kế hiện có.
- Cải thiện mức đọc ở mobile: nút Preview 14px, badge/trạng thái Admin 13px, tab Admin 14px, nút Recovery tối thiểu 44px và thanh lưu tính safe-area; không tạo thêm lớp CSS override.
- Thêm `scripts/quality/check-css-style.mjs` vào `npm run check` và 7 unit test kiểm tra mã viết dồn, thuộc tính lặp trong cùng rule, parser với string/comment, breakpoint có chủ ý và mobile typography.
- Không sửa cấu trúc Canvas, API, MySQL, payment, nhạc theo dịp, bản dịch VI/EN, font hay 3D marketing. Kiểm toán CSS theo từng nhóm để tránh hồi quy diện rộng.

## Released - Music Occasion V4: nhạc theo sự kiện và lọc song ngữ (2026-11-22)

- Bổ sung 6 bản nhạc nội bộ (sinh nhật, đám cưới, Giáng sinh, Tết dương lịch, Tết Nguyên đán, Valentine); lưu script tổng hợp sóng để tái tạo và ghi nguồn gốc tài nguyên.
- Sender lọc thư viện nhạc theo dịp, cảm xúc và từ khóa; hiển thị nhãn VI/EN cùng layout, bổ sung CSS music-occasion rõ ràng, hỗ trợ bàn phím, reduced-motion và hiệu ứng chiều sâu nhẹ.
- Giữ 4 bài nhạc cũ, cơ chế nghe thử/chỉnh âm lượng/Undo/Redo và Recipient opt-in; Canvas vẫn chỉ lưu `{ id, volume }`, không sửa schema, API, quyền Creator hoặc database.
- Thêm unit test cho audio asset, bộ lọc, i18n, giới hạn ID/URL và bản sao Canvas; cập nhật hướng dẫn kiểm thử và đánh giá source mới.

## Released - Sửa ESLint Canvas Inspector sau refactor (2026-11-22)

- Xóa biến `layout` không sử dụng trong `renderInspector()` của `designer.js` sau khi tách Inspector; giữ nguyên `props` và các kiểm tra chức năng.
- Không thay đổi schema Canvas, API, phân quyền hoặc dữ liệu thiệp.
## Released - Tách trường thuộc tính và khóa UI Canvas Inspector (2026-11-22)

- Tách dựng trường hình/sticker, tọa độ/kích thước/opacity và nút Layer khỏi `designer.js` sang `canvas-editor/inspector-fields.js` để dễ kiểm thử và bảo trì.
- Giữ nguyên `data-editor-field`, `data-editor-action`, giới hạn giá trị, VI/EN và trạng thái mở Geometry; tách quyết định khóa UI của mẫu Creator thành hàm thuần, mặc định từ chối thao tác không được cấp quyền.
- Thêm 9 unit test cho field theo loại, cảnh báo ngoài artboard, khóa quyền, thao tác Layer và tích hợp Designer. Không đổi Canvas JSON, API, thanh toán, nhạc nền hoặc quyền kiểm tra phía server.

## Released - Tách Scene/Layer Panel khỏi Canvas Designer (2026-11-22)

- Tách dựng danh sách Scene/Layers và cache thumbnail sang `features/canvas-editor/scene-layer-panel.js`, giảm trách nhiệm DOM trong `designer.js`.
- Tạo danh sách Layer từ một chỉ mục theo ID, giữ thứ tự xếp chồng, trạng thái chọn, khóa/ẩn và nhãn hỗ trợ truy cập; bỏ qua ID đã mất thay vì gây lỗi giao diện khi mở nháp cũ.
- Giữ nguyên menu thao tác Scene, focus sau đổi tên/sắp xếp, logic khóa mẫu Creator và cache thumbnail được xóa khi chuyển thiết kế.
- Bổ sung 9 unit test cho Scene/Layers; không sửa schema Canvas, dữ liệu người dùng, nhạc nền, API, MySQL, thanh toán, font hoặc VI/EN.

## Released - Tách modal xem trước và quyền chia sẻ Canvas Designer (2026-11-22)

- Chuyển hộp thoại xem trước thiệp sang `canvas-editor/preview-dialog.js`, giữ nguyên Player/Preview và thao tác sửa, bắt đầu lại, gửi thiệp; giải phóng Player khi đóng hoặc chuyển trang.
- Tách lựa chọn quyền mở/gửi/đọc quà sang `canvas-editor/gift-access-dialog.js`, bổ sung kiểm tra tổ hợp lựa chọn, mô tả quyền bằng VI/EN thực sự (không chèn dấu phẩy vào giữa các câu) và đóng an toàn khi huỷ hoặc rời Editor. Không thay đổi kiểm tra phân quyền ở backend.
- Bổ sung kiểm thử thuần cho lựa chọn quyền, bản tóm tắt link và liên kết module; giữ nguyên Canvas JSON, nhạc nền, API, giao diện VI/EN và dữ liệu người dùng.

## Released - Music Library 3.1: tìm kiếm và tách giao diện Editor (2026-11-22)

- Tách UI thẻ nhạc, bộ lọc, trạng thái chọn và âm lượng khỏi `designer.js` vào `features/canvas-editor/music-panel.js` để giảm phạm vi thay đổi khi nâng cấp Canvas.
- Sender tìm nhạc theo tên/mô tả ở VI và EN, không phân biệt dấu trong tiếng Việt, kết hợp bộ lọc cảm xúc; thông báo số kết quả hoặc trạng thái rỗng cho trình đọc màn hình.
- Giữ nguyên danh mục bốn bài, thao tác chọn, nghe thử, Undo/Redo, schema `{ id, volume }`, Recipient Player, quyền truy cập và API. Bổ sung kiểm thử i18n/metadata, xác minh CSS dễ đọc và tương thích với file cũ.

## Released - Music Library 3.0: chọn giai điệu theo cảm xúc (2026-11-22)

- Thêm hai giai điệu gốc tổng hợp `dreamy-night` và `little-celebration`, có script tái tạo và hồ sơ nguồn gốc, không dùng tài nguyên âm thanh bên thứ ba.
- Sender chọn nhạc qua thẻ với bộ lọc cảm xúc Êm dịu/Tươi vui; giữ dropdown cũ, Undo/Redo, nghe thử, âm lượng và kiểm tra ID tại server. Hỗ trợ VI/EN, focus, aria-pressed, mobile và reduced motion.
- Canvas vẫn chỉ lưu `soundtrack: { id, volume }`; Recipient không autoplay, không thay đổi API, MySQL hoặc quyền truy cập. Thêm test thư viện, audio, schema và metadata song ngữ.

## Released - Đồng bộ trạng thái phát nhạc khi thiết bị hoặc tab thay đổi (2026-11-22)

- Bộ phát nhạc cập nhật đúng nút Phát/Tạm dừng nếu audio lỗi sau khi `play()` thành công, bị dừng bằng media controls hoặc phát hết bất thường; không tự bật lại khi Promise phát đến muộn.
- Sender nghe thử trong Designer tự dừng khi tab bị ẩn; các sự kiện audio được gỡ khi huỷ trình phát, giữ nguyên chỉ phát nhạc khi người dùng chủ động chọn.
- Thêm test cho lỗi âm thanh muộn, sự kiện tạm dừng bên ngoài, retry, đóng Player và tích hợp listener theo vòng đời Editor. Không sửa schema Canvas, bản nhạc, API hoặc snapshot quà.

## Released - Âm lượng nhạc nền Canvas và trải nghiệm người nhận (2026-11-22)

- Sender chỉnh âm lượng nhạc nền từ 0–100%, có số phần trăm và nghe thử ngay khi kéo; mỗi lần thả thanh tạo một mốc Undo/Redo và bảo toàn giá trị khi đổi nhạc.
- Recipient tự chỉnh âm lượng khi mở thiệp mà không sửa bản snapshot công khai, không yêu cầu API và không autoplay; kiểm tra đầu vào trước khi cập nhật HTMLAudioElement.
- Thêm nhãn VI/EN, responsive/focus và bài test cho giới hạn âm lượng, schema công khai, không phát tự động và nhãn giao diện. Giữ nguyên các SVG thuộc PR của Lộc và toàn bộ nghiệp vụ hiện có.

## Released - Nhạc nền Canvas theo lựa chọn người dùng (2026-11-22)

- Sender có thể chọn 2 giai điệu nội bộ hoặc không dùng nhạc, nghe thử trong Designer và lưu lựa chọn vào Canvas V2; bản V1 cũ không bị sửa tự động.
- Recipient có nút Phát/Tạm dừng nhạc, không autoplay; xử lý trường hợp trình duyệt chặn âm thanh, dọn playback khi ẩn tab/đổi trang.
- Server chỉ nhận ID nhạc allowlist, không nhận URL ngoài; snapshot công khai giữ lựa chọn, tặng lại từ bố cục không sao chép nhạc cũ, policy Creator vẫn khóa các thành phần còn lại.
- Thêm MP3 tổng hợp gốc, giao diện VI/EN, `music-controls.css`, MIME audio/mpeg, kiểm thử schema/playback/HTTP và tài liệu đánh giá source mới.

## Released - Sửa hồi quy CI Canvas và MySQL của PR #19 (2026-11-22)

- Chỉ tải thư viện chỉnh sửa khi mở các trang ngoài `/g/...`; người nhận mở quà trực tiếp không phụ thuộc API thư viện hoặc tải module editor. Điều hướng từ quà sang thư viện vẫn tải cấu hình Canvas.
- Kiểm tra catalog MySQL đối chiếu đầy đủ ID với seed hiện tại, thay cho số lượng 24 đã cũ; giữ kiểm tra tạo nháp, quyền xuất bản và dữ liệu catalog không bị thay đổi.
- Giữ nguyên các assertion về request của player công khai, module được tải và khả năng xem quà khi catalog hoặc xác thực gặp lỗi.

## Released - Khôi phục ảnh bìa mẫu từ DB (2026-11-22)

- Dùng chung nguồn ảnh gốc đã kiểm hash và phông chữ nhúng cho ảnh bìa DB và ảnh bìa xuất tĩnh; khôi phục bánh sinh nhật, hai phong bì, mũ/bằng tốt nghiệp trên trang chủ và chi tiết mẫu.
- Giữ độ dày nét vector khi dựng từ cấu hình đã lưu trong thư viện, theo đúng cách dựng primitive ban đầu.
- Thêm kiểm tra ảnh bìa thực tế (ảnh nhúng, điểm ảnh và đối chiếu bản gốc VI/EN), hiệu ứng xem thử và toàn bộ tài liệu khi tạo/lưu/tải lại/xuất bản ba mẫu sự kiện.
- Không thay đổi định nghĩa mẫu, thiết kế hoặc quà đã lưu trong DB.

## Released - Rà soát luồng Admin đến canvas (2026-11-22)

- Sửa thứ tự danh sách lớp theo thứ tự xếp chồng của cảnh, giữ đúng lớp đang chọn khi sắp xếp; giới hạn lại lựa chọn cảnh/lớp khi chuyển giữa VI/EN có số cảnh khác nhau.
- Giữ nguyên thứ tự biến đổi khi sửa từng thông số keyframe; bỏ mục mới chưa lưu trở về mục đã có, không báo nhầm đã lưu.
- Đối chiếu nội dung với DB khi thử lại sau mất phản hồi của lần lưu đã commit; không ghi thêm revision và vẫn bảo vệ thay đổi khác của người sửa đồng thời.
- Xem thử mục đã tắt cùng các phụ thuộc trong bản tạm chỉ đọc; thao tác bật/lưu thật vẫn kiểm tra đầy đủ trạng thái phụ thuộc.
- Bổ sung kiểm tra trình duyệt cho mất ACK lúc tạo/sửa, chuỗi bật/tắt, VI/EN khác số cảnh, sắp xếp lớp, phiên bản canvas cũ/mới và tạo bề mặt/hạt bằng Admin.

## Released - Ngắt tunnel, HTTPS bằng chứng chỉ (2026-11-21)

- Ngắt Cloudflare theo yêu cầu; đổi `demo:https` sang chứng chỉ localhost trực tiếp trên 4110, không tạo kết nối Internet. Giữ profile/kho dữ liệu và cổng 4100.
- Server hỗ trợ `HTTPS_CERT_FILE` / `HTTPS_KEY_FILE`, kiểm tra cặp PEM trước khi mở kho dữ liệu, không hạ xuống HTTP khi sai cấu hình. Thêm kiểm thử handshake, cookie, origin và quà HTTPS.
- Chuẩn bị Caddyfile Let's Encrypt và service chạy trên VPS; chưa cấp chứng chỉ tên miền thật hay triển khai máy chủ khi chưa có thông tin đích. Chứng chỉ tự ký chỉ để thử và không được cài vào kho tin cậy.

## Released - Quản lý thư viện trong Admin (2026-11-22)

- Thêm `/admin/library` và đường dẫn trong trang Admin/menu tài khoản: tìm/lọc, thêm/sửa/nhân bản, bật/tắt Element, Hiệu ứng, Chuyển động và Bố cục bằng biểu mẫu VI/EN.
- Trình chỉnh thành phần/cảnh, bảng mốc chuyển động, cấu hình bề mặt/hạt, chọn đối tượng áp dụng và bản xem thử trực tiếp dùng chung canvas runtime.
- Xem thử chỉ đọc, giữ bản đang nhập khi lỗi mạng/xung đột phiên bản, bảo vệ thay đổi chưa lưu; kiểm tra quyền Admin ở cả giao diện lẫn API.
- Thêm kiểm tra cho 266 bản xem thử và hành trình Admin qua MySQL đến designer, gồm phụ thuộc, hai ngôn ngữ, retry, xung đột và bốn kích thước màn hình.

## Released - Thư viện canvas quản lý từ MySQL (2026-11-22)

- Lưu đầy đủ 172 element/cụm, 33 effect, 33 animation, 3 starter, 25 mẫu thiệp, 111 vector và 10 mô tả primitive trong thư viện có revision.
- Editor tải danh mục từ DB; hỗ trợ thêm mới cụm element, vector, preset, keyframe, bề mặt và hạt bằng dữ liệu, không đăng ký ID trong frontend.
- Cấu hình và đường nét được giữ kèm tài liệu; sửa/tắt thư viện không đổi nháp hoặc quà đã lưu. Có API Admin với kiểm tra revision/lịch sử và CLI quản lý tại máy.
- Kiểm thử MySQL thật qua SQL-only additions, Admin/CAS, editor, xuất bản, tải lại, đổi/tắt định nghĩa và giảm chuyển động; giữ các kiểm tra cũ của 172 element và 33 effect.

## Released - Chuyển canvas JSON sang MySQL (2026-11-21)

- Thêm importer canvas offline vào DB rỗng, sao lưu dữ liệu/ảnh, transaction và đối chiếu đọc lại; giữ nguồn gốc và ánh xạ phiên bản trùng trong DB.
- Giữ chính xác tọa độ/hình ảnh và hash bằng chuỗi JSON có kiểm tra JSON_VALID; yêu cầu migration 012 khi chạy canvas trên MySQL.
- Profile demo giữ cấu hình MySQL qua restart; backup hỗ trợ các asset Creator dùng chung tệp đã xác minh hash.
- Bổ sung kiểm tra thực trên MySQL cho 172 mẫu element, 33 effect, 18 tổ hợp hiệu ứng lặp, snapshot quà, ảnh/crop, restart và lưu/tải lại bằng trình duyệt.

## Released - HTTPS cho demo hiện có (2026-11-21)

- Thêm `npm run demo:https`, dùng lại backend 4110 và tự nhận diện profile demo cũ, giữ khóa phiên/tài khoản/nháp/quà. Link và QR lấy đúng địa chỉ HTTPS; origin kiểm tra chính xác, cookie có Secure.
- Thêm `--public-base-url` và `--profile` cho web demo; tải cloudflared chính thức có kiểm SHA-256. Khởi động lặp lại giữ URL đang chạy; dừng không xóa dữ liệu.
- Chuẩn bị quà Minh–An trên 4110/HTTPS và dừng bản thử 4116. Kiểm tra trình duyệt qua HTTPS, QR, hai nhánh và hồi quy launcher.

## Released - Tớ đoán cậu sẽ chọn… (2026-11-21)

- Thêm mẫu sinh nhật miễn phí, biểu mẫu cá nhân hóa với dự đoán A/B ổn định và hai lời kết, lưu nháp dở và kiểm tra trước khi gửi.
- Thẻ Canvas V2 cùng cảnh chỉ dựng kết quả sau lựa chọn; dùng chung cho preview/link thật, có Chơi lại, khóa chạm liên tiếp, trợ năng, giảm chuyển động và VI/EN. Snapshot giữ dự đoán khi sửa nháp; tặng lại xóa câu chuyện cũ.
- Bổ sung unit và browser qua thư viện đến xuất bản, đủ bốn nhánh. Bàn giao demo Minh–An cổng 4116 và kịch bản quay trong `docs/TO_DOAN_CAU_SE_CHON_BAN_DAU.md`; chưa triển khai production hoặc kiểm thử điện thoại vật lý/MySQL thật.

## Released - Marketing Journey mobile swipe & readable steps (2026-11-22)

- Trải nghiệm Create → Share → Open → Reply → Keep trên mobile: năm nút chuyển sang danh sách cuộn ngang với cỡ chữ 13px thay vì ép chữ 11px vào một hàng; không gây tràn ngang trang.
- Vuốt ngang trên artwork đổi bước khi vượt ngưỡng 48px và rõ ràng theo phương ngang; không chiếm cuộn dọc, không xử lý đa chạm và không tự quay vòng ở đầu/cuối hành trình.
- Đảm bảo chỉ một nút được Tab tới trong nhóm; vẫn hỗ trợ Arrow, Home, End. Thêm hướng dẫn thao tác song ngữ VI/EN.
- Bổ sung kiểm thử unit và browser cho vuốt, phím, responsive. Không thay đổi API, Canvas, database, thanh toán hoặc nội dung thiệp.

## Released - Sửa bố cục chỉ báo Hero mobile (2026-11-22)

- Điều chỉnh hàng grid của `.mkt-hero__artwork` bảo toàn chiều cao tối thiểu, tránh chỉ báo chọn thiệp lấn lên khung artwork khi không gian mobile bị giới hạn.
- Browser regression tiếp tục bắt buộc điều khiển nằm dưới khung; bổ sung số đo và `gridTemplateRows` vào lỗi để hỗ trợ chẩn đoán CI.
- Thêm kiểm thử cấu trúc CSS và assertion. Không thay đổi animation, chức năng Marketing Lab, API hoặc dữ liệu người dùng.

## Released - Marketing lab đo lặp và so sánh before/after (2026-11-22)

- Nâng `npm run perf:marketing` từ một lượt sang ba lượt cho từng tổ hợp viewport/VI/EN, có thể cấu hình 1–5 lượt bằng `MOMEVIA_PERF_RUNS`.
- Ghi báo cáo v2 gồm mẫu gốc, median/p75, số lỗi JavaScript và số lượt tràn ngang; không biến LCP/FCP thiếu thành 0.
- Thêm thẻ báo cáo `MOMEVIA_PERF_TAG` và lệnh `npm run perf:marketing:compare` để đối chiếu trước/sau cùng cấu hình, không gửi dữ liệu người dùng hoặc số liệu ra ngoài.
- Bổ sung unit test thống kê, xử lý dữ liệu thiếu và so sánh; không thay đổi frontend production/API/Canvas/database/payment. Các số đo vẫn là lab, không thay thế Core Web Vitals thực tế.

## Released - Fix browser test for desktop navigation breakpoint (2026-11-22)

- Sua race condition trong `tests/browser/home.mjs`: sau khi doi viewport tu 1024px sang 1200px, Playwright cho menu `hidden` trong DOM va `aria-expanded=false`, khong chi cho CSS an menu.
- Giu nguyen assertion va timeout 5 giay: neu listener `matchMedia` khong dong menu, bai kiem thu van fail. Khong thay doi giao dien, JavaScript production, API, Canvas hoac thanh toan.
- CI run 44931895318 da PASS build, check, npm audit, 509 unit tests; browser regression fail tai dong 67. Can chay lai CI tren GitHub.

## Released - Marketing ambient visibility & local performance lab (2026-11-22)

- Đồng bộ hai quầng sáng CSS với trạng thái Hero: dừng khi người dùng pause, preview mở, hero ngoài viewport hoặc tab ẩn; tiếp tục khi tương tác trở lại. Không sửa mẫu thiệp hoặc logic chuyển cảnh.
- Bổ sung `npm run perf:marketing` để đo TTFB, FCP, LCP, CLS, long task và tràn ngang tại máy local ở ba viewport, hai ngôn ngữ; lưu JSON vào `dist/reports`, không gửi analytics ra ngoài.
- Thêm unit test và browser regression cho trạng thái animation, số liệu thiếu, overflow; ghi rõ kết quả lab không thay thế Core Web Vitals người dùng thật. Cần xác minh Playwright/CI trên main.

## Released - Marketing pointer performance (2026-11-22)

- Gom nhiều sự kiện `pointermove` của khung 3D thành tối đa một lần tính toán theo `requestAnimationFrame`; chỉ lấy tọa độ chuột cuối cùng và đo `getBoundingClientRect()` trong frame thay vì từng sự kiện.
- Khi rời khung, ẩn tab, giảm chuyển động hoặc tháo module, hủy frame chờ và bỏ qua callback đến trễ. Giữ nguyên độ nghiêng 3D, font và VI/EN.
- Tách `latest-frame.js` dễ kiểm thử, bổ sung unit test, tài liệu hiệu năng và cơ chế hợp nhất an toàn. Chưa có số đo FPS/Core Web Vitals trên thiết bị thực tế.

## Released - Điều khiển chuyển mẫu Hero dành cho accessibility (2026-11-22)

- Bổ sung nút Tạm dừng/Tiếp tục dễ chạm cho vòng thiệp 3D ở trang chủ; dừng đồng thời progress, thiệp hé và các note nổi, giữ nguyên mẫu và khả năng chọn/xem thử thủ công.
- Nút đổi nhãn VI/EN theo ngôn ngữ đang chọn và giữ trạng thái khi người dùng chuyển ngôn ngữ. Khi hệ điều hành bật giảm chuyển động, autoplay đã tắt nên ẩn điều khiển không cần thiết.
- Bổ sung unit test và browser regression; không sửa API, lưu trữ, quyền truy cập, JSON Canvas hoặc giao dịch. Cần xác minh build/CI sau khi áp dụng.

## Released - Thiệp sinh nhật, đám cưới và tốt nghiệp (2026-11-21)

- Ưu tiên ba mẫu thiệp ảnh song ngữ trên trang chủ và trong thư viện. Thêm câu chuyện ảnh nhiều trang và cho phép hiệu ứng chúc mừng lặp độc lập theo từng cảnh.
- Đồng bộ thanh tiến trình với vòng xoay mẫu. Người xem có thể bấm vào thanh để chuyển thẳng tới thiệp muốn xem.

## Released - Header responsive dễ đọc trên laptop (2026-11-21)

- Ở 901–1150px, chuyển các link dài của header sang menu thu gọn có chữ 15px thay cho ép liên kết 12px; giữ viewport không tràn ngang, gồm trường hợp 1024px.
- Bổ sung navigation landmark có nhãn i18n, focus-visible và 48px vùng chạm; có chuyển động mở ngắn, tắt khi người dùng chọn giảm chuyển động.
- Tự đóng menu khi cửa sổ trở lại desktop rộng, bảo toàn trạng thái `aria-expanded` và focus hợp lệ.
- Bổ sung browser regression cho hai ngôn ngữ, mở/đóng bằng Escape, typography và resize. Không chỉnh API, dữ liệu quà, Canvas, thanh toán.

## Released - Fix brand navigation overflow (2026-11-21)

- Sửa xung đột độ ưu tiên CSS của menu laptop 901–1150px: giữ cỡ chữ responsive 12px thay vì bị `brand-system.css` đặt lại thành 14px.
- Giữ nguyên bài kiểm thử `tests/browser/home.mjs` yêu cầu không tràn ngang ở viewport 1024px. Không ẩn overflow của trang và không thay đổi Canvas, API, dữ liệu hay logic thanh toán.
- Build và browser regression trên GitHub CI/CD cần được xác nhận sau khi áp dụng.

## Released - Brand typography, responsive UI và đánh giá bảo mật (2026-11-21)

- Chuẩn hóa font hệ thống theo Plus Jakarta Sans (display), Inter (body, navigation), Lora (serif); tải stylesheet Inter/Plus Jakarta Sans ở `web/index.html` cho cả trang chủ và các route, thay vì chỉ nạp trễ ở các route khác. Lora dùng `@font-face` từ tài nguyên có sẵn trong project.
- Thêm `web/css/brand-system.css`: typography dễ đọc, màu tương phản, thẻ điều hành, CTA người nhận, focus và chuyển động 3D nhẹ chỉ trên thiết bị hỗ trợ hover. Tôn trọng `prefers-reduced-motion` và không áp dụng quy tắc mới lên nội dung thiệp Canvas do người dùng tự thiết kế.
- Bổ sung unit test kiểm tra font, CSP cho nguồn font, cấu trúc CSS và bảo toàn giao diện song ngữ. Không thay đổi API, dữ liệu, thanh toán, role hoặc schema Canvas.
- Đánh giá source/kiến trúc/bảo mật được ghi trong tài liệu `docs/CODE_REVIEW_20261121.md`. Kiểm thử sản phẩm, Core Web Vitals và browser thực tế vẫn phải chạy ở môi trường có đủ dependency.

## Released - Tích hợp main vào mẫu sự kiện (2026-11-21)

- Giữ đầy đủ nhật ký của cả hai nhánh khi giải quyết conflict PR #17.
- Cập nhật browser regression Creator theo bố cục mẫu sự kiện đứng trước; kiểm tra đúng ba mẫu đầu, vị trí bộ sưu tập mùa lễ phía sau và khả năng cuộn tới/mở bộ sưu tập trên mobile.

## Released - Hai note lệch nhịp nhẹ (2026-11-21)

- Note bên phải bắt đầu mỗi nhịp muộn hơn bên trái khoảng 300ms, vẫn dịch/nghiêng nhẹ và kết thúc cùng vị trí trong chu kỳ 5 giây để không giật khi lặp.
- Giữ lớp nổi phía trước, một phần trong/ngoài viền, chọn mẫu và pause/reduced motion.
- Build, check và browser trang chủ VI/EN ở 7 kích thước đạt; kiểm tra vị trí thực của hai note ở cùng mốc thời gian xác nhận lệch nhịp, vẫn nhỏ và giữ chu kỳ 5 giây.

## Released - Làm mềm chuyển động hai note (2026-11-21)

- Bỏ nhịp nhích nhanh ban đầu: note trôi về trong 2 giây, nghỉ nhẹ rồi trôi ra trong 2 giây cuối. Giảm biên độ còn 1–3px và tối đa 0,6 độ.
- Giữ chu kỳ 5 giây, lớp nổi phía trước, vị trí vắt qua viền và các cơ chế chọn mẫu/pause/reduced motion.
- Build, check và browser trang chủ VI/EN ở 7 kích thước đạt; kiểm tra chuyển động note, lớp phía trước, pause/resume và giảm chuyển động.

## Released - Note chuyển động theo nhịp thiệp (2026-11-21)

- Hai note nghiêng tối đa 1 độ và dịch nhẹ 2–4px theo đồng hồ 5 giây của thiệp, dừng/tiếp tục cùng preview và hỗ trợ giảm chuyển động.
- Giữ note vắt qua viền và nổi phía trước thiệp chính theo lựa chọn cuối; không thay đổi vị trí nghỉ, lớp cắt thiệp hoặc thanh chọn mẫu.
- Build, check, 459 unit tests và test:browser đạt; browser kiểm chứng độ dịch nhỏ, chu kỳ chung 5 giây, pause/resume, lớp hiển thị phía trước và chế độ giảm chuyển động.

## Released - Giữ note ngoài khung, chỉ cắt thiệp (2026-11-21)

- Tách lớp cắt viền dành riêng cho các thiệp; hai note trở lại vị trí vắt qua mép khung. Trên điện thoại chỉ nhô nhẹ để chữ vẫn nằm trong màn hình.
- Thêm nhòe nhẹ 1–2px vào lúc hé/chuyển thiệp, về nét hoàn toàn khi dừng; giữ chu kỳ 5 giây, hai giây hé mẫu và xoay 1,2 giây. Giảm chuyển động không dùng nhòe.
- Build, check, 459 unit tests và test:browser đạt; có kiểm tra hai note vắt qua viền, lớp cắt riêng, mức nhòe và trở về nét. Đã rà ảnh desktop/320px trong `local/hero-templates/floating-notes-*.png`.

## Released - Hé thiệp trong hai giây cuối (2026-11-21)

- Giữ chu kỳ mỗi mẫu đúng 5 giây; từ giây thứ 3, mẫu tiếp theo hé dần ở phía sau bên phải theo cùng đồng hồ với thanh tiến trình.
- Chuyển xoay chậm lại thành 1,2 giây với nhịp ease-in-out, tiếp nối ngay vị trí đang hé thay vì quay về điểm xuất phát. Giữ chọn mẫu bằng thanh, pause/resume khi xem preview và giảm chuyển động.
- Cắt toàn bộ thiệp, bóng và họa tiết vượt viền bo góc của khung; đưa hai nhãn nổi vào trong viền để giữ nội dung dễ đọc.
- Đã kiểm tra nhịp 3+2 giây, nối tiếp góc đang hé, xoay 1,2 giây, VI/EN, chọn mẫu và pause/resume bằng browser; build, check, 459 unit tests và test:browser đạt. Rà thêm khung cắt viền ở 7 kích thước 320–1614px; ảnh soát ở `local/hero-templates/peek-clipped-*.png`.

## Released - Chuyển thiệp theo cung tròn (2026-11-21)

- Giữ nguyên khung xem ở trang chủ: thiệp cũ xoay ra bên trái, thiệp mới đi theo cung tròn từ góc phải phía dưới lên vị trí hiện tại. Cả viền giấy và bóng thiệp chuyển cùng ảnh trong 600ms, chỉ dùng transform/opacity.
- Giữ tiến trình 5 giây, chọn mẫu bằng thanh, preview đúng mẫu, giảm chuyển động và khả năng ngắt chuyển cảnh khi chọn liên tiếp.
- Build, check, 459 unit tests và test:browser đều đạt; browser xác nhận hướng xoay, vị trí thiệp mới phía trước khi lặp cuối → đầu và đường đi trên khung điện thoại. Ảnh soát giữa/cuối chuyển động nằm trong `local/hero-templates/`.

## Released - Tiến trình chuyển mẫu ở trang chủ (2026-11-21)

- Thanh đang chọn chạy từ trái sang phải trong 5 giây; chính thao tác hoàn tất tiến trình kích hoạt mẫu kế tiếp, không dùng hai bộ đếm riêng.
- Bấm thanh bất kỳ để chọn mẫu và đếm lại từ đầu; dừng/tiếp tục cùng tiến trình khi mở preview, ẩn tab hoặc rời vùng hiển thị. Chế độ giảm chuyển động vẫn cho chọn mẫu thủ công.
- Kiểm chứng build, check, 459 unit tests và bộ test:browser; có kiểm tra tiến trình chạy thật trên khung điện thoại, nửa thanh, tự chuyển đủ vòng, chọn lại thanh và tiếp tục sau preview/rời màn hình.

## Released - Thanh chọn mẫu và demo cập nhật theo file (2026-11-21)

- Đưa ba vạch chọn mẫu ra dưới khung thiệp, bỏ nút tạm dừng; bìa tự chuyển kể cả khi đang rê chuột hoặc giữ focus. Giữ preview đúng mẫu và hỗ trợ giảm chuyển động.
- Demo lấy mã mới mỗi lần khởi động và mặc định theo dõi file; tự tải lại trang giới thiệu/thư viện khi an toàn và khởi động lại backend thử khi mã backend đổi. Giữ tài khoản, phiên, ảnh, nháp và quà demo; không tự tải lại trang đang chỉnh thiệp.
- Đã kiểm chứng build, check, 459 unit tests, test:templates, test:browser và test:demo:browser. Kịch bản demo dùng dữ liệu cô lập, xác nhận cập nhật trình duyệt, giữ preview/Canvas đang mở và giữ snapshot/nháp sau restart.

## Released - Ba mẫu thiệp luân phiên ở trang chủ (2026-11-21)

- Khung xem thử đầu trang luân phiên thiệp cưới, sinh nhật và tốt nghiệp mỗi 5 giây; chuyển bìa bằng opacity/transform, giữ nguyên kích thước khung.
- Thêm nút chọn mẫu, dừng/tiếp tục và nhãn VI/EN; mở preview đúng mẫu đang hiển thị. Dừng tự động khi đang xem preview, rê chuột, dùng bàn phím, rời vùng hiển thị hoặc ẩn tab; tôn trọng giảm chuyển động.
- Kiểm chứng build, check, 455 unit tests, test:templates và test:browser trên dữ liệu cô lập; kiểm tra trang chủ VI/EN ở 7 kích thước 320–1614px. Kiểm tra chuyển ảnh, chọn mẫu, preview, pause/resume và ảnh lỗi bằng Chrome; chưa đo trên điện thoại thật.

## Released - Recipient Image Loading & Resilience (2026-11-21)

- Tách vòng đời tải ảnh của Canvas Player vào `image-state.js`, gắn listener trước `src` để bắt cả lỗi ảnh từ cache; không thay đổi allowlist URL hoặc API.
- Có trạng thái loading/ready/error và placeholder dịch VI/EN; `AbortSignal` ngăn phản hồi ảnh thuộc cảnh đã rời đi làm thay đổi DOM.
- Ưu tiên ảnh nội dung đầu tiên của cảnh, giữ ảnh còn lại ở chế độ lazy; giảm chuyển động shimmer theo `prefers-reduced-motion`.
- Bổ sung 5 unit test cho ảnh cache, lỗi sớm, ưu tiên tải, abort và DOM đã tháo; tài liệu `docs/RECIPIENT_IMAGE_RESILIENCE.md`.
- Không thay đổi dữ liệu Canvas, quyền truy cập, thanh toán hay metadata của quà; phải kiểm thử browser/mobile và CI trên môi trường triển khai.

## Released - Recipient Canvas Player Navigation & Mobile UX (2026-11-21)

- Sửa browser regression Canvas: xác minh focus qua `node.ownerDocument.activeElement` trong callback Playwright, không tham chiếu biến DOM toàn cục từ Node.js.

- Tách điều hướng cảnh công khai và bản preview sang `scene-navigation.js`; giữ nút DOM qua các lần chuyển cảnh để không tái tạo listener/focus không cần thiết.
- Bổ sung thanh tiến trình cảnh có ngữ nghĩa native `progress`, nhãn Việt–Anh và trạng thái cập nhật theo cảnh hiện tại; với thiệp một cảnh, thanh tiến trình được ẩn.
- Hỗ trợ điều hướng focus bằng ArrowLeft/ArrowRight, Home/End mà không tự mở hoặc bỏ qua cảnh; các nút vẫn hoạt động khi bấm/chạm như trước.
- Tối ưu danh sách cảnh dạng cuộn ngang/snap trên mobile, highlight cảnh hiện tại, nút tối thiểu 44px và giảm chuyển động khi người dùng yêu cầu.
- Thêm unit test cho điều hướng, bàn phím, tên cảnh, i18n và browser regression cho tiến trình cảnh trong `canvas-expanded.mjs`.
- Không thay đổi Canvas JSON, quyền truy cập, nội dung người dùng, hiệu ứng 3D hiện có, thanh toán hoặc API. CI/browser thực tế cần xác minh sau khi áp dụng.

## Released - Sender Sharing & Recipient Journey UX (2026-11-21)

- Dashboard Sender có điều hướng nhanh tới bản nháp, quà và đơn hàng, tái sử dụng `roleQuickLinks` và ngữ nghĩa khu vực thống nhất với Admin/Creator.
- Trang chia sẻ của Sender có hướng dẫn 3 bước, nhấn mạnh liên kết lời mời khi quà giới hạn truy cập; vẫn dùng quyền và URL từ API hiện có.
- Trình xem thiệp legacy bổ sung tiến trình mở 3 bước, cập nhật ARIA và focus bằng module `recipient-journey.js`; không đổi Canvas JSON, quyền truy cập, nội dung lời chúc hoặc cơ chế gửi phản hồi.
- Bổ sung nhãn VI/EN, giao diện responsive, hiệu ứng nhẹ có `prefers-reduced-motion` và kiểm thử cho luồng mở quà.
- Không thay đổi API, database, thanh toán; Canvas public player mới không bị sửa trong đợt này.

## Released - Creator review feedback visibility & CI regression (2026-11-21)

- Hiển thị phản hồi yêu cầu sửa mẫu của Admin ở khu vực thông báo độc lập trên trang Creator, liên kết tới danh sách mẫu; chỉ lấy phiên bản mới nhất để tránh hiển thị yêu cầu đã xử lý.
- Giữ nguyên thông tin gốc và escape an toàn lý do duyệt; tái sử dụng khóa VI/EN có sẵn, không làm thay đổi trạng thái mẫu hoặc API.
- Cập nhật Canvas/MySQL browser regression để kiểm tra lý do sửa mẫu thực sự hiển thị, thay vì chỉ tồn tại trong DOM; thêm unit test về phiên bản và XSS.
- Không sửa dữ liệu, Canvas JSON, thanh toán hoặc migration; CI trên GitHub cần được xác nhận sau khi áp dụng.

## Released - Role Workspace Navigation & Dashboard Accessibility (2026-11-21)

- Thêm module dùng chung `role-workspace.js` cho điều hướng nhanh và số lượng bản ghi đã tải của Admin/Creator; không hiển thị số lượng tải được như tổng toàn hệ thống.
- Cải thiện trang Admin: phân chia rõ khu kiểm duyệt và yêu cầu hỗ trợ, liên kết nhanh sang giám sát thanh toán, tiêu đề có `aria-labelledby` và trạng thái tải thiếu minh bạch.
- Bổ sung liên kết nhanh Creator tới tạo mẫu, thư viện và báo cáo doanh thu; không hiển thị quyền Creator với tài khoản Sender.
- Thêm `role-workspace.css` theo token chung, giao diện responsive, focus-visible, vùng bấm 44px và hỗ trợ reduced motion; UI VI/EN dùng cùng layout.
- Thêm 14 khóa từ điển và 8 bài kiểm thử UI, phân quyền, đường dẫn nội bộ và dữ liệu không đầy đủ. Không thay đổi API, migration, Canvas JSON, thanh toán hoặc Refund Review.

## Released - Global Shell UX & Refund Queue Resilience (2026-11-21)

- Sửa hai chuỗi tiếng Việt cố định trong giao diện App Shell: thông báo đối soát thanh toán và alt ảnh xem trước; chuyển VI/EN ngay tại trang bằng hệ thống i18n.
- Bổ sung cơ chế yêu cầu chỉ đọc mới nhất cho hàng đợi Refund Admin, chống phản hồi API cũ ghi đè bộ lọc mới; hiển thị trạng thái tải/lỗi không xóa danh sách đang xem.
- Chuẩn hóa nhãn trạng thái, vùng bấm 44px, focus-visible và reduced motion cho Refund Queue; mở rộng `npm run i18n:audit` và kiểm tra chặn chuỗi tiếng Việt hardcode trong `app/main.js`.
- Thêm kiểm thử unit và tài liệu `docs/GLOBAL_SHELL_UX_I18N.md`. Không thay đổi database, API, quyền, giao dịch hoặc dữ liệu Canvas.

## Released - Designer History i18n & Fabric UI Tokens (2026-11-21)

- Chuẩn hóa 28 khóa VI/EN cho nhãn và lịch sử thao tác Canvas Designer; tên thành phần trong thông báo thêm element lấy từ từ điển nhưng không sửa dữ liệu mẫu đã lưu.
- Thêm `npm run i18n:audit` để lập danh sách ứng viên chuỗi tiếng Việt trên các trang và Canvas; `npm run check` chặn chuỗi UI tiếng Việt mới trong `designer.js` ngoài sáu giá trị nguồn được giải thích.
- Chuẩn hóa token focus, biên panel, thời gian tương tác và vùng bấm tối thiểu 44px cho Fabric Quickbar, Inspector và Style Properties; giữ `prefers-reduced-motion`.
- Thêm 5 bài kiểm thử chuyên biệt và `docs/I18N_AUDIT.md` nêu rõ phần đã kiểm chứng và giới hạn. Không đổi Canvas schema, dữ liệu người dùng, API, database, thanh toán hay quà đã phát hành.

## Released - Fabric Quickbar & Style Properties i18n (2026-11-21)

- Chuyển nhãn nút, tooltip, `aria-label`, trạng thái và thông báo lỗi của Quickbar/Style Properties sang VI/EN theo cùng giao diện, đổi ngôn ngữ ngay trong Fabric Studio.
- Giữ nguyên ID action/field, tên lớp do người dùng tạo, giới hạn geometry, quyền chỉnh sửa và thao tác Áp dụng/Hủy; không thay đổi database, thanh toán hay định dạng Canvas.
- Củng cố responsive cho nhãn tiếng Anh dài, bổ sung kiểm thử khóa dịch, thao tác và trạng thái panel; ghi chú phạm vi kiểm tra vẫn cần browser CI.

## Released - Fabric Inspector i18n và quy trình CHANGELOG (2026-11-21)

- Chuyển nhãn, thông báo và lỗi hiển thị của bảng thuộc tính Fabric Studio sang hệ thống VI/EN dùng chung; đổi ngôn ngữ ngay trong dialog mà không sửa bản nháp, geometry hoặc Undo/Redo.
- Giữ nguyên tên lớp và nội dung do người dùng nhập, escape an toàn qua DOM `textContent`; cải thiện nhãn dài trên điện thoại.
- Thêm `npm run changelog:check` để phát hiện commit có sửa source nhưng quên đưa `CHANGELOG.md` vào staging; quy trình áp dụng chung khi phát triển song song trên `main`.
- Bổ sung unit test cho bản dịch Fabric Inspector, kiểm soát lỗi UI và quy tắc changelog; không thay đổi API, database hay thanh toán.

## Released - Tổng hợp các đợt phát triển đã tích hợp (2026-11-21)

- Bổ sung quản lý doanh thu Creator/Admin, đối soát ngoại lệ, xuất CSV theo quyền và kiểm soát công thức khi mở CSV.
- Bổ sung Refund Review: hồ sơ yêu cầu, lịch sử xử lý Admin, kiểm tra gửi lại khác nội dung và hàng đợi có lọc/phân trang; không tự hoàn tiền hoặc chi trả Creator.
- Nâng cấp hành trình marketing và bản dịch Canvas Designer/Recovery Center, bao gồm thư viện 172 phần tử; tách module hiển thị và tìm kiếm thư viện.
- Cập nhật kiểm thử trình duyệt cho Journey 3D, Fabric image load và route mock Refund; các bản cập nhật trước đã có lần CI/CD PASS trên `main`.

## Released - Tiếng Việt và tiếng Anh trên web (2026-11-20)

- Dùng chung lựa chọn ngôn ngữ cho trang chủ, mẫu có sẵn, tạo bản nháp, thông báo lỗi API và khôi phục tài khoản. Giữ đúng ngôn ngữ khi xem trước thiệp.
- Khôi phục điều hướng của người gửi và chuyển thao tác bàn phím đến đúng cảnh tương tác khi xem thử.

## Released - Phase 6.3b: Read-only Conflict Review (2026-11-20)

- So sánh song song bản Canvas đang mở và bản được tải từ máy chủ ở chế độ chỉ đọc: phiên bản, tên, cảnh, layer, ảnh, bindings và thiết lập khác.
- Nhận biết thay đổi nội dung layer ngay cả khi tổng số layer không đổi; khu vực cá nhân hóa chỉ hiển thị tối đa 8 mục để không tràn giao diện.
- Tiếp tục dùng API GET, quyền owner, CAS và hộp xác nhận tải bản máy chủ hiện có; không thêm chức năng merge hoặc ghi đè mới.
- UI responsive, bàn phím/ARIA, từ điển tiếng Việt/tiếng Anh và unit tests; không chỉnh sửa session.js hoặc repository.

## Released - Phase 6.1a: Designer Modularity & Release Safety

- Tách cấu hình thanh công cụ, tiện ích hiển thị/zoom và bộ chọn ảnh từ `designer.js` thành module độc lập `designer-helpers.js`, không thay đổi API hoặc state.
- Củng cố chính sách loại trừ source/release cho chứng chỉ, private key, file credentials, cấu hình riêng và bản sao dữ liệu; giữ migration SQL cùng license hợp lệ.
- Bổ sung kiểm thử hồi quy hành vi UI và release-safety; verifier từ chối thư mục `node_modules`/`data` lạ trong gói, kể cả thư mục rỗng. Không thay đổi API hoặc quyền nghiệp vụ.
- Đây là đợt 6.1a; chưa refactor toàn bộ file Designer, chưa tuyên bố đạt pentest/production.

## Released - Canvas V2 và trình đọc thiệp (2026-11-19)

- Mở rộng Canvas Designer lên 100 thành phần và 24 hiệu ứng. Trình đọc thiệp hỗ trợ tài liệu V2 và công cụ sao lưu kiểm tra dữ liệu V2 trước khi khôi phục.
- Phục vụ mô-đun Fabric Studio với kiểu nội dung JavaScript để trình duyệt tải đúng.

## Released - Phase 6.0b: Contextual Style Properties (2026-11-19)

- Bổ sung panel kiểu dáng theo loại đối tượng trong Fabric Studio và Inline Canvas.
- Văn bản: màu chữ, font token, cỡ chữ, căn lề, giãn dòng; hình khối: màu nền/viền, độ dày viền, bo góc; ảnh: opacity.
- Chỉ cập nhật bản nháp sau khi Áp dụng, kiểm tra allowlist, schema V1/V2, quyền Creator, lớp bị khóa, scene ID và thông số không hợp lệ.
- Mobile: panel thu gọn, nút tối thiểu 44px, CSS tách module, không emoji, không thay đổi API/DB.
- Bốn file local modified từ source gửi ngày 19/11 chỉ khác định dạng; cung cấp công cụ hoàn nguyên riêng có checksum, không tự động ghi đè.

## Released - Phase 6.0a: Contextual Canvas Quickbar

- Thêm công cụ chỉnh nhanh theo lớp đang chọn: di chuyển, xoay 15°, căn giữa ngang/dọc.
- Phím mũi tên 1px, Shift + mũi tên 10px; không can thiệp khi nhập nội dung.
- Giữ quyền lớp, chính sách Creator, document Momevia, khả năng Hủy/Áp dụng và giao diện mobile.
- Không chỉnh sửa các file main.js, api.js, library.js, session.js đang modified ngoài phạm vi.
## Released - Phase 5.9: Fabric Contextual Inspector

- Chọn layer Fabric và chỉnh X/Y, chiều rộng, chiều cao, góc xoay; căn giữa ngang/dọc.
- Inspector chỉ đổi đối tượng tạm, không sửa bản nháp trước khi chọn Áp dụng.
- Giữ khóa lớp, quyền Creator, kiểm soát dữ liệu và cơ chế Undo/Redo hiện tại.
- Không thay đổi API, schema, source ảnh hoặc 4 module có chỉnh sửa local ngoài phạm vi.
## Released - Phase 5.8: Inline Fabric Workspace

- Chỉnh sửa trực tiếp trong Canvas Designer bằng Fabric.js, vẫn giữ Fabric modal cũ.
- Chọn layer, kéo, xoay, resize, sắp thứ tự, căn chỉnh; Áp dụng/Hủy theo document gốc.
- Chặn thay đổi chéo khi session đang mở; kiểm tra revision và quyền Creator trước khi ghi.
- Giữ schema Momevia, Undo/Redo, không lưu Fabric JSON; CSS và kiểm thử tách module.
## Released - Phase 5.5: Expanded Elements & Canvas Discovery (2026-11-19)

- Thêm 48 hình vector nội bộ thuộc sáu chủ đề; Canvas Library tăng từ 124 lên 172 elements, bảo toàn 100 mục gốc và 24 hình Phase 5.4.
- Bộ lọc Tất cả / Theo dịp / Mới thêm / Vừa dùng, tìm kiếm không dấu, thống kê kết quả và thông báo khi không tìm thấy hình.
- 12 element dùng gần nhất chỉ lưu ID vào localStorage nếu trình duyệt cho phép, không lưu dữ liệu cá nhân hoặc nội dung thiệp.
- Tối ưu Canvas library trên desktop/mobile bằng CSS độc lập, focus-visible và prefers-reduced-motion; không thêm dependency, không sử dụng emoji.
- Cập nhật test API/UI và kiểm thử schema, quyền Creator, preview SVG, Undo/Redo, giữ tương thích thiệp V1/V2.

## Released - Canvas 100: Crop Quick Focus (Phase 5.3 integration)

- Giữ nguyên 100 Elements, 24 hiệu ứng và schema V1/V2 sau khi hợp nhất cập nhật Canvas mới.
- Bổ sung bảng chín vị trí trọng tâm trong crop Inspector cho ảnh thường và ảnh nằm trong khối tương tác; không lưu lại ảnh gốc.
- Bảo toàn quyền chỉnh sửa Creator, Undo/Redo, autosave; nút crop có tên truy cập và điều khiển bàn phím.

## Released - Fabric Precision Align (Phase 5.2)

- Chọn nhiều layer bằng checkbox, căn trái/giữa/phải/trên/dưới và chia đều khoảng cách.
- Chỉ tịnh tiến bounding box Fabric, bảo toàn góc xoay, hành động và quyền Creator.
- CSS độc lập, ARIA và unit tests; không migration hoặc thư viện mới.

## Released - Fabric Workspace (Phase 5.1)

- Thêm Layer Panel trên Fabric Studio, đổi thứ tự/ẩn hiện có lưu, khóa thao tác tạm và snap tâm/biên.
- Giữ nguyên schema v1, quyền Creator và renderer người nhận; kiểm tra patch hợp lệ bằng unit tests.
- CSS riêng cho workspace, hỗ trợ mobile, ARIA và prefers-reduced-motion.

## Released - Fabric Studio nâng cao (Phase 5 beta)

- Tích hợp Fabric.js (MIT) dưới dạng công cụ thiết kế nâng cao tùy chọn: di chuyển, xoay, thay kích thước và căn chỉnh lớp chữ/hình/ảnh.
- Mọi thay đổi được chuyển về Canvas schema gốc và đi qua kiểm tra quyền sửa cùng cơ chế Undo/Redo/autosave; không ảnh hưởng trình phát quà.
- Tách CSS, giữ vendor JavaScript cục bộ và kèm license trong release; bổ sung kiểm thử adapter.

## Released - Phase 4: Viral Templates & Recipient Conversion (2026-11-19)

- Thêm 10 mẫu vector Momevia Originals miễn phí trong đợt marketing (4 mùa lễ 2026–2027, 6 mẫu cảm xúc), thành 24 mẫu tích hợp. Mỗi mẫu có 3 cảnh Canvas, tùy chỉnh tên người nhận/người gửi/lời nhắn; không dùng emoji hoặc ảnh stock.
- Chèn các ID mẫu còn thiếu vào Catalog JSON/MySQL, không ghi đè mẫu đã tồn tại hoặc snapshot quà đã gửi. Không yêu cầu migration mới.
- Thêm khu vực mẫu theo mùa trên /explore; mẫu vẫn tìm được quanh năm.
- Gắn CTA “Tạo thiệp của riêng bạn”, “Khám phá thêm mẫu” và “Tạo bằng Momevia” trên cả Legacy Gift và Canvas Gift. Link không mang invite token.
- Tách CSS thành seasonal-catalog.css và recipient-viral.css, thêm SVG preview và regression tests.

## Released - Tặng lại thiệp và theo dõi lời đáp (2026-11-18)

- Khi tặng lại, người gửi bắt đầu với nội dung mới. Hộp thư phân biệt lời đáp đã đọc và chưa đọc. Giữ các nút thao tác bên trong thẻ thiệp trên điện thoại.
- Bổ sung lệnh chạy migration MySQL tự động. Migration `007` lưu báo cáo hỗ trợ và `008` lưu trạng thái đọc lời đáp.

## Released - Marketing UI & Payment Status (2026-11-18)

- Nâng cấp trang chủ phục vụ marketing: lợi ích thật, mô tả tương tác, FAQ và CTA rõ ràng.
- Tách CSS mới theo thành phần, breakpoint và màn hình thanh toán; SVG Lucide (ISC/MIT), không dùng emoji.
- Trình bày trạng thái đơn hàng pending/paid và cảnh báo không thanh toán lại khi chưa được provider xác nhận.
- Bổ sung kiểm thử nội dung, chống tràn mobile, giảm chuyển động và tài liệu giấy phép open source.
- Chưa mở API hủy/retry/refund tự động; yêu cầu kiểm thử merchant sandbox và quy trình đối soát tiền chuyển muộn.

## Released - Identity Recovery & Admin Payment Operations (2026-11-18)

- Cho phép tài khoản email chưa xác minh yêu cầu đặt lại mật khẩu bằng mã 8 chữ số gửi đến chính hộp thư đăng ký; khi xác nhận hợp lệ, xác minh email, thay mật khẩu và vô hiệu hóa phiên cũ qua `credentialVersion`.
- Giữ mã một lần, hạn 15 phút, giới hạn thử nhập sai, giới hạn gửi lại và thông báo yêu cầu reset không tiết lộ sự tồn tại tài khoản.
- Thêm màn hình `/admin/payments` cho Admin để xem tối đa 100 đơn pending trên 30 phút, lọc/tìm mã đơn, xem nhật ký đối soát. Dùng các API read-only của Phase 2A; không thêm endpoint hủy/hoàn tiền/tự đánh dấu đã thanh toán.
- Bổ sung các unit test và mở rộng recovery integration journey cho tài khoản chưa xác minh; không yêu cầu migration mới.

## Released - Payment Lifecycle Phase 2: Admin reconciliation review (2026-11-18)

- Thêm migration `009_payment_reconciliation_audit` để lưu metadata lần truy vấn provider (không lưu token/chữ ký/response body).
- Admin có API **chỉ đọc** để xem giao dịch chờ trên 30 phút và lịch sử đối soát; không có API tự đánh dấu paid hoặc mở khóa retry.
- Ghi nhận kết quả đối soát pending/paid/terminal/invalid/provider error; tăng regression tests xác thực quyền Admin và truy vấn có giới hạn.
- Chưa bật cancellation/retry tự động hoặc hoàn tiền. Phải kiểm thử MySQL thực tế và sandbox trước triển khai thanh toán thật.

## Released - Payment reconciliation phase 1 (2026-11-18)

- Bổ sung server-side payment status inquiry cho MoMo và payOS; không tin return URL.
- Chỉ chuyển `paid` khi provider xác nhận đúng mã, số tiền và môi trường; tái sử dụng transaction cấp quyền/biên nhận hiện có.
- Giao diện payment-result có nút đối soát và giới hạn truy vấn; không tự mở khóa pending hoặc cho retry khi chưa có quy trình kiểm tra giao dịch muộn.
- Thêm regression tests và tài liệu `docs/PAYMENT_RECONCILIATION_20261118.md`.

## Released - Canvas cho người gửi và tài khoản kiểm thử (2026-11-17)

- Người gửi có thể bắt đầu từ Canvas hoặc mẫu thiệp tương tác. Bổ sung cấu hình tài khoản kiểm thử qua biến môi trường.

# Released - Sender, Creator và web demo

- Thiết kế 12 built-in template theo chủ đề riêng, thumbnail SVG và preview tương tác; khung polaroid nhận ảnh ready, giữ crop khi thay ảnh/nhân bản. Khởi tạo layout mới qua CAS khi client mới hơn cached server; giữ draft/gift/quyền và giá cũ.

- DOM editor cho blank/template: draft CAS, save/reload/edit, asset IDs/crop, history/scenes/layers, preview dùng chung player.
- Source/policy/provenance server-owned, registry/schema v1 strict, immutable publication/revision/hash/idempotency, link/QR và recipient anonymous/reply.
- JSON authoritative aggregate/recovery; MySQL migration006 + cùng-connection UnitOfWork, asset pins, entitlement/revoke và many-context checkout resume.
- Giữ payment/webhook/receipt v1.1; methods/pending/receipt-error riêng, không tự publish/thu lại khi retry.
- Cá nhân hóa nhanh, chia sẻ qua thiết bị, QR tải xuống, quyền link mời, hộp thư hồi đáp và thu hồi quà.
- Creator Studio thiết kế canvas, submit/duyệt phiên bản cố định, cấp ảnh demo, giữ nguồn cho nháp Sender và snapshot cho quà.
- Backup JSON và khôi phục MySQL/ảnh trong QA. Báo cáo Support theo đối tượng, người xử lý và kết quả. [Vận hành](docs/OPERATIONS.md)
- Bộ khởi tạo demo nhiều vai trò, hướng dẫn pilot ghi tay và GitHub Release theo tag sau các gate kiểm thử. [Web demo](docs/OPERATIONS.md#chạy-ứng-dụng)

# 1.1.0 - Payment Gateway & Receipt Foundation

- Credential-gated payOS VietQR (chuyển khoản ngân hàng) và MoMo sandbox/live.
- Webhook được xác thực chữ ký SDK/IPN, đối chiếu amount/provider/order, replay-safe MySQL transaction.
- Chỉ cấp quyền khi webhook hợp lệ; không tin redirect/click client hoặc ảnh chụp chuyển khoản.
- Biên nhận thanh toán có quyền truy cập theo người mua, không tự nhận là hóa đơn VAT.
- Bật bằng PAYMENT_ENABLED; mặc định tắt. Cần merchant account, HTTPS và kiểm thử provider thật.

# Changelog

## 1.0.0 (MySQL Gifts & Checkout demo)

- MySQL adapters cho quà, phản hồi, đơn hàng demo và quyền sử dụng mẫu.
- Migration 004 tạo khóa duy nhất demo purchases và FK; transaction cấp entitlement không lặp, rollback khi lỗi.
- Reply SQL transaction ghi phản hồi và tăng `reply_count` nguyên tử; bảo toàn API public.
- Công cụ dry-run/import JSON Gifts & Checkout theo transaction và từ chối overwrite.
- Hai cờ `GIFTS_STORAGE` / `CHECKOUT_STORAGE` mặc định JSON để bảo toàn dữ liệu; ảnh vẫn local.
- Đây KHÔNG phải tích hợp thanh toán thật, không ghi nhận doanh thu/payout Creator.

## 0.9.0 - MySQL Identity & Catalog (candidate)

- MySQL repositories cho Users, Sessions, Templates và Favorites; async HTTP routing, JWT jti được tra từ MySQL, role lấy từ database.
- Migration 003 đặt provider_id case-sensitive, giảm xung đột ID demo/OAuth.
- Công cụ import JSON Identity/Catalog theo transaction: dry-run mặc định, từ chối ghi đè bảng có dữ liệu, bảo toàn JSON.
- Giữ nguyên API, tiếp tục hỗ trợ JSON qua IDENTITY_STORAGE và CATALOG_STORAGE.
- Lưu ý chưa xác minh E2E trên MySQL server trong môi trường phát triển patch; chạy checklist local trước khi deploy.

## v0.8.0 - MySQL 8.4 LTS foundation + Support adapter

- Thay migration/schema PostgreSQL bằng MySQL 8.4 LTS sử dụng InnoDB và utf8mb4.
- Bổ sung Docker Compose, công cụ chuẩn bị SQL snapshot JSON cho MySQL và bước xác minh schema/migrations.
- Thêm MySqlClient kết nối pool/transaction bằng mysql2/promise và adapter Support tùy chọn qua `SUPPORT_STORAGE=mysql`.
- Giữ JSON mặc định, thêm bridge ID Identity để không mất tham chiếu khi chuyển riêng Support.
- Chưa có MySQL runtime cho các module khác; chưa bật thanh toán thật.
- Cần chạy `npm install mysql2@3 --save-exact` để cập nhật lockfile trước khi commit và kiểm thử MySQL thực tế.

## v0.7.0 - PostgreSQL foundation (chưa chuyển runtime)

- Bổ sung lược đồ PostgreSQL cho Identity, Catalog, Gifts, Checkout, Support.
- Thêm constraints, index, bảng dự kiến payment events, entitlements, ledger và outbox.
- Thêm công cụ kiểm tra JSON và chuẩn bị snapshot SQL an toàn theo transaction (không tự import).
- Thêm Docker Compose cho DB thử nghiệm và hướng dẫn cài đặt trên Windows.
- Giữ nguyên ứng dụng chạy JSON Storage; chưa kích hoạt thanh toán hoặc PostgreSQL runtime.

## v0.6.0 - Modular Monolith (kiến trúc, chưa migrate DB)

- Gộp Gateway và năm module vào **một backend Node.js process**; vẫn dùng cổng public 4100.
- Giữ đường dẫn API và cấu trúc OOP, thay HTTP service-to-service bằng giao tiếp module qua dependency injection.
- Kiểm tra phiên/role bằng Identity module trong process; logout và thay đổi role có hiệu lực ngay.
- Duy trì proxy/service cũ dưới `dev:legacy` phục vụ so sánh hồi quy.
- Đổi `test:architecture` sang fixture một process; giữ bài test topology cũ riêng.
- Chưa thay JSON Storage, chưa tích hợp thanh toán thật/worker.

## Released - Sửa lỗi sau đối chiếu kiến trúc (16/11/2026)

- Chuyển nguyên bản ba tài liệu lịch sử về local, gỡ khỏi cây Git hiện hành; cập nhật ignore cho output/cache và đồng bộ chính sách loại trừ khi đóng gói/xác minh release.
- Tổ chức mã backend trong `src/modules`, tách app/route/service/repository/client; tách Gateway khỏi bootstrap và phần dùng chung. Giữ entrypoint cũ, cổng/API và vị trí dữ liệu local.
- Tách frontend thành app/core/pages/ui/features; phân nhóm unit/integration/browser/smoke và script build/quality/release/dev. Bổ sung ESLint kiểm tra định danh và import, kiểm thử view/OAuth state và browser fixture.
- Bổ sung đánh giá JSON storage, modular monolith và PostgreSQL/SQLite; chưa gộp process, migrate DB hoặc thay dữ liệu nghiệp vụ.
- Chặn Sender/Creator tự đổi role; thêm API Admin đổi role cho tài khoản đích mà không cấp nhầm phiên. Bỏ nút tự mở quyền Creator, kiểm tra lại quyền sau hạ role kể cả JWT cũ và cấu hình production.
- Sửa mô tả Redis/introspection theo kiểm thử thực tế; đánh dấu mẫu cá nhân, TTL theo mẫu và license theo lượt là backlog chưa triển khai, giữ dữ liệu/quyền cũ.
- Kiểm tra hai secret tại mọi service; production từ chối khóa mẫu và không phụ thuộc riêng launcher.
- Giới hạn login/register/demo-admin, giới hạn số scrypt đồng thời, bộ nhớ limiter cố định theo shard hash có khóa và quota tổng cho Support/replies.
- Ghi nhận phiên tại Identity, thu hồi phiên hiện tại khi logout và kiểm tra ở mọi service; JWT cũ yêu cầu đăng nhập lại.
- Đặt HTTP/upstream timeout rõ ràng, giảm giới hạn body ở endpoint nhỏ.
- Encode lại ảnh mới bằng sharp để bỏ EXIF, kiểm tra định dạng thực và giới hạn pixel; không sửa ảnh cũ.
- Tạo QR tại trình duyệt bằng module tự host, bỏ phụ thuộc QR Server API và cập nhật nội dung quyền riêng tư.
- CI Node 22/24 trên Windows/Linux; tạo gói có manifest SHA-256 và kiểm thử lại gói trước khi upload artifact. Chưa deploy hosting.
- Chặn đăng ký đồng thời trùng email trong tiến trình Identity hiện tại.
- Sửa URL ảnh thiệp trong dữ liệu public và danh sách quà của người gửi.
- Chặn namespace API nội bộ qua Gateway và bỏ header khóa nội bộ do client gửi.
- Xác lập IP tại Gateway, sửa hạn mức phản hồi bị dùng chung và chống giả IP ở Support.
- Thêm limiter có thu hồi key hết hạn và giới hạn số bucket theo tiến trình.
- Bổ sung kiểm thử HTTP trên bản sao cô lập, đưa vào CI và cập nhật báo cáo kiến trúc.

## v0.5.0 - Cải thiện trải nghiệm xác thực và phân trang

- Thiết kế lại hoàn toàn `/login` và `/register` với bố cục riêng biệt, tương thích desktop/mobile, không có cuộn lồng nhau.
- Xử lý xung đột CSS `.auth-page` cũ gây giới hạn 500px.
- Bổ sung thông báo lỗi ngay trong form, giữ biểu tượng email/khóa/mắt và nút Google/Zalo cân đối.
- Thư viện mẫu và Mẫu yêu thích được phân trang 9 mẫu/trang; trang tự điều chỉnh khi dữ liệu thay đổi.
- Khi tìm kiếm, đổi phong cách, chọn mẫu miễn phí hoặc đặt lại lọc: về trang 1 và cập nhật tổng kết quả.
- Thêm unit tests cho phân trang và tài liệu triển khai phiên bản cập nhật.

# Changelog

## v0.4.0 - 2026-11-16

- Chuyển xác thực email từ modal sang hai route `/login` và `/register` riêng.
- Cải thiện giao diện xác thực: logo, icon email/khóa/mắt, nút Google/Zalo chia hai cột bằng nhau, liên kết qua lại giữa hai form.
- Thay chip phong cách bằng dropdown tự xây từ dữ liệu mẫu, thêm lọc miễn phí riêng và cập nhật số mẫu phù hợp đúng với kết quả lọc.
- Bổ sung trang Quy định chung, Thanh toán, Bảo mật, Nội dung & Bản quyền; đưa liên kết vào footer. Nội dung hiện ở dạng dự thảo.
- Thêm script phát sinh tài khoản QA ngẫu nhiên (không hardcode tài khoản trong repository).
- Thêm unit tests cho filter, chính sách và smoke HTTP kiểm tra route.
- Giữ nguyên các microservices, API đăng ký/đăng nhập, OAuth và dữ liệu tài khoản hiện có.

---

## 0.3.0 - Đổi thương hiệu và cải thiện trải nghiệm

- Đổi Mira thành Momevia, logo 3D bản gốc.
- Header có Trang chủ, active navigation; chỉ giữ nút đăng nhập ở khách.
- Yêu thích lưu theo tài khoản, trang `/favorites`.
- Biểu mẫu liên hệ và Support Service; Back-to-top.
- Icon trong đăng ký/đăng nhập, ẩn scrollbar (vẫn cuộn được).
- Bỏ nhãn local/demo khỏi giao diện người dùng; mô tả minh bạch trạng thái thanh toán.
- Đã bổ sung kiểm thử yêu thích và hỗ trợ.

# Momevia MVP - Nhật ký cập nhật

## v0.2.0 - 15/11/2026

- Đổi toàn bộ thiết kế chữ sang Plus Jakarta Sans, Inter và Lora theo ba biến CSS được yêu cầu; không đóng gói font.
- Nâng độ tương phản và sắc độ của CTA, hero, card, header và section; bố cục responsive.
- Bổ sung tab Đăng ký và Đăng nhập bằng email/mật khẩu, lưu hash scrypt có salt trên backend.
- Thêm nút hiện/ẩn mật khẩu, xác nhận mật khẩu và thông báo lỗi đăng ký.
- Dùng logo thương hiệu Google/Zalo thực tế trên các nút OAuth; cần Internet và cấu hình để kích hoạt đăng nhập thật.
- Thêm Về chúng tôi trong header và menu mobile; mở rộng nội dung trang giới thiệu.
- Phân chia CSS theo auth.css, about.css và các tệp chức năng sẵn có, khai báo theo từng dòng.
- Thêm unit tests cho CredentialsService và smoke test đăng ký API.

**Chưa có:** xác minh email, quên mật khẩu, CAPTCHA, giới hạn login, liên kết tài khoản OAuth/email, backend database production, kiểm thử trình duyệt đầy đủ.

## 2026-11-21 - Finance CSV exports (Beta, read-only)

- Creator: xuất tối đa 100 giao dịch sale đã xác nhận gần nhất; dùng lại endpoint kiểm tra quyền hiện có.
- Admin: xuất tối đa 100 đơn ngoại lệ đối soát gần nhất, giữ nguyên mã lỗi và phân tách live/sandbox.
- CSV chỉ bao gồm cột cho phép, escape dấu nháy kép và phòng tránh CSV formula injection; không có tên, email, token hay reference nhà cung cấp.
- Không thay đổi schema, thanh toán, webhook, ledger, hoàn tiền hoặc chi trả Creator.
- Unit tests bổ sung cho phân quyền nguồn API, định dạng dữ liệu, UI hiển thị nút và lọc dữ liệu nhạy cảm.
