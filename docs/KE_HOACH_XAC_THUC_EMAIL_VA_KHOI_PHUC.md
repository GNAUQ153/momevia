# Kế hoạch xác minh email lần đầu, khôi phục mật khẩu và tiếp cận biểu mẫu

Ngày khảo sát 02/12/2026. Nhánh `feat/auth-email-verification-recovery-a11y` tách từ `main` tại `0fe0ff28`. Phạm vi gồm các màn hình đăng ký, đăng nhập, xác minh, quên mật khẩu và đổi mật khẩu của Momevia.

## 1. Khi hoàn thành, người dùng sẽ thấy gì?

| Tình huống | Hành vi mong muốn |
|---|---|
| Người mới đăng ký bằng email | Chọn mật khẩu, đồng ý chính sách, nhận mã và nhập mã một lần. Xác minh xong vào trang định đến. Trước đó tài khoản ở trạng thái chờ. |
| Đóng tab khi chưa xác minh | Lần tới nhập đúng email và mật khẩu sẽ tiếp tục bước xác minh. Cho dùng mã còn hạn hoặc yêu cầu gửi lại. |
| Đã xác minh hoặc đã dùng Momevia trước đợt thay đổi | Tiếp tục đăng nhập bình thường. Người cũ chưa xác minh vẫn có thể xác minh tự nguyện. |
| Quên mật khẩu | Nhập email, nhận mã, dán mã, chọn mật khẩu mới. Reset thành công chứng minh quyền sở hữu email và thay thế các phiên cũ. Người đang chờ xác minh cũng dùng được đường này. |
| Chọn mật khẩu nằm trong danh sách phổ biến hoặc đã lộ | Nhận thông báo cụ thể bằng ngôn ngữ đang dùng và được chọn lại ngay. Nếu đang reset, mã còn hạn vẫn dùng được. |
| Dùng bàn phím, trình đọc màn hình, trình quản lý mật khẩu hoặc màn hình nhỏ | Có thể đi hết các bước, nhận biết lỗi, dán mã một lần và tiếp tục đúng chỗ. |

**Quyết định tương thích đề xuất.** Áp dụng bắt buộc cho tài khoản email đăng ký công khai từ lúc bật chính sách. Mã nguồn hiện không có bằng chứng đáng tin về lần đăng nhập đầu của mọi tài khoản cũ. Vì vậy tài khoản cũ thiếu dấu xác minh, kể cả tài khoản cũ chưa rõ đã dùng hay chưa, thuộc nhóm giữ hành vi hiện tại. Ghi dấu đối tượng áp dụng khi tạo tài khoản, cùng lần ghi tài khoản và consent. Giữ nguyên ý nghĩa thực của `emailVerifiedAt`. Các vai trò dùng cùng quy tắc theo nguồn tài khoản. Google/Zalo tiếp tục theo luồng của nhà cung cấp.

## 2. Điểm xuất phát đã đối chiếu

| Thành phần | Hiện trạng và tác động đến thiết kế |
|---|---|
| [Route Identity](../src/modules/identity/routes.mjs) và [dịch vụ mật khẩu](../src/modules/identity/credentials.service.mjs) | Đăng ký và đăng nhập email đều cấp phiên ngay. Route xác minh hiện dùng phiên để tìm tài khoản. Cần bổ sung ngữ cảnh trước đăng nhập và giữ đường xác minh trong Studio cho tài khoản cũ. |
| [RecoveryService](../src/modules/identity/recovery.service.mjs) | Có hai mục đích verify/reset, hiện dùng chung một ô challenge. Mã 8 số, 15 phút, gửi lại sau 60 giây, tối đa 5 lần sai. Reset thành công ghi dấu xác minh và tăng phiên bản thông tin đăng nhập. Thư gửi bất đồng bộ nên phản hồi nhận yêu cầu chưa chứng minh đã giao thư. |
| [Cấu hình gửi thư](../src/shared/runtime/auth-production.mjs) | Có adapter HTTPS dùng `RECOVERY_MAIL_URL` và `RECOVERY_MAIL_TOKEN`. API công khai trên local cổng 4100 báo `recoveryEmail=false` khi khảo sát. Chưa xác minh thư thật trên production. |
| [Quy tắc mật khẩu](../src/shared/access/credential-policy.mjs) | Hiện kiểm tra độ dài và thành phần, chưa có danh sách chặn. Hàm đồng bộ còn được dùng ngoài biểu mẫu công khai. Xác định caller trước khi thêm kiểm tra bất đồng bộ. |
| [Biểu mẫu](../web/js/pages/auth.js), [điều phối submit](../web/js/app/main.js), [đổi mật khẩu](../web/js/features/privacy/password-change.js) | Đã có autocomplete, một ô OTP và một số xử lý focus. Route xác minh hiện yêu cầu user. Trình xử lý register/login luôn gọi hoàn tất đăng nhập. Form đổi mật khẩu gom một số lỗi 400 thành lỗi chung. |
| [JSON và MySQL](../src/modules/identity/accounts/mysql.repositories.mjs) | MySQL có trường mở rộng trong `legacy_payload` và mutate trong transaction khóa bản ghi. Ưu tiên dùng khả năng đã có cho cờ đối tượng và challenge. Kiểm tra đọc lại qua cả hai adapter sau khi lưu. |

## 3. Các giai đoạn thực hiện

### P0 · Chốt hợp đồng trước khi đổi hành vi

1. Ghi nhận Git/WIP, các route, schema/phản hồi HTTP, nơi cấp session, cách lưu đường quay lại và các kiểm thử mặc định coi đăng ký là đã đăng nhập. Đọc cả gateway cũ và monolith. Xác định cách provision QA và fixture hiện hữu.
2. Chốt hai kết quả register/login cho frontend. Thành công như hiện tại trả user và phiên. Chờ xác minh trả kết quả riêng, ví dụ HTTP 202 với `status=verification_required` cùng địa chỉ hiển thị đã che. Chỉ trả kết quả chờ sau khi đăng ký thành công hoặc mật khẩu đúng. Email không tồn tại và mật khẩu sai tiếp tục dùng lỗi đăng nhập chung.
3. Chốt cách thử mail. Dev/CI dùng adapter tiêm vào và hộp thư thử tách biệt mà bài browser đọc được qua test harness. Môi trường giao thư thật dùng relay HTTPS đã có và hộp thư thử được phép. Hai việc độc lập. Cấu hình Google/Zalo không phải điều kiện của gói email.

### P1 · Cải thiện đúng phần thiếu của quên mật khẩu

1. Đi qua `/recover` bằng adapter thử. Kiểm tra nhận yêu cầu, nhận thư, nhập mã, chọn mật khẩu, hết hạn, gửi lại và trạng thái dịch vụ thư tắt. Giữ phản hồi công khai trung tính cho email có/không có tài khoản. Ví dụ “Nếu địa chỉ này có tài khoản email, bạn sẽ nhận được mã.”
2. Tái dùng cơ chế OTP, thời hạn, số lần thử và thu hồi phiên. Giữ hành vi cấp một phiên mới sau reset thành công của Momevia. Cho quay lại sửa địa chỉ nhập sai, gửi lại khi đủ thời gian, hiển thị thời hạn và thông báo có thể kiểm tra thư rác. Khi dịch vụ tắt, hiển thị thông tin khả dụng và đường hỗ trợ.
3. Xử lý độ trễ. Phân biệt nhận yêu cầu với giao thư thành công. Chặn bấm gửi trùng khi đang gửi. Nếu relay lỗi, giữ khả năng thử lại và bảo toàn challenge mới hơn. Cho phép hoàn tất bằng mã đã phát còn hiệu lực khi khâu gửi thư tạm ngừng nếu phía xác minh vẫn hoạt động. Tách việc cần mail khi **gửi** khỏi việc kiểm tra mã khi **xác nhận**.
4. Giải quyết va chạm verify/reset. Người đang xác minh mà quên mật khẩu phải chuyển được sang reset. Mã của mỗi mục đích chỉ xác nhận đúng mục đích đó. Phương án ưu tiên là hai challenge theo mục đích, cooldown cho từng mục đích và giữ giới hạn tổng sẵn có. Đọc được challenge kiểu cũ đến khi hết hạn. Reset/đổi mật khẩu thành công dọn các challenge liên quan. Login lại hoặc reload không tự xoay mã còn hiệu lực.

### P2 · Chặn mật khẩu phổ biến hoặc đã lộ

1. Dùng một bước kiểm tra phía server cho ba điểm chọn **mật khẩu mới** gồm đăng ký email, đổi mật khẩu và reset. Giữ nguyên xác thực mật khẩu hiện tại khi đăng nhập. Với đổi mật khẩu, xác thực mật khẩu hiện tại trước truy vấn bên ngoài. Với reset, kiểm OTP trước bước tốn tài nguyên, rồi kiểm lại challenge/phiên bản lúc ghi. Đặt hoạt động mạng ngoài transaction MySQL.
2. Đóng gói một danh sách cục bộ có nguồn, phiên bản, quyền sử dụng và cách cập nhật. Có mẫu phổ biến phù hợp người dùng Việt Nam và mật khẩu đã lộ phổ biến. So khớp **toàn bộ mật khẩu** theo chính sách biểu diễn đã ghi rõ. Một cụm mật khẩu dài chứa một từ phổ biến vẫn hợp lệ nếu toàn bộ giá trị không trùng.
3. Để bao phủ tập mật khẩu đã lộ rộng hơn, dùng HIBP Pwned Passwords range API phía server khi người dùng gửi biểu mẫu. Chỉ gửi 5 ký tự đầu của SHA-1, bật `Add-Padding: true`, so khớp chính xác phần còn lại với số lần xuất hiện dương. SHA-1 chỉ phục vụ tra cứu. Lưu mật khẩu vẫn dùng scrypt và salt riêng. Giữ bí mật mật khẩu, hash, tiền tố tra cứu và OTP trong log/telemetry.
4. Khi dịch vụ tra cứu lỗi hoặc chậm, dùng timeout ngắn và danh sách cục bộ. Nếu mật khẩu qua được danh sách cục bộ thì cho tiếp tục. Ghi số lần kiểm tra suy giảm ở dạng tổng hợp. Trong khoảng này độ bao phủ chỉ bằng tập cục bộ. Dùng dữ liệu giả cho kiểm thử, không phụ thuộc mạng thật để CI đạt.
5. Trả mã lỗi ổn định và bản dịch Việt/Anh hiển thị cạnh mật khẩu mới ở cả ba màn hình. Người dùng đổi lựa chọn và gửi lại ngay. Việc trùng danh sách không tính là nhập OTP sai và không tiêu mã. Phạm vi này giữ các quy tắc độ dài/thành phần đang có. Việc thay toàn bộ chính sách theo NIST là quyết định sản phẩm riêng.

### P3 · Xác minh email trước phiên đầu tiên

1. Tại đăng ký công khai trong nhóm áp dụng, lưu tài khoản ở trạng thái chờ, phát mã lần đầu và trả kết quả P0. Bản ghi chờ có thể tiếp tục nếu gửi thư thất bại sau khi lưu. Email đăng ký trùng có đường dẫn đăng nhập để tiếp tục hoặc quên mật khẩu nếu cần. Đăng ký lặp không được ghi đè mật khẩu của tài khoản đang chờ.
2. Dùng ngữ cảnh chờ thời hạn ngắn, ràng buộc với tài khoản, mục đích, phiên bản credential và lần xác thực mật khẩu/đăng ký vừa thành công. Có thể dùng cookie HttpOnly riêng, được bảo vệ toàn vẹn, theo quy ước Secure/SameSite của repo. Ngữ cảnh chỉ dùng cho xem bước tiếp theo, gửi lại và xác nhận OTP. Các endpoint nghiệp vụ, `/me` và bộ đọc session tiếp tục coi người dùng là khách. OTP và bí mật không xuất hiện trong URL, storage trình duyệt hoặc phản hồi API.
3. Đăng nhập lại với đúng mật khẩu khôi phục ngữ cảnh. Có thể mở email trên thiết bị khác và nhập mã vào trình duyệt đang chờ. Nếu đổi sang trình duyệt khác để hoàn tất thì nhập lại email/mật khẩu ở đó. Reload giữ bước chờ. Chỉ gửi lại hoặc xoay mã khi thực sự cần. Hết hạn ngữ cảnh có lối về đăng nhập.
4. Khi OTP hợp lệ, kiểm tra và tiêu thụ trong thao tác ghi nguyên tử, cập nhật `emailVerifiedAt`, sau đó mới cấp phiên thông thường và xóa cookie chờ. Hai lần submit đồng thời chỉ có một lần tiêu mã. Nếu việc cấp phiên thất bại sau khi ghi xác minh, lần đăng nhập tiếp theo bằng mật khẩu phải thành công. Reset bằng OTP hợp lệ ở P1 cũng hoàn thành xác minh và vô hiệu hóa ngữ cảnh cũ.
5. Frontend phân nhánh theo kết quả máy chủ. Chuyển người chờ sang `/verify-email`, giữ đường quay lại đã được kiểm tra, chỉ hoàn tất xác thực sau khi có user/phiên. Giữ đường xác minh tự nguyện trong Studio; xử lý chính xác khi đổi tài khoản, logout hoặc mở nhiều tab. Cùng một thiết bị không được dùng ngữ cảnh tài khoản A để xác minh B.
6. Chuẩn bị bật theo môi trường. Trước khi bật cho đăng ký mới, xác nhận mail thử đến đúng hộp thư; không yêu cầu mọi lần đăng nhập kiểm tra tình trạng relay. Nếu relay lỗi khi đã bật, trả thông báo tạm gián đoạn và cho thử lại. Tài khoản đã xác minh và nhóm cũ vẫn đăng nhập. Khi cần tạm dừng tiếp nhận nhóm mới do sự cố, bảo toàn trạng thái chờ đã tạo và duy trì xác nhận mã còn hạn. Triển khai reader/route tương thích trước khi phát sinh bản ghi chờ; khi quay lui dùng bản còn hiểu trạng thái chờ.

### P4 · Cải thiện WCAG 2.2 mức AA trong các luồng xác thực

| Kiểm tra | Việc cần làm và cách quan sát |
|---|---|
| Bàn phím và focus · 2.1.1, 2.4.3, 2.4.7, 2.4.11 | Tab/Shift+Tab/Enter đi theo thứ tự đọc. Focus nhìn thấy và không bị thanh nổi che. Khi chuyển sang nhập mã, đưa focus đến tiêu đề bước hoặc ô mã. Khi submit lỗi, đưa đến lỗi hoặc trường liên quan. Không giành focus khi người dùng đang gõ. |
| Nhãn, lỗi và trạng thái · 1.3.1, 3.3.1–3.3.3, 4.1.2–4.1.3 | Gắn nhãn và mô tả thực cho mỗi trường. Nối lỗi mật khẩu/mã qua `aria-describedby` và `aria-invalid`. Nút hiện mật khẩu có tên và trạng thái. Thông báo đang gửi, nhận yêu cầu và hoàn tất được đọc đúng một lần. Đồng hồ đếm ngược không đọc từng giây. |
| Đăng nhập dễ tiếp cận · 1.3.5, 3.3.7–3.3.8 | Ô đăng nhập hỗ trợ password manager, ô đổi/reset dùng `new-password`, mã dùng một ô `one-time-code`, cho dán toàn bộ và giữ số 0 ở đầu. Giữ email qua các bước để người dùng khỏi nhập lại trong cùng lượt. |
| Kích thước, tương phản và reflow · 1.4.3, 1.4.4, 1.4.10, 1.4.11, 2.5.8 | Kiểm tra sáng/tối, chữ thường 4.5:1, chữ lớn 3:1, chỉ báo điều khiển cần thiết 3:1. Kiểm vùng bấm 24×24 CSS px hoặc ngoại lệ khoảng cách phù hợp. Kiểm tra cỡ chữ 200%, chiều rộng 320 CSS px, thông báo lỗi dài và nút gửi lại. |

Rà và sửa theo chênh lệch quan sát được trên giao diện tiếng Việt/Anh. Tận dụng Playwright hiện có cho kiểm tra focus, tên điều khiển, trạng thái và hoàn thành luồng. Thử thủ công một lượt với bàn phím và trình đọc màn hình sẵn có, ưu tiên NVDA hoặc Narrator trên Windows. Ghi trình duyệt, công cụ, bước và kết quả; phần chưa thực hiện ghi rõ. Mục tiêu là mức AA cho tiêu chí liên quan trong các màn hình này. Một lần quét tự động chưa đủ kết luận toàn website đạt WCAG.

### P5 · Tích hợp, nghiệm thu và đưa vào sử dụng

| Ca cần chứng minh | Kết quả cần đạt |
|---|---|
| Đăng ký mới → xác minh → Studio | Trước mã đúng, `/me` trả khách và route cần quyền từ chối. Sau mã đúng có phiên và về đích hợp lệ. |
| Đóng tab, mở lại, bấm gửi hai lần, thư đến chậm | Có cách tiếp tục. Mã còn hợp lệ sử dụng được; gửi lại cho kết quả rõ ràng. |
| Chuyển từ verify sang reset, OTP hết hạn/sai, chọn mật khẩu bị chặn rồi sửa | Phân biệt mục đích của mã. Mã đúng còn hạn tiếp tục được sau khi sửa mật khẩu. Reset thành công xác minh email và làm các phiên cũ hết hiệu lực. |
| Tài khoản cũ Sender/Creator/Admin, người đã xác minh, OAuth, fixture | Luồng dự kiến vẫn hoạt động, đúng vai trò, không đánh dấu đã xác minh giả. Tài khoản công khai mới không thể tự chọn diện miễn. |
| Danh sách mật khẩu và dịch vụ ngoài | Kiểm cả ba điểm thiết lập mật khẩu. Chặn khi khớp toàn bộ; cho qua cụm dài chỉ trùng một phần, kết quả padding bằng 0, mật khẩu cũ khi login và mật khẩu đạt danh sách cục bộ khi dịch vụ ngoài lỗi. |
| Tính nhất quán | JSON, MySQL, hai lần xác nhận cùng lúc, ứng dụng khởi động lại, lỗi relay và cấp phiên sau khi đã xác minh. Dữ liệu cũ đọc được. |
| Giao diện và bản triển khai | Browser chạy luồng thật với hộp thư thử riêng. Kiểm thêm một lần nhận thư qua relay được cấp ở staging trước khi bật. Ghi riêng kết quả staging, thử thủ công trợ năng và CI. |

**Trình tự.** P0 trước. P1 và P2 có thể làm song song khi thống nhất điểm nối ở reset. P4 có thể rà giao diện hiện tại ngay sau P0. P3 dùng hợp đồng P0 và vòng đời OTP của P1. Phần sửa giao diện cuối của P4 theo trạng thái P3. P5 chạy khi ghép các phần. Không cần một lần duyệt riêng sau mỗi giai đoạn.

**Kiểm chứng và bàn giao.** Chạy test tập trung sau mỗi phần. Khi tích hợp, chạy `npm run test:auth`, các suite gateway/monolith và browser hiện hành liên quan; dùng CI sẵn có cho tập rộng. Kiểm MySQL trên dữ liệu tách biệt khi thay đổi cách ghi trạng thái. Cập nhật tài liệu Auth về cấu hình relay, chế độ thử, cách bật, xử lý gián đoạn và giới hạn suy giảm của tra cứu mật khẩu. Báo rõ điều gì đã chạy, môi trường nào đã nhận email thật và việc nào cần quyền vận hành. Chỉ sử dụng số liệu tổng hợp để quan sát gửi thư lỗi, xác minh hoàn tất và tra cứu mật khẩu suy giảm.

## Tài liệu đối chiếu

- Tiêu chí mật khẩu phổ biến/đã bị lộ và so khớp toàn bộ giá trị. [NIST SP 800-63B-4 §3.1.1.2](https://pages.nist.gov/800-63-4/sp800-63b.html#passwordver)
- Tra cứu range và phản hồi padding. [HIBP Pwned Passwords](https://haveibeenpwned.com/API/v3#PwnedPasswords)
- Phản hồi trung tính, mã dùng một lần và xử lý phiên trong khôi phục. [OWASP Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)
- Các tiêu chí tiếp cận mức A/AA và cơ chế hỗ trợ dán, tự điền. [WCAG 2.2](https://www.w3.org/TR/WCAG22/) · [Accessible Authentication](https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html)
