# Phase 3.6A - Giám sát hiệu năng Backend

## Bật/tắt

Khi không đặt `MOMEVIA_PERF_INTERVAL_MS`, backend production lấy mẫu mỗi 60 giây. Local và QA mặc định tắt.
Có thể chọn chu kỳ từ 30.000 đến 3.600.000 ms. Nếu đặt `0` và để trống webhook, backend tắt bộ đo.
Khi có webhook và chu kỳ bằng 0 hoặc chưa đặt, backend dùng 60 giây. Khởi động lại sau khi thay đổi.

Mỗi tiến trình ghi một bản tổng hợp `momevia.performance` khi kết thúc cửa sổ.
Admin xem mẫu gần nhất tại **Sức khỏe vận hành** (`/admin/operations`).
Khi đóng ứng dụng, bộ đo dừng và bỏ mẫu còn dang dở.

## Cảnh báo lỗi

- `MOMEVIA_ALERT_THRESHOLD=3` phát cảnh báo khi có từ 3 lỗi HTTP 5xx hoặc từ 3 lỗi thao tác MySQL trong một cửa sổ. Hai bộ đếm xét độc lập. MySQL tính cả giao dịch bị hủy do quy tắc nghiệp vụ.
- `MOMEVIA_ALERT_COOLDOWN_MS=300000` giới hạn cảnh báo lặp trên mỗi tiến trình trong 5 phút. Cả hai giá trị phải là số nguyên dương.
- Mặc định cảnh báo ghi vào log. Đặt `MOMEVIA_ALERT_WEBHOOK` trong kho bí mật của dịch vụ nếu muốn gửi POST JSON tới bộ nhận HTTPS. URL không chứa userinfo hoặc fragment. Backend từ chối chuyển hướng, giới hạn thời gian gửi 5 giây và chỉ thử lại nếu cửa sổ sau vẫn vượt ngưỡng. Môi trường test không gửi webhook thật.
- Ví dụ nội dung gửi đi là `{"event":"momevia.alert","windowMs":60000,"http5xx":3,"mysqlErrors":0}`. Không gửi URL yêu cầu, thông tin tài khoản, truy vấn hoặc stack trace.
- Kiểm tra ở staging bằng bộ nhận thử nghiệm. Xác nhận log và thông báo khớp số đếm. Xóa webhook và khởi động lại để ngừng gửi. Cần giám sát từ bên ngoài để phát hiện tiến trình đã dừng.

## Đọc số liệu

| Trường | Ý nghĩa |
| --- | --- |
| `windowMs` | Thời gian thực tế giữa hai mẫu, không giả định timer chạy đúng hạn |
| `process.cpuCorePercent` | CPU của tiến trình theo phần trăm một core; có thể vượt 100 |
| `process.rssBytes` | RSS tiến trình, không phải RAM toàn container |
| `process.heapUsedBytes`, `externalBytes` | Heap JS và bộ nhớ external của Node |
| `process.eventLoopUtilization` | Tỷ lệ hoạt động event loop trong cửa sổ (0–1) |
| `http.inFlight`, `peakInFlight` | Số request chưa kết thúc và đỉnh đồng thời |
| `http.groups` | 6 nhóm API cố định, static và other; thống kê HTTP status và request bị ngắt |
| `mysql.activeOperations`, `peakActiveOperations` | Số thao tác MySqlClient đang chạy hoặc chờ, không phải số kết nối vật lý |
| `mysql.operations.query` | Thời gian execute ngoài transaction, gồm chờ pool |
| `mysql.operations.transaction` | Thời gian toàn transaction gồm chờ pool, SQL, commit hoặc rollback |
| `errors` | Số thao tác MySQL thất bại, kể cả lỗi nghiệp vụ từ callback transaction |
| `p50UpperMs`, `p95UpperMs`, `p99UpperMs` | Cận trên xấp xỉ của bucket, không phải percentile chính xác |

Histogram dùng 12 bucket cố định, cận trên 5/10/25/50/100/250/500/1000/2500/5000/10000 ms
và bucket tràn (dùng max làm cận trên). Cửa sổ rỗng trả null cho độ trễ; tác vụ
bắt đầu ở cửa sổ trước và hoàn thành ở cửa sổ sau được đếm tại cửa sổ sau.
HTTP đo đến `finish` phía server (không phải thời gian người dùng nhận đủ byte);
request bị ngắt chỉ tăng `aborted`. SQL bên trong transaction không được đếm
lần nữa thành query độc lập. Không dùng private API của mysql2.

## Nghiệm thu trước khi tối ưu

- Chạy `node --test tests/unit/backend-performance.test.mjs` và `npm run test:database`.
- Đo local/QA độc lập trước: idle, catalog, lưu nháp Canvas và checkout sandbox.
- So sánh cùng workload, phiên bản và tài nguyên, ghi số lượng request mỗi cửa sổ.
- Đối chiếu log Node với CPU/RAM/network của Railway cho cả Backend và MySQL.
- Không suy ra chi phí từ CPU của riêng tiến trình; không giảm pool hoặc buffer
  chỉ dựa vào số liệu một cửa sổ. Độ trễ p95/p99 ít mẫu không đại diện tải thực.
- Chưa đo thời gian chờ connection riêng, số connection vật lý, CPU MySQL,
  container RSS hoặc chi phí. Không chạy load test trên production.

Không ghi SQL, tham số, URL, token, request/response body, IP, ID người dùng,
error message hoặc credential. Log là dữ liệu vận hành nội bộ; không công khai.
