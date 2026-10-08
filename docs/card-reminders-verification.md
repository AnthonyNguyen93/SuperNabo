# Kiểm tra nhắc thanh toán — 08/10/2026

Checkout kiểm tra: NaBoFinalV2, HEAD a7dd127. Các sửa bên dưới đang ở workspace, chưa deploy.

## Trạng thái xác minh

| Hạng mục | Bằng chứng | Giới hạn |
| --- | --- | --- |
| Deploy Vercel | Checkout chưa có liên kết .vercel, URL production xác thực hoặc credential Vercel | Chưa xác nhận deployment Ready, commit production, domain hoặc runtime env. GitHub deployment metadata không truy cập được: proxy trả 403. |
| Ngày hạn | Test qua các mốc 5/3/1/0, ranh giới ngày Việt Nam, ngày không tồn tại/năm nhuận | Dùng ngày hạn chính xác do người dùng nhập cho từng sao kê; không tự suy ra từ ngày chốt hoặc tổng dư nợ. |
| Điều kiện gửi | Thẻ CREDIT, bật nhắc, chưa lưu trữ, sao kê hợp lệ, amount - paid > 0 | Thẻ hiện có mặc định không bật; sao kê và số đã trả cập nhật thủ công. |
| Lịch | vercel.json: 0 2 * * *, tức 09:00 Việt Nam, mỗi ngày | Chỉ cấu hình mã nguồn; cần xác minh cron production/log chạy. Hobby có thể chạy trong khoảng 09:00–10:00. |
| Quyền nhận | Client xin Notification permission, đăng ký service worker và Push subscription | Chưa đọc được quyền trên điện thoại thật. iPhone yêu cầu iOS 16.4+, cài vào màn hình chính, mở từ icon để cấp quyền. |
| App đóng | Test mô phỏng service worker hiển thị push khi không có cửa sổ app; bấm thông báo mở app | Chưa test APNs/Web Push và hiển thị trên iPhone thật; server chấp nhận gửi không chứng minh thiết bị hiển thị. |
| An toàn dữ liệu | Test cron chỉ GET dữ liệu/subscription, SET receipt riêng; test giao dịch cũ qua | Không truy cập hay ghi production; dữ liệu tracked trong data/ không đổi. |

## Lỗi đã sửa

- Serverless không dùng file tạm để báo thành công khi đọc/lưu subscription Redis thất bại. Redis SET phải trả OK; HTTP 200 chứa lỗi vẫn thất bại.
- Lưu thất bại không thay đổi cache subscription; Redis key chưa tồn tại vẫn cho phép đăng ký lần đầu.
- Tắt thông báo truyền đúng mã gia đình, chỉ báo thành công khi máy chủ và thiết bị xác nhận.
- UI chỉ đánh dấu đăng ký khi còn quyền granted; nhãn “Đã đăng ký trên thiết bị” tránh khẳng định đã nhận push.
- Không đổi VAPID key, schema sao kê, dữ liệu tài chính hoặc cron kill switch.

## Validation

Đã qua: test-card-reminders, test-card-management (gồm giao dịch/transfer/payment/edit/delete/merge), test-push-key-rotation, test-card-auto-sync, test-push-persistence, test-reminder-background, tsc --noEmit và DATA_SANDBOX=true npm run build. Build bỏ qua lint; không khẳng định lint đã qua. Các kiểm tra push/cron dùng hạ tầng giả, không gửi tới người dùng thật. Không dùng build sandbox này để deploy production.

## Còn cần để xác nhận production

Cần URL đang dùng và quyền đọc Vercel deployment/env metadata/logs. Kiểm tra deployment Ready và commit; CRON_SECRET, CARD_REMINDERS_ENABLED, CARD_REMINDER_FAMILY_CODE, Redis REST và cùng bộ VAPID đang dùng; lịch cron và log kết quả. Không đưa secret vào chat/Git, không tự xoay key.

Sau khi bản sửa được deploy đúng cấu hình, cần test trên thiết bị thật đã cấp quyền: nhận thông báo thử, đóng app và nhận push, kiểm tra chạy cron bằng sao kê giả trên hạ tầng tách biệt, rồi đối chiếu log production. Không sửa sao kê thật để tạo tình huống test. Chưa thực hiện các bước này trong phiên kiểm tra.
