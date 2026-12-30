# Biên bản kiểm chứng Marketing Bot

Các số đo dưới đây thuộc lần kiểm trước. [Xem đợt kiểm thiết lập S01–S54 và K01–K08](KIEM-CHUNG-THIET-LAP.md) để đối chiếu bản có trình hướng dẫn và phiếu xác nhận riêng.

## Kết quả cục bộ

**PASS 138/138 kiểm thử Node và demo** trên Node.js 24.14.0. Chạy `npm run check` trong thư mục bot, gồm esbuild, `node --test tests/*.test.mjs` và `npm run demo`. Nền trước khi sửa là 36/36 cùng demo, không có ca lỗi nền. Đợt 1 qua 71/71 cùng demo trước khi nối nguồn tùy chọn. Hai đợt đầu qua 120/120. Sau khi gộp migration và chuyển thiết lập lên giao diện có thêm 18 ca. Không tìm thấy tệp kế hoạch T01–T28 kèm theo trong checkout. Số thứ tự dưới đây dùng để đối chiếu từng ca đã chạy.

Dữ liệu thử nằm trong SQLite RAM của [simulation.mjs](../scripts/simulation.mjs). Lớp mô phỏng chặn mạng và socket. Khi thử nhánh `authorized`, bộ kiểm chặn ngay tại hàm gửi để đọc yêu cầu giả, không chuyển đến mạng. Các ca setup chỉ ghi tệp thử trong thư mục tạm và dọn sau kiểm thử. Đồng hồ thử độc lập với đồng hồ máy. Không dùng khóa, DB chung hoặc Telegram thật.

| Phép kiểm bổ sung | Kết quả | Bằng chứng và phạm vi |
|---|---|---|
| Thứ tự nâng cấp | PASS | Từ kho có nháp, lịch sử thay đổi ngưỡng, quyền, lịch, review, unknown và liên kết ý tưởng. Đối chiếu nguyên hàng của 14 bảng cũ, `integrity_check=ok`, không lỗi khóa ngoại, kiểm tìm kiếm FTS và `/ideas observations`. |
| Gộp lịch ngày và tuần | PASS | Worker giả lập lịch thứ Bảy 08:00 trùng lịch ngày, `mergeWeekly=true` và `trendSummary=both`. Một kỳ `both` ở trạng thái `review`, phần 24h và 7d đều nối sau ý tưởng. |
| Kiểm độc lập | PASS | Người rà soát riêng chạy 82 ca mới rồi kiểm lại 18 ca soạn và tích hợp, gồm hai ca mới về nâng cấp và cổng Admin. Đã tái hiện và kiểm lại các sửa lỗi đích, bộ lọc, phiên bản, đọc đồng thời, hạn nguồn, nháp RSS cũ, cache trước nâng cấp và mất ACK. Khi đổi kênh, bot giữ câu mở và CTA đã sửa tay, kể cả emoji. |
| Tải 1, 10, 50 nhóm và truy vấn 7 ngày | PASS | [Đo trước và sau bằng SQLite](DO-LUONG-XU-HUONG.md). Hoàn thành hai lượt trên sáu tải, không tăng số lần gọi nguồn. p95 và số nhóm còn chờ sau lần chạy đầu tăng ở tải 50 nhóm. |
| D1 thật, API nguồn thật, Telegram thật, AI thật | NOT RUN | Theo phạm vi được giao. Quyền thực tế của từng tài khoản và chi phí vận hành thật là UNVERIFIED. |
| Gộp migration | PASS | Dùng cùng tiến trình SQLite RAM. Từ 117 đối tượng của bộ bốn tệp cũ lùi về đúng 96 đối tượng của 0001, rồi chạy 21 câu lệnh của 0002 mới. Lược đồ trở về đúng 117 đối tượng. Đối chiếu 37 dòng thử của kho cơ sở không đổi, kiểm tra toàn vẹn thành công và không có lỗi khóa ngoại. Không có DB bot lưu đĩa trong checkout. Không dừng phiên demo khác đang chạy. |
| Giao diện quản trị | PASS | Chạy `node scripts/check-connections-ui.mjs` bằng Chromium ngoại tuyến, OTP qua hộp giả, cổng quản trị và Worker nối trong bộ nhớ. Kiểm phân quyền, chọn nguồn, xác nhận, đổi lựa chọn, lưu, đọc lại, đối soát khi mất phản hồi, hạ quyền và thu hồi quyền Telegram, RSS. Màn hình 1280 px và 375 px, tiếng Việt và tiếng Anh. [Ảnh minh họa](hinh/05-thiet-lap-ket-noi.png). |
| Hồi quy website | PASS | `npm run test:browser` tại gốc Momevia hoàn tất trên bộ dữ liệu JSON tạm và địa chỉ loopback của bộ thử. Màn hình kết nối riêng được kiểm bằng kịch bản Chromium ở dòng trên. |

## Tệp triển khai

Tất cả đường dẫn trong phần này tính từ thư mục bot. Các tệp đã có thay đổi trước lúc bắt đầu được chỉnh tại chỗ.

- **Lấy và lưu dữ liệu** gồm [0002_trend_statistics.sql](../migrations/0002_trend_statistics.sql), `src/trend-store.mjs` và `src/sources/{rss,rss-buffer,index,social,providers,mastodon}.mjs`. Giữ nguyên 0001.
- **Thiết lập kết nối** gồm `.env.example`, `wrangler.jsonc`, `src/{administration,administration-read,administration-write,administration-connections,connection-guard,group-connections,source-access,ai}.mjs` và `../private-console/ui/{app.js,editor.js,fields.js,style.css}`. Không cần migration bổ sung cho lựa chọn của từng nhóm.
- **Báo cáo, quyền và lịch** gồm `src/{stats,trend-report,trend-guard,worker,telegram,settings,schedule,delivery,inbox,outbox,recovery,diagnostics,maintenance,administration-sources}.mjs`. Không thêm quyền cấu hình cho thành viên. Cổng Admin không hiển thị kích thước mẫu xã hội từ bản lưu cũ.
- **Soạn bài và nháp** gồm `src/{basis,brief,bulletin,compose,compose-copy,content,ideas,library}.mjs`. Không thêm AI viết tự do. Không thay cơ chế duyệt nội bộ và giao việc.
- **Công cụ** gồm `scripts/{connections,local,simulation,check-connections-ui}.mjs`. Các tệp kiểm thử được liên kết trong bảng chi tiết.
- **Hướng dẫn** gồm `README.md`, `docs/{KHOI-CHAY-BOT,VAN-HANH,ideas,sources}.md`, [thống kê và tạo nháp](THONG-KE-XU-HUONG.md), [Mastodon](Mastodon.md), [phép đo](DO-LUONG-XU-HUONG.md) và biên bản này. Giữ nguyên hình minh họa.

## Kết quả từng ca

### Bổ sung thiết lập trên giao diện

Các ca 121–130 ở [connections.test.mjs](../tests/connections.test.mjs), ca 131 ở [setup.test.mjs](../tests/setup.test.mjs) và 132–138 ở [source-access.test.mjs](../tests/source-access.test.mjs).

| STT | Điều đã kiểm | Kết quả |
|---:|---|---|
| 121 | Thiếu cờ triển khai giữ preview, nguồn và AI tắt dù có sẵn khóa, xác nhận đúng nhóm và đúng thao tác | PASS |
| 122 | Hồ sơ nguồn gọn chỉ hoạt động đúng nhóm, đúng tài khoản, tách khỏi RSS, không gửi khóa ra giao diện | PASS |
| 123 | Cấu hình cũ giới hạn quyền, cờ tắt chặn cả UI và tác vụ chờ | PASS |
| 124 | Quyền theo từng mục, không chấp nhận khóa lạ, không thể áp dụng sau hạ quyền hoặc đổi đích | PASS |
| 125 | Phiên bản và giao dịch · tranh ghi, hạ quyền trước batch, lỗi ghi audit, bảo toàn trạng thái | PASS |
| 126 | Không tự nâng AI khi bật nguồn, quyền AI chỉ nhận model đã duyệt và trần sẵn có | PASS |
| 127 | Đổi quyền ngay sau cache không làm mất phản hồi mock | PASS |
| 128 | Đổi quyền ngay sau cache không làm mất phản hồi preview | PASS |
| 129 | Nhật ký và đối soát chỉ trả từng mục khi còn đủ mọi quyền của lần lưu | PASS |
| 130 | Đổi quyền nguồn giữa HTTP và ghi chặn lô cũ kể cả sau retry | PASS |
| 131 | Đọc lại phiếu Telegram cũ, hủy thì giữ nguyên, xác nhận mới bỏ các cờ và giữ bản sao | PASS |
| 132 | Các lựa chọn chỉ chứa thông số hợp lệ, không kế thừa token, quyền, tài khoản hay hạn mức | PASS |
| 133 | Cờ cũ là trần quyền, kể cả YouTube, Mastodon và từng Page. Không tin biến môi trường tự đặt | PASS |
| 134 | Liên kết quyền tách nhóm, chế độ, Page, thông số ứng dụng và máy chủ nhưng không chứa token | PASS |
| 135 | Cấp quyền mạng riêng một Page không mở Page khác, RSS hay nguồn khác | PASS |
| 136 | Xác nhận sáu nguồn qua luồng xem trước và áp dụng của quản trị, mỗi Page giữ quyền riêng | PASS |
| 137 | Chỉ mượn queries khi xem tay. Không bỏ qua danh sách rỗng, chiến dịch hoặc useApprovedQueries=false | PASS |
| 138 | Thay quyền trong khi đang đọc chặn bước hai của Instagram và ngăn lưu trong cùng giao dịch | PASS |

### [Cổng quản trị](../tests/admin-access.test.mjs) · 5 ca

| STT | Điều đã kiểm | Kết quả |
|---:|---|---|
| 1 | Hai tài khoản web chỉ chỉnh được nhóm được giao trước và sau khi chọn đích mặc định | PASS |
| 2 | Thiếu chế độ gửi vẫn dùng được luồng hồ sơ đã cấp quyền | PASS |
| 3 | Từ chối khóa dịch vụ sai, tài khoản lạ hoặc nhóm ngoài quyền | PASS |
| 4 | Đối chiếu chủ đề đích, NULL và 0 cùng biểu diễn cuộc trò chuyện mặc định | PASS |
| 5 | Hạ hoặc gỡ quyền chặn danh sách nhóm và thay đổi hồ sơ đã chuẩn bị | PASS |

### [Soạn nội dung](../tests/compose.test.mjs) · 9 ca

| STT | Điều đã kiểm | Kết quả |
|---:|---|---|
| 6 | IG, Instagram, FB, Reels và nguồn Threads đi đúng đích qua Worker | PASS |
| 7 | Chỉ xác nhận sau khi xem lại, đúng bốn nháp, độc lập căn cứ, không tốn lượt ngoài | PASS |
| 8 | Lỗi giao dịch một kênh, thử lại chỉ phần thiếu, giữ sửa tay và kiểm quyền từng lần | PASS |
| 9 | Chọn một hoặc nhiều, ngăn nút cũ, khóa theo chủ đề, người dùng và hạn | PASS |
| 10 | Yêu cầu riêng vượt chiến dịch và nhóm, không tự chạy AI cả khi đã bật mô phỏng | PASS |
| 11 | Thời lượng không âm, liền mạch và giữ các giá trị 0 | PASS |
| 12 | Hạ quyền sau kênh đầu chặn các giao dịch còn lại và tin xác nhận | PASS |
| 13 | Tạo thêm kênh giữ bài viết tay khi yêu cầu, đổi kênh có lựa chọn và lịch sử | PASS |
| 14 | Mở, sao chép, sửa và tìm trên bản có căn cứ thống kê cùng kiểm phạm vi | PASS |

### [Mastodon](../tests/mastodon.test.mjs) · 17 ca

| STT | Điều đã kiểm | Kết quả |
|---:|---|---|
| 15 | Mastodon chỉ quét theo lịch, Worker và nút chỉ đọc. Cùng ngày cập nhật, không dồn số hoặc tăng hạn lưu | PASS |
| 16 | Cấu hình tắt, thiếu quyền, host không công khai hoặc có đường dẫn, thiếu migration đều bỏ qua trước HTTP | PASS |
| 17 | Dữ liệu thiếu giữ riêng số 0. Tên Unicode trùng và ngày trùng chỉ được lưu một hàng | PASS |
| 18 | Mastodon trả rỗng không suy ra số liệu | PASS |
| 19 | Mastodon thiếu ngày không suy ra số liệu | PASS |
| 20 | Mastodon 401 không suy ra số liệu | PASS |
| 21 | Mastodon 403 không suy ra số liệu | PASS |
| 22 | Mastodon sai cấu trúc không suy ra số liệu | PASS |
| 23 | Mastodon sai JSON không suy ra số liệu | PASS |
| 24 | Mastodon sai kiểu không suy ra số liệu | PASS |
| 25 | Mastodon vượt 256 KiB không suy ra số liệu | PASS |
| 26 | Mastodon chuyển hướng không suy ra số liệu | PASS |
| 27 | Mastodon timeout không suy ra số liệu | PASS |
| 28 | Hai nhóm chia sẻ daily theo máy chủ | PASS |
| 29 | Hai nhóm chia sẻ 429 theo máy chủ | PASS |
| 30 | Hai lượt xử lý cùng mốc không gọi lại máy chủ. Hạ vai trò, đổi đích hoặc rút quyền lúc đang đọc chặn ghi | PASS |
| 31 | Bản chờ retry và phản hồi đã cache đều bị chặn khi thu hồi quyền chuyển tới Telegram | PASS |

### [Cấu hình nhóm](../tests/member-settings.test.mjs) · 6 ca

| STT | Điều đã kiểm | Kết quả |
|---:|---|---|
| 32 | Bot và đội khác cấu hình được đủ hồ sơ, không phụ thuộc tài khoản khởi tạo ban đầu | PASS |
| 33 | Thành viên và biên tập viên áp dụng hồ sơ và dùng nút kênh | PASS |
| 34 | Xung đột và nút cũ không ghi đè phiên bản mới | PASS |
| 35 | Trường nhạy cảm được bảo vệ, thành viên trong chat riêng không được thêm quyền | PASS |
| 36 | Áp dụng hàng loạt sau hạ quyền giữ nguyên nháp nhạy cảm và ẩn khỏi người đã mất quyền | PASS |
| 37 | Kiểm lại quyền trong từng câu ghi khi vai trò đổi sau lúc đọc nháp | PASS |

### [Vai trò](../tests/roles.test.mjs) · 8 ca

| STT | Điều đã kiểm | Kết quả |
|---:|---|---|
| 38 | Quản trị tin cậy đã bị thu hồi không tự tham gia lại qua /start | PASS |
| 39 | Kiểm quyền kể cả /start đã được nhận trước khi thu hồi | PASS |
| 40 | Sau /start, quản trị đã hạ quyền vẫn là thành viên hoặc biên tập viên | PASS |
| 41 | Cấp lại quyền chỉ khôi phục đúng vai trò đã chọn | PASS |
| 42 | Thu hồi theo nhóm không ảnh hưởng nhóm khác hoặc chat riêng | PASS |
| 43 | Quản trị không tự thu hồi vai trò của mình | PASS |
| 44 | Chặn /start lần đầu với tài khoản tin cậy đã bị gỡ | PASS |
| 45 | Thu hồi lỗi hoàn tác xóa thành viên và thử lại được | PASS |

### [Lịch quét và phát](../tests/schedule.test.mjs) · 7 ca

| STT | Điều đã kiểm | Kết quả |
|---:|---|---|
| 46 | Tiếp tục lịch thay mốc tạm dừng cũ bằng chu kỳ quét và tiếp tục phát | PASS |
| 47 | Rút hạn và đổi sang chỉ dừng phát cho quét lại đúng giờ | PASS |
| 48 | Tiếp tục sau khi dừng vô hạn và tự kết thúc khi hết hạn hữu hạn | PASS |
| 49 | Giữ mốc quét đã lên độc lập sau lúc dừng và giữ lịch tắt | PASS |
| 50 | Chu kỳ 0 không tạo lại mốc quét | PASS |
| 51 | Tiếp tục quét khi phát bị chặn, không chuyển lịch giả thành thật | PASS |
| 52 | Tiếp tục không ghi đè mốc quét vừa được tiến trình khác chốt | PASS |

### [Thiết lập cục bộ](../tests/setup.test.mjs) · 4 ca

| STT | Điều đã kiểm | Kết quả |
|---:|---|---|
| 53 | Thiết lập theo nhóm, chỉ nhập lại trường sai, đổi bot không cần cấu hình triển khai | PASS |
| 54 | Sửa quyền đội vẫn giữ khóa Worker và tài khoản khác | PASS |
| 55 | Hủy hoặc hết đầu vào giữ tệp cũ kể cả JSON sai, thay có xác nhận thì sao lưu | PASS |
| 56 | Bảo toàn thay đổi đồng thời của người khác khi đang nhập | PASS |

### [Năm nguồn xã hội](../tests/social-stats.test.mjs) · 18 ca

| STT | Điều đã kiểm | Kết quả |
|---:|---|---|
| 57 | Threads · quét được phép, báo mẫu có cấu trúc, trang rỗng và rút quyền | PASS |
| 58 | Instagram · quét được phép, báo mẫu có cấu trúc, trang rỗng và rút quyền | PASS |
| 59 | Facebook · quét được phép, báo mẫu có cấu trúc, trang rỗng và rút quyền | PASS |
| 60 | Tiktok · quét được phép, báo mẫu có cấu trúc, trang rỗng và rút quyền | PASS |
| 61 | Youtube · quét được phép, báo mẫu có cấu trúc, trang rỗng và rút quyền | PASS |
| 62 | Xem tay, lưu trang và lệnh quét tay không tạo số liệu của lịch | PASS |
| 63 | Sai mục đích, thiếu scope, vùng, quyền Telegram và giới hạn chỉ số YouTube | PASS |
| 64 | 401, 403, 429, JSON sai và timeout giữ nguyên nguồn khác và không tạo mẫu 0 | PASS |
| 65 | Hạn mức dùng chung tài khoản giữa nhóm và hai lần gọi phụ thuộc Instagram | PASS |
| 66 | Không dùng lại mẫu hết hạn, Page, truy vấn hoặc danh sách rỗng đã thay đổi | PASS |
| 67 | Kế thừa truy vấn chỉ khi xem tay, chiến dịch hiệu lực được dùng lúc quét | PASS |
| 68 | Cùng mốc cron chỉ lưu một lần, TTL tùy quyền kết thúc đúng hạn và không gia hạn khi xem | PASS |
| 69 | Thiếu migration xã hội vẫn dùng trang xem tay, báo rõ phần cần nâng cấp | PASS |
| 70 | Thu hồi quyền trong phản hồi nguồn chặn lưu trang lẫn mẫu | PASS |
| 71 | Giới hạn Telegram 429 rồi rút quyền tổng hợp, hàng chờ không phát và không mở lại | PASS |
| 72 | Mất quyền Telegram sau khi cache phản hồi xem tay chặn hàng đợi và /recover | PASS |
| 73 | /trend threads · rút quyền ngay sau phần đầu, hủy phần sau kể cả nội dung cache | PASS |
| 74 | /trend threads saved · rút quyền ngay sau phần đầu, hủy phần sau kể cả nội dung cache | PASS |

### [Báo cáo và hàng chờ](../tests/stats.test.mjs) · 13 ca

| STT | Điều đã kiểm | Kết quả |
|---:|---|---|
| 75 | 3/4 trong 6 mốc · cùng chủ đề có hai mã, tách quét tay, không suy diễn tăng trưởng | PASS |
| 76 | Hai kỳ 90/96 · 54 và 36 mốc tăng 20 điểm phần trăm, chốt nửa mở, lặp không thêm dữ liệu | PASS |
| 77 | Lịch đổi bước, ngừng và rút hạn · không tính đoạn dừng hay tự so sánh kỳ thiếu | PASS |
| 78 | Phân trang sau gộp NFC, giữ dấu và tách thủ công, không gọi thêm RSS hay AI khi đọc | PASS |
| 79 | Worker · từ căn cứ RSS tới đúng 4 nháp, kiểm quyền nhóm, chat riêng, chế độ mock | PASS |
| 80 | TrendSummary chỉ admin, giữ 16 trường, không tự bật lịch, không đổi offset và không gửi lại unknown | PASS |
| 81 | Thu hồi giữa hai phần và trước /delivery show, retry, recover kể cả cache | PASS |
| 82 | Ngày nguồn thiếu giữ tuổi thu đầu ở mọi kỳ, số mẫu và chủ đề nằm trong cùng batch | PASS |
| 83 | Cron trễ sau khi đổi vùng không tạo tỷ lệ 1/0 trong phạm vi mới | PASS |
| 84 | Hết hạn độ mới chặn xem và duyệt bản tin cũ, không thay nội dung đang chờ | PASS |
| 85 | Bộ lọc mới chặn cả tin thống kê đang retry | PASS |
| 86 | Đổi đích chặn phát lại phản hồi /delivery show của lịch đã cũ | PASS |
| 87 | Dọn mẫu RSS trên 30 ngày qua phiếu có xác nhận, không xóa kho và lịch sử cũ | PASS |

### [Tích hợp và nâng cấp](../tests/trend-integration.test.mjs) · 9 ca

| STT | Điều đã kiểm | Kết quả |
|---:|---|---|
| 88 | Nguồn cũ của /today · mở, tìm, soạn thêm và chuyển chế độ đều kiểm quyền RSS | PASS |
| 89 | Phiếu soạn theo đúng chủ đề, mẫu ngoài 20 vẫn có căn cứ và không ghi lại kho | PASS |
| 90 | Cache /trend trước nâng cấp thiếu quyền gốc bị chặn cả inbox và /recover | PASS |
| 91 | Đổi đích giữa khi quét và ghi · từ chối toàn bộ lô RSS | PASS |
| 92 | Authorized giả lập · chặn đích ngoài danh sách và không gửi metadata nội bộ lên Telegram | PASS |
| 93 | Cấu hình nguồn mới đều tắt, không tự cấp quyền và chẩn đoán theo từng migration | PASS |
| 94 | Nâng cấp 0001 có dữ liệu · bảo toàn nháp, lịch, FTS, lịch sử, quyền, hàng chờ và unknown | PASS |
| 95 | Cổng Admin giả lập chỉ trả trạng thái, không lộ số mẫu trong bản lưu xã hội đã cũ | PASS |
| 96 | Settings · bí danh chỉ mở rộng danh sách kênh, không đổi nguồn hay thêm quyền sửa lịch | PASS |

### [Thu thập và lưu mẫu RSS](../tests/trend-store.test.mjs) · 18 ca

| STT | Điều đã kiểm | Kết quả |
|---:|---|---|
| 97 | 28 dòng → 25 mã trước khi đưa 20 mục vào kho. Xả lô trong khi chờ không tạo mẫu | PASS |
| 98 | Mục mới và hàng chờ cùng một batch không làm lẫn mốc thu, kể cả khi RSS trả rỗng | PASS |
| 99 | NFC, dấu, ngày thiếu, ngưỡng và news_item đơn/mảng, không lưu URL hoặc bí mật | PASS |
| 100 | Hai worker cùng công việc và chạy lại sau mất xác nhận không nhân số liệu hoặc cập nhật kho lần hai | PASS |
| 101 | Tranh phiên bản rss_buffer, lỗi giữa giao dịch và mất ACK DB đều có thể phục hồi | PASS |
| 102 | RSS 401 ghi trạng thái riêng, không thay số mục thiếu bằng 0 | PASS |
| 103 | RSS 403 ghi trạng thái riêng, không thay số mục thiếu bằng 0 | PASS |
| 104 | RSS 429 ghi trạng thái riêng, không thay số mục thiếu bằng 0 | PASS |
| 105 | RSS 503 ghi trạng thái riêng, không thay số mục thiếu bằng 0 | PASS |
| 106 | RSS XML hỏng ghi trạng thái riêng, không thay số mục thiếu bằng 0 | PASS |
| 107 | RSS sai kiểu ghi trạng thái riêng, không thay số mục thiếu bằng 0 | PASS |
| 108 | RSS quá dung lượng ghi trạng thái riêng, không thay số mục thiếu bằng 0 | PASS |
| 109 | RSS timeout ghi trạng thái riêng, không thay số mục thiếu bằng 0 | PASS |
| 110 | Guard SQL khóa vai trò, vùng và nguồn giữa kiểm tra và batch | PASS |
| 111 | Đổi vùng, tắt RSS, đổi chế độ hoặc nhóm không cho mở dữ liệu mô phỏng ngoài phạm vi | PASS |
| 112 | RSS chỉ theo một chuyển hướng cùng miền, feed và vùng, kiểm quyền lần nữa trước yêu cầu kế | PASS |
| 113 | Nâng cấp từ kho có dữ liệu, giữ mã cũ, FTS, trigger và không dựng lịch sử giả | PASS |
| 114 | Lịch theo đoạn, rút ngắn tạm dừng, đổi vùng, nguồn, chu kỳ và thu hồi quyền | PASS |

### [Unicode và giới hạn tin](../tests/unicode.test.mjs) · 6 ca

| STT | Điều đã kiểm | Kết quả |
|---:|---|---|
| 115 | Cắt đúng giới hạn UTF-16, bỏ emoji bị cắt đôi | PASS |
| 116 | Giữ emoji nguyên vẹn ở giới hạn tiêu đề xã hội | PASS |
| 117 | Chia tin giữ emoji và ánh xạ đúng phần chứa ý tưởng sau sửa Unicode | PASS |
| 118 | Nút bản tin và giao việc giữ dữ liệu callback hợp lệ khi kiểm Unicode nghiêm ngặt | PASS |
| 119 | Nguồn, nháp, lời nhắc và thiết lập giữ văn bản hợp lệ ở giới hạn riêng | PASS |
| 120 | Hiển thị văn bản cũ an toàn, thử lại tin cũ giữ nguyên dữ liệu lưu | PASS |
