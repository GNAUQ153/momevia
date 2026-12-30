# Nguồn và AI

**Thiết lập theo nhóm.** Người vận hành chọn `npm run setup` → **4 → 3** để chuẩn bị từng hồ sơ không có khóa. Trên web, [bước Nguồn](THIET-LAP.md) tách danh sách sử dụng và mức quyền. Mở, xem điều kiện và bỏ qua không tiêu lượt. **Thử kết nối đang lưu** yêu cầu xác nhận riêng, chỉ thử một đích. Instagram có thể dùng hai lượt. Google Trends có thể chuyển hướng hợp lệ một lần. Không biến kết quả thử thành mẫu tự động, bài đăng hoặc yêu cầu AI.

Nếu danh sách từ khóa được lưu rỗng, hãy sửa chính danh sách đó khi cần đọc. Khi đổi Page, máy chủ, vùng hoặc phạm vi quyền, kiểm lại đúng cấu hình. Cache xã hội cũ thiếu thông tin phạm vi sẽ không hiện lại. Lượt đọc mới chỉ thực hiện khi có quyền. Giữ nguyên trần lượt, trần chi và chế độ chỉ miễn phí nếu AI chưa sẵn sàng.

## Chọn thao tác theo nhu cầu

| Muốn làm gì | Thao tác | Tác động |
|---|---|---|
| Chỉ đọc dữ liệu đã lưu | `/browse`, `/browse lời mời`, `/status details` | Xem kho và số mục qua từng bộ lọc. Không quét hoặc gọi AI. |
| Xem thống kê | `/stats`, `/stats now`, `/stats sources` | [Đọc độ phủ, hiện diện và giới hạn mẫu](THONG-KE-XU-HUONG.md). Chọn **Căn cứ** để kiểm tra trước khi viết. |
| Viết khi chưa có nguồn | `/analyze` kèm chủ đề hoặc **Tạo nháp theo hồ sơ** | Ghi chú do người dùng cung cấp. Không coi nháp là bằng chứng xu hướng. |
| Dùng kho để tạo gợi ý | `/today`, `/weekly`, `/trends`, `/search thiệp` | Có thể tạo ý tưởng và xét AI nếu đã được cấp quyền. |
| Kiểm một nguồn | `/setup sources` hoặc `/setup social` → chọn nguồn và bấm **Kiểm** | Mở menu chỉ đọc. Kiểm nguồn ngoài có thể dùng hạn mức. |
| Quét các nguồn đã chọn | `/trends refresh` | Chỉ quét nguồn đủ quyền. Với mạng xã hội cần thêm quyền tự động. |

**Chọn nguồn khác chọn kênh soạn.** Ví dụ, đặt `/settings set sources rss,calendar,manual` rồi `/settings apply sources`. Chọn TikTok làm kênh viết không cấp quyền đọc TikTok.

### Đọc kết quả

- **Chưa thiết lập** → kiểm lựa chọn của nhóm và quyền bên cung cấp. **Chưa quét** → chưa có lần đọc để kết luận.
- **0 mục** → lần đọc đã hoàn tất nhưng không trả mục. Nếu kho có dữ liệu mà không thấy gợi ý, kiểm vùng, khoảng thời gian, loại trừ và trùng lặp bằng `/status details`.
- **Hạn chế hoặc lỗi** → kiểm trạng thái của đúng nguồn. Đợi đến hạn thử lại khi gặp 429. Không lặp quét để bù.
- **Dữ liệu cũ** → xem mốc thành công gần nhất. `allowStale` cho phép hiển thị có nhãn. AI vẫn cần RSS mới.

## Nguồn nội bộ và RSS

| Nguồn | Điều kiện |
|---|---|
| `manual` | Bot xử lý phần nhập, không mở URL trong ghi chú. Bỏ nguồn khỏi danh sách chung vẫn có thể viết và xem `/trend manual`. |
| `calendar` | Ngày theo múi giờ nhóm. Với dịp âm lịch, nhập ngày dương đã đối chiếu từng năm. Lưu xong, chọn **Cập nhật dịp** trong `/setup sources` khi muốn cập nhật kho. |
| `rss` | Mẫu cục bộ ở `fixtures/rss.xml`. Đọc thật cần chọn **Đọc RSS** tại [Thiết lập kết nối](VAN-HANH.md#thiet-lap-ket-noi). Chỉ nhận [Google Trends RSS](https://trends.google.com/trending/rss) đúng vùng, tối đa một chuyển hướng hợp lệ. Mốc tìm kiếm gần đúng không phải tỷ lệ tăng trưởng. |

Ví dụ nhắc trước 7 ngày và nhắc đúng ngày, mỗi dòng là một tin

```text
/settings set holidays [{"date":"2027-01-01","title":"Năm mới","remindDays":[7,0]}]
/settings diff holidays
/settings apply holidays
```

Bỏ `remindDays` để xét các dịp trong 30 ngày tới. Dùng `[]` để tắt nhắc riêng dịp đó.

## Mạng xã hội

[Thống kê mẫu](THONG-KE-XU-HUONG.md) dùng riêng `/stats social`. Phải có quyền tổng hợp và lần quét định kỳ hợp lệ. Mặc định tắt. [Hashtag Mastodon](Mastodon.md) dùng báo cáo riêng của một máy chủ. Kênh viết bài không phụ thuộc các kết nối này.

Kết quả chỉ xem riêng, không nhập kho bằng chứng, bản tin hay AI. Dùng `/trend threads` để xem tay, `/trend threads 1 next` để mở trang tiếp theo hoặc `/trend threads 1 saved` để đọc bản quét còn hạn. Đổi nhóm, quyền, vùng hoặc bộ lọc thì mở lại menu.

| Nguồn | Phạm vi cần đối chiếu | Cấu hình dùng lại |
|---|---|---|
| [Threads](https://developers.facebook.com/docs/threads/keyword-search/) | Quản lý hiện diện doanh nghiệp, truy vấn đã duyệt, quyền tìm từ khóa | `purpose`, `scopes` |
| [Instagram](https://developers.facebook.com/docs/instagram-api/guides/hashtag-search/) | Tài khoản IG, quyền đọc nội dung công khai, hashtag đã duyệt. Tra mã và đọc bài đều tính lượt. | `graphVersion`, `scopes` |
| [Facebook](https://developers.facebook.com/docs/graph-api/reference/page/feed/) | Từng Page được quản lý có token và quyền riêng. `/trend facebook 2` mở Page thứ hai. | `graphVersion`, `scopes` theo Page |
| [TikTok](https://github.com/tiktok/tiktok-business-api-sdk/blob/main/python_sdk/docs/CreativeManagementApi.md) | Tài khoản quảng cáo, Discovery và vùng được duyệt. Không suy vùng từ ngôn ngữ. | `scopes` |
| [YouTube](https://developers.google.com/youtube/v3/docs/search/list) | Dự án hạn mức, API key, từ khóa. Chỉ xác nhận khi được phép lưu và chuyển kết quả. Thống kê cần quyền tính chỉ số dẫn xuất. | Không kế thừa trường kỹ thuật |

### Tạo mẫu dùng lại cho các nhóm

Trong thư mục bot, `npm run setup social` chỉ in mẫu trống. Mẫu riêng do `npm run setup prepare` tạo có ID nhóm, giữ trên máy. Khai báo `BOT_SOCIAL` tại kho Secrets theo đúng khóa `<bot_id>:<chat_id>`. Không đưa token vào chat, mã hoặc Git.

- Mẫu mới tự dùng các trường kỹ thuật trong cột cuối nếu không khai báo riêng. Cấu hình riêng được ưu tiên, kể cả rỗng. Không dùng chung tài khoản, token, quyền, tiền hoặc quota qua mẫu.
- Threads, Instagram và YouTube có thể dùng truy vấn đã duyệt khi **xem tay**, nếu nhóm chưa từng áp dụng danh sách tương ứng và không có chiến dịch hiệu lực. Đã lưu `[]` nghĩa là chủ động tắt kế thừa.
- Chọn mức quyền trong [Thiết lập kết nối](VAN-HANH.md#thiet-lap-ket-noi). Kiểm quyền đọc, lưu, chuyển cho Telegram, điều kiện miễn phí và giới hạn `daily`. Mức 0 tắt truy vấn. Khi thu hồi, kiểm riêng dữ liệu đã chuyển.
- Trang tay có hạn 15 phút. Bản quét tự động có hạn bằng chu kỳ quét cộng 15 phút, tối đa một ngày. Hết hạn thì ẩn, không tự cấp lại quyền.

## AI và hạn mức

| Trường hợp | Hành vi |
|---|---|
| `ai=off` | Dùng mẫu nội bộ. Chọn cách này để dừng hẳn AI. |
| `ai=mock` | Mô phỏng khi có dữ liệu phù hợp và đủ lượt. Không xác nhận dịch vụ thật. |
| `aiCalls=0` | Không tạo lượt mới. Có thể dùng lại kết quả còn hạn nếu vẫn đủ quyền. |
| Thiếu quyền, hết hạn giá hoặc vượt trần | Dùng mẫu. Không tự đổi nhà cung cấp hay tăng trần. |
| Chưa rõ kết quả sau khi gọi | Giữ phần dự trù để đối soát. Không giải phóng thủ công hoặc gọi lại cùng mã. |

Chỉ chọn **Dùng Workers AI** khi đã có binding `AI`, quyền dùng RSS đã lưu, model trùng `AI_APPROVED_MODEL`, ngày `AI_PRICES_UNTIL` còn hiệu lực và đủ ngân sách. Đọc RSS không tự cấp quyền AI. Kiểm [giá nhà cung cấp](https://developers.cloudflare.com/workers-ai/platform/pricing/) trước khi gia hạn.

Trần tài khoản dùng `AI_ACCOUNT_CALLS` và `AI_ACCOUNT_MICROS`. Trần nhóm dùng `aiCalls`, `aiBudgetMicros` theo tháng UTC. Một USD bằng 1.000.000 micro USD. `freeOnly=true` chặn suy luận có thể tính phí. `budgetVnd` dành cho sản xuất nội dung.

Dùng `/status` để đối chiếu lượt, phần dùng lại và tiền dự trù. Sổ `ai_usage` ghi ước tính, cần đối chiếu hóa đơn riêng. Chế độ Telegram `preview` vẫn có thể dùng mạng hoặc AI nếu đã cấp quyền riêng.
