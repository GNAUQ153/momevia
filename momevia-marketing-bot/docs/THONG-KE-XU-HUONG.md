# Từ tín hiệu tìm kiếm đến bốn bản nháp Momevia

**Bắt đầu nhanh** bằng `npm run setup` → **1**. Thử `/content Thiệp mời họp lớp | cả 4 kênh | 15 giây, 2 người, không lộ mặt, 0 đồng`. Chọn xem lại rồi tạo bốn nháp. Khi đã liên kết, xem [hướng dẫn cho nhóm](THIET-LAP.md). Thử kết nối nguồn không thêm mốc cho `/stats`.

Thành viên, biên tập viên và quản trị đã có quyền trong nhóm đều xem được báo cáo. Chỉ quản trị được đổi nguồn, lịch và tùy chọn ghép thống kê. Quyền trong chat riêng vẫn do danh sách đã cấp kiểm soát.

## Thử trong vài phút

Trong thư mục bot đã có phụ thuộc, chạy `npm run local`. Khi thấy **MÔ PHỎNG**, nhập từng dòng dưới đây. Dùng số trên nút để chọn. Mỗi phiên dùng SQLite RAM, không cần tài khoản nguồn, AI hay Telegram thật.

```text
/setup check rss
/stats now
```

Ví dụ từ [feed mô phỏng](../fixtures/rss.xml)

```text
MÔ PHỎNG · Google Trends RSS · VN · lần đọc hợp lệ mới nhất
Đến 2026-12-26 07:00 (Asia/Ho_Chi_Minh)
Thu gần nhất · 2026-12-26 07:00 (Asia/Ho_Chi_Minh) · 3 mã nguồn · quét tay.
Thường gặp · 3 chủ đề
1. Hẹn nhóm bạn · phù hợp 15/100
2. Quà & lời chúc · phù hợp 42/100
3. Thiệp mời tất niên · phù hợp 95/100
```

Chọn **Căn cứ** ở dòng thiệp mời. Bot hiển thị ngưỡng `200+`, một URL và một tên miền liên quan của chính feed. Xem **Soạn nội dung** nếu muốn dùng chủ đề. Không cần đợi lịch. Trong mô phỏng, nhập `+1` để đồng hồ tiến một phút trước khi xem kỳ kết thúc ngay tại lúc vừa quét.

| Lệnh | Cách đọc |
|---|---|
| `/stats` hoặc `/stats 24h` | 24 giờ trước mốc chốt. **Mới**, **Thường gặp**, **Phù hợp** hiển thị tối đa 5 chủ đề mỗi trang. **Xem thêm** giữ mốc chốt. |
| `/stats 1h`, `/stats 7d` | Cửa sổ trượt 1 giờ hoặc 7 ngày, gồm kỳ hiện tại và kỳ trước liền kề để xét điều kiện so sánh. |
| `/stats now` | Lần đọc hợp lệ gần nhất trong hạn lưu, kể cả quét tay và phản hồi có 0 mục. Kiểm tra nhãn dữ liệu cũ và các lỗi. |
| `/stats sources` | Trạng thái nguồn và mẫu được phép xem. Nút **Trạng thái bot** mở `/status`. |
| `/stats social`, `/stats mastodon` | Báo cáo độc lập của các kết nối tùy chọn, không trộn vào chỉ số Google. |
| `/setup check rss` | Thao tác quét rõ ràng. Ngoài mô phỏng chỉ gọi Google Trends khi nhóm chọn RSS và có quyền mạng. Không tự tạo bài. |
| `/trends refresh` | Luồng cũ có thể gọi các nguồn đã cho phép và tạo gợi ý. Dùng `/stats` khi chỉ cần xem. |

## Soạn và sử dụng từng bản

Có ba điểm vào. Chọn **Soạn nội dung** trong thống kê, chọn **Tạo thêm kênh** trên một ý tưởng đã mở hoặc nhập trực tiếp một trong các lệnh dưới đây.

```text
/content Thiệp mời họp lớp | cả 4 kênh | 15 giây, 2 người, không lộ mặt, 0 đồng
/content Thiệp mời họp lớp | Threads, IG carousel, FB
/content Thiệp mời họp lớp | nguồn Threads, viết cho Facebook
/content Thiệp mời họp lớp | Instagram Reels | 15 giây, không lộ mặt
```

- Một kênh tiếp tục mở bản xem trước. `IG` và `Instagram` chọn bài ảnh, `FB` chọn Facebook, `Reels` chọn kịch bản Instagram. “Nguồn Threads” chỉ mô tả đầu vào, bot không truy vấn Threads.
- Dùng `đa kênh` để mở bộ chọn khi chưa chốt kênh. Chọn một hoặc nhiều kênh. Với Instagram, chọn một định dạng cho lần này trong ba lựa chọn bài ảnh, carousel và Reels. Để thêm định dạng khác, mở bản vừa tạo rồi chọn **Tạo thêm kênh**.
- **Cả 4 kênh** giữ định dạng Instagram đã chọn hoặc dùng bài ảnh. Kiểm tra **Xem lại yêu cầu** rồi bấm **Tạo 4 nháp**. Trước xác nhận, việc chọn chỉ tạo phiếu riêng trong kho xem trước. Phiếu gắn với người mở, vai trò, nhóm, chủ đề và chế độ trong 30 phút. Nếu nhập bằng `/content`, ghi chú nguồn vẫn được lưu như trước.
- Mỗi bản có người tạo, căn cứ, phiên bản và khóa riêng. Nếu báo 3/4, bấm **Thử lại 1 kênh còn thiếu** trong cùng phiếu. Bản đã sửa vẫn giữ phiên bản và phần viết tay. Một yêu cầu mới là thao tác mới.
- **Lấy nội dung đăng** chỉ trả lời đăng, CTA và hashtag khi có. Hình, cảnh, lời thoại, chữ trên màn hình và yêu cầu sản xuất nằm trong bản chi tiết. **Sao chép** tạo một ý tưởng riêng. Xem [cách sửa, duyệt nội bộ và giao việc](ideas.md).
- Yêu cầu riêng được ưu tiên trước chiến dịch còn hạn, hồ sơ nhóm rồi mặc định. Không đổi cấu hình chung bằng bộ chọn. Mẫu chạy cục bộ, không gọi AI, dựng video, thêm nhạc hoặc đăng bài. Bộ chọn câu bằng AI hiện có vẫn chịu quyền và ngân sách riêng của luồng cũ.

Ví dụ Instagram từ yêu cầu họp lớp ở trên

```text
Lật lại một trang lưu bút, tự nhiên muốn gặp cả lớp.

Ngày ấy mình chuyền tay nhau từng trang lưu bút. Lần này, mình gửi một tấm thiệp họp lớp qua Momevia.

Chọn một tấm ảnh cũ, viết lời mời trên Momevia rồi gửi vào nhóm lớp nhé!

#Momevia #ThiepDienTu #HopLop #LuuBut
```

Cùng chủ đề, TikTok có ba cảnh. Bảng này thuộc phần sản xuất.

| Thời gian | Hình ảnh | Lời thoại | Chữ trên màn hình |
|---|---|---|---|
| 0–3 giây | Trang lưu bút và bàn học | Nhớ bạn cùng bàn không? | Hẹn gặp lại, lớp mình! |
| 3–10 giây | Ghi màn hình viết lời trên thiệp | Ngồi cùng bàn như ngày xưa nhé? | Thiệp mời họp lớp |
| 10–15 giây | Mở thiệp hoàn chỉnh | Về họp lớp nhé! | Gửi lời mời |

## Đọc đúng số liệu Google Trends

- Bot ghi một lượt từ phản hồi RSS của vùng đang chọn trước khi trộn lô chờ và giới hạn 20 mục vào kho. Cùng mã nguồn trong một lượt chỉ ghi một lần. Xả lô cũ không tạo mẫu. Lịch sử thay đổi chỉ số tại `/ideas observations` vẫn là chuỗi riêng.
- Mã URL trong tin liên quan chỉ phục vụ đếm URL và hostname duy nhất theo chủ đề. Bot bỏ tham số theo dõi, liên kết chứa bí mật và mục lỗi, không tải bài, ảnh hay toàn văn. Nhiều tin trong feed vẫn là một nguồn Google Trends.
- Từng phạm vi tách nhóm, vùng, nguồn, phiên bản và chế độ. Khóa chủ đề dùng NFC, chữ thường và giữ dấu. Một mục đã tách thủ công giữ khóa riêng. Nhiều mã cùng chủ đề ở một mốc chỉ đóng góp một lần hiện diện.
- Thời gian lưu theo UTC, hiển thị theo múi giờ nhóm. Với mốc chốt T và độ dài W, xét `[T−W,T)` và `[T−2W,T−W)`. Mốc lịch xác định kỳ. Giờ thu cho biết khi bot nhận dữ liệu. Ngày Google công bố và độ mới được hiển thị riêng. Thiếu ngày nguồn thì không tự điền ngày đăng.
- **Hiện diện** bằng số mốc hợp lệ có chủ đề chia cho số mốc hợp lệ. **Độ phủ** bằng số mốc hợp lệ chia cho số mốc dự kiến theo từng đoạn lịch. Đoạn dừng quét, chưa cho phép hoặc khác phạm vi không được tính là thời gian theo dõi đầy đủ. Lượt ngoài đoạn lịch vẫn xem được ở `now`.
- Mẫu tay tách riêng. Khi có cả hai loại, nút **Xem quét tay** chuyển sang mẫu tay. Quét thành công nhưng không có mục vẫn là một mốc hợp lệ. Lỗi, thiếu quyền, chờ hạn mức hay chỉ xả lô không phải mẫu 0.
- [Chính sách so sánh](../src/trend-report.mjs) yêu cầu theo dõi trọn hai kỳ tương thích, mỗi kỳ ít nhất 4 mẫu hợp lệ và độ phủ tối thiểu 80%. Khi thiếu, mục **Mới** chỉ liệt kê lần đầu thấy trong kỳ. Khi đủ, chỉ những chủ đề không xuất hiện kỳ trước mới được ghi là mới so với kỳ trước.
- Ví dụ 3/4 mốc có mặt trên 6 mốc dự kiến cho 75% hiện diện, 66,7% phủ và ẩn so sánh. Hai kỳ đều 90/96 mốc, từ 36/90 đến 54/90 là từ 40% lên 60%, tăng 20 điểm phần trăm.
- `200+` và `1K+` là ngưỡng hiển thị. Không cộng hoặc suy ra tăng trưởng lượt tìm kiếm. Điểm phù hợp phản ánh hồ sơ Momevia và trọng số có căn cứ. Không dùng điểm này để kết luận mức lan truyền.

## Ghép vào lịch có sẵn

Trên website, mở [Thiết lập kết nối](VAN-HANH.md#thiet-lap-ket-noi), chọn **Thống kê trong bản tin** rồi xem và xác nhận thay đổi. Có thể dùng các lệnh Telegram tương đương bên dưới.

Quản trị gửi từng dòng sau nếu muốn xem và chốt thay đổi.

```text
/settings set trendSummary daily
/settings diff trendSummary
/settings apply trendSummary
```

`off` là mặc định. `daily` dùng 24 giờ, `weekly` dùng 7 ngày, `both` dùng cả hai loại lịch. Khi lịch gộp trùng giờ, mỗi phần phù hợp chỉ nối một lần. Lịch gửi một lần không nhận phần này. Thống kê chỉ nối sau phần ý tưởng, không đổi liên kết, dấu tránh lặp, giờ im lặng, trạng thái duyệt hay tự bật phát. Không có dữ liệu dùng được thì giữ bản tin cũ. `/calendar scan on` chỉ bật quét. Xem [vận hành lịch và giao nhận](VAN-HANH.md).

## Nguồn bổ sung tùy chọn

Xem [các quyền kết nối theo nhóm](sources.md) và [Mastodon theo máy chủ](Mastodon.md). Không cần mở bất kỳ nguồn nào dưới đây để soạn bốn kênh. Lệnh `npm run setup social` in cấu trúc trống, không cấp quyền hay đổi cấu hình.

Mẫu `BOT_SOCIAL` chỉ cần thông số tài khoản, bí mật, phạm vi kỹ thuật và hạn mức. Khi đủ quyền, chọn **Quét và thống kê** trên giao diện cho từng nguồn hoặc từng Facebook Page. Chỉ lần quét theo lịch có `daily` dương và đủ các quyền riêng mới ghi thống kê. Mặc định tắt.

| Nguồn | Tuyến đọc đã đối chiếu và phạm vi mẫu |
|---|---|
| [Threads](https://developers.facebook.com/documentation/threads/keyword-search) | `GET /keyword_search`, RECENT, từ khóa đã duyệt, `threads_basic`, `threads_keyword_search`, mục đích quản lý hiện diện doanh nghiệp. |
| [Instagram](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/hashtag-search) | `ig_hashtag_search` rồi `recent_media` theo phiên bản Graph được duyệt. Mỗi bước tiêu lượt và kiểm quyền. |
| [Facebook Page](https://developers.facebook.com/docs/graph-api/reference/page/feed/) | `/{page-id}/feed`. Chỉ giữ bài có tác giả khớp Page đã cấp quyền. |
| [TikTok Discovery](https://github.com/tiktok/tiktok-business-api-sdk/blob/main/python_sdk/docs/CreativeManagementApi.md#discovery_trending_list) | `/open_api/v1.3/discovery/trending_list/`, loại hashtag, vùng trong `regions`, cửa sổ 7 ngày của nhà cung cấp. |
| [YouTube](https://developers.google.com/youtube/data/reference/rest/v3/search/list) | `/youtube/v3/search`, video theo từ khóa, vùng người xem. Cần quyền lưu và chuyển tiếp. Thống kê cần thêm quyền tính chỉ số dẫn xuất. |

Mỗi dòng báo cáo là kích thước mẫu đã lọc trên một trang, tối đa 5 mục. Số 0 cho biết không có mục phù hợp trên trang, không khẳng định không ai đăng. Các tuyến này không cung cấp căn cứ cho tổng số bài, lượt xem, chia sẻ, tiếp cận hoặc chuyển đổi. Bảng thống kê chỉ lưu kích thước mẫu và thông tin định danh phạm vi đã băm, mốc, hạn, số lựa chọn. Không lấy lại số từ văn bản Telegram hay chuyển bài thô cho AI.

Hạn mặc định của trang tự động bằng chu kỳ quét cộng 15 phút, tối đa 24 giờ. Trang tay mặc định 15 phút. `ttlMinutes` nếu có chỉ rút ngắn hạn. Quota và thời gian chờ được tính chung theo tài khoản. Dùng `queries` đã duyệt, danh sách nhóm đã áp dụng và chiến dịch đang hiệu lực. Nhóm lưu `[]` sẽ không tự mượn danh sách kết nối. Chỉ xem tay mới dùng được danh sách kế thừa. `/trend` và `/trends refresh` không ghi mẫu tổng hợp xã hội.

<a id="nang-cap"></a>
## Nâng cấp và quay lui

1. **Xác nhận đích trước khi ghi.** Đối chiếu tài khoản, binding `BOT_DB`, định danh DB, `BOT_DB_TAG` nếu dùng và sổ migration. Sao lưu dữ liệu cùng mã Worker hiện hành theo quy trình vận hành. Chụp số dòng, mã tham chiếu, trigger, FTS, lịch, nháp, phiên bản, dự trù AI, hàng chờ và phần chưa rõ đã gửi hay chưa.
2. **Đối soát tin cũ.** Các phản hồi `/trend` xã hội lưu trong inbox cũ thiếu thông tin quyền sẽ bị chặn khi phục hồi. Tin đã chuyển sang outbox của bản cũ có thể đã mất lệnh gốc. Kiểm thủ công các phần đó trước khi cho phép phát. Giữ `unknown` để đối chiếu, không tự gửi lại. Không dùng bản cũ để phát nội dung có điều kiện quyền mới.
3. **Áp dụng đúng phần còn thiếu theo thứ tự.** [0001](../migrations/0001_initial.sql) chỉ cho DB trống. [0002](../migrations/0002_trend_statistics.sql) gồm toàn bộ sáu bảng thống kê Google Trends, Mastodon và mẫu xã hội, mười chỉ mục và năm trigger. Nếu đã áp dụng một phần hoặc toàn bộ ba tệp thống kê cũ, đối chiếu lược đồ cùng sổ migration trước khi chuyển. Không chạy đè tệp gộp hay xóa dữ liệu đang dùng. Bản mô phỏng dùng SQLite RAM và tạo kho mới mỗi phiên.
4. **Kiểm sau nâng cấp.** Đối chiếu lại mục 1, kiểm `PRAGMA integrity_check`, `PRAGMA foreign_key_check` và các bảng thống kê ban đầu rỗng. Khi thiếu bảng, bot báo số migration tương ứng và giữ luồng cũ. Không thay đổi danh sách nguồn, lịch, quyền hoặc chế độ gửi chỉ để thử. Dùng `npm run check` để thử ngoại tuyến.
5. **Hạn lưu.** Quản trị xem trước bằng `/retention`, kiểm số lượng, bấm xác nhận trong 5 phút. Tối đa 100 lượt RSS trên 30 ngày và các mẫu con, 100 đoạn đã kết thúc trên 30 ngày, cùng các lô hết hạn riêng của nguồn tùy chọn. Mở lại để xem phần còn lại. Hết thời hạn sử dụng được kiểm khi đọc và gửi, xóa vật lý theo lô là bước riêng. Dữ liệu trong Telegram đã nhận không thể thu hồi bằng thao tác này.
6. **Quay lui.** Tắt phần ghép bằng nháp `trendSummary off` rồi áp dụng. Ngừng riêng nguồn tùy chọn nếu cần. Đối soát tin đang chờ, phiếu soạn và tin mất xác nhận trước khi đổi mã. Chỉ khôi phục phiên bản đã được phép và tương thích hợp đồng hàng đợi. Giữ các bảng bổ sung, không xóa nháp, không hạ DB bằng cách chạy lại 0001. Nếu phải khôi phục DB từ sao lưu, đối chiếu chênh lệch phát sinh và mã tin đã gửi trước khi cho chạy lại.

## Xử lý sự cố

| Hiện tượng | Kiểm tra |
|---|---|
| Chưa có mẫu, mốc ngoài lịch hoặc lịch đã dừng | Xem `/stats now`, `/calendar`, `/status details`. Quét tay không bù các mốc lịch đã bỏ lỡ. |
| Bản tin cũ hoặc thiếu mẫu | Đối chiếu ngày nguồn, giờ thu, vùng, `lookbackHours`, `allowStale`, bộ lọc và các đoạn dừng. Khi còn lô chờ, kho có thể ít mục hơn báo cáo. |
| 401 hoặc 403 | Kiểm ứng dụng, nhóm, Page, mục đích, quyền đọc, lưu và chuyển tiếp. Không dán khóa vào chat. |
| 429, timeout, XML hoặc JSON sai | Chờ hết hạn theo nguồn. Lỗi không được tính là mẫu hợp lệ. Dùng kho còn hạn và kiểm từng nguồn. |
| Nút cũ, nháp xung đột hoặc mất quyền | Mở lại đúng nhóm, chủ đề và tài khoản. Đối chiếu vai trò, phiên bản, chiến dịch và quyền nguồn. Bản đã lưu vẫn nằm trong lịch sử. |
| Tin chưa rõ đã nhận | Kiểm tra Telegram và `/delivery` trước. Chỉ dùng `received` với mã tin đã thấy. `retry` cần xác nhận riêng và còn quyền. `/recover` xử lý lỗi lệnh, không tự gửi lại phần mất ACK. |

Xem [biên bản kiểm chứng](KIEM-CHUNG-XU-HUONG.md) và [kết quả đo](DO-LUONG-XU-HUONG.md).
