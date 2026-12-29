# Tự động ghi nhận biến động số dư với Gmail IMAP

## 1. Bật xác minh 2 bước và tạo App Password

1. Trong mỗi tài khoản Google nhận thư ngân hàng, mở **Bảo mật → Xác minh 2 bước** và bật tính năng này.
2. Mở [Mật khẩu ứng dụng của Google](https://myaccount.google.com/apppasswords) trong từng Gmail, đặt tên `SuperNaBo`, tạo và sao chép App Password 16 ký tự của tài khoản đó. Nếu Nam và Hà dùng Gmail riêng, mỗi người tạo một mã. Một số tài khoản do tổ chức quản lý có thể cần quản trị viên cấp quyền. Xem [hướng dẫn của Google](https://support.google.com/accounts/answer/185833).
3. Trong **Ví & Thẻ**, kiểm tra ngân hàng, loại ví, đơn vị tiền và 4 số cuối của thẻ hoặc tài khoản. Khi có nhiều ví trùng thông tin, SuperNaBo sẽ chờ bạn sửa thông tin ví trước khi ghi giao dịch.

## 2. Thêm biến môi trường Vercel

Trong dự án SuperNaBo, vào **Settings → Environment Variables**, chọn **Production** rồi triển khai lại. Đánh dấu mật khẩu và khóa là biến nhạy cảm. Xem [hướng dẫn Vercel](https://vercel.com/docs/environment-variables).

| Biến | Giá trị |
| --- | --- |
| `GMAIL_USER` | Địa chỉ Gmail 1, ví dụ Gmail của Nam |
| `GMAIL_APP_PASSWORD` | App Password 16 ký tự tạo từ Gmail 1 |
| `GMAIL_USER_2` | Địa chỉ Gmail 2, ví dụ Gmail của Hà. Để trống nếu cả hai dùng chung Inbox. |
| `GMAIL_APP_PASSWORD_2` | App Password 16 ký tự tạo từ Gmail 2. Thêm cùng `GMAIL_USER_2`. |
| `GMAIL_IMPORT_FROM` | Mốc giờ nhận thư cho cả hai Gmail, ví dụ `2026-12-06T09:00:00+07:00` là 09:00 ngày 06/12 giờ Việt Nam. Đặt mốc này nếu muốn bắt đầu nhập thư từ lúc lên Production. |
| `CRON_SECRET` | Khóa ngẫu nhiên ít nhất 32 ký tự dùng cho lịch quét |
| `GMAIL_BANK_SENDERS` (tùy chọn) | Danh sách thay thế các miền gửi mặc định. Dùng dạng `BANK=địa_chỉ` hoặc `BANK=@tên_miền`, phân cách bằng dấu phẩy. Mã hỗ trợ gồm `MB`, `BIDV`, `VPBANK`, `HSBC`. Ví dụ với địa chỉ đã kiểm tra `MB=alerts@mbbank.com.vn,BIDV=@bidv.com.vn`. |
| `WEBHOOK_API_KEY` (tùy chọn) | Khóa riêng ít nhất 32 ký tự cho Phím tắt iOS hoặc MacroDroid |

Mặc định app tìm thư trong Inbox từ các miền `mbbank.com.vn`, `bidv.com.vn`, `vpbank.com.vn`, `hsbc.com.vn` và `hsbc.com`. Đối chiếu địa chỉ gửi thực tế trong Gmail và cập nhật danh sách nếu ngân hàng dùng miền khác. App yêu cầu Gmail xác thực DMARC thành công cho miền gửi. Trong **Cài đặt → Tự Động Từ Gmail (IMAP) & Thông Báo**, bấm **Kiểm tra kết nối IMAP** để thử đăng nhập cả hai Gmail. Bản Preview và môi trường `DATA_SANDBOX=true` tắt tích hợp.

Để bắt đầu từ lúc lên Production, đặt `GMAIL_IMPORT_FROM` bằng mốc thời gian đã chốt và triển khai lại. Sau khi thấy dòng **Nhận thư từ** đúng giờ Việt Nam trong Cài đặt, dừng lịch cũ nếu có rồi bấm **Quét Gmail ngay**. Mốc dùng thời điểm Gmail nhận thư, bao gồm thư đến đúng giây đã chọn. App bỏ qua thư đến trước mốc mà chưa cần đọc nội dung. Giữ giá trị này sau khi bật lịch. Nếu giá trị sai định dạng, app chặn quét và báo lỗi trong Cài đặt. Nếu đã nhập thư trước khi thêm mốc, các giao dịch đó vẫn nằm trong sổ.

Mỗi Gmail theo dõi tiến độ riêng. Khi chưa đặt `GMAIL_IMPORT_FROM`, hộp mới có thể quét lại khoảng ba ngày trong lần đầu. Các lần tiếp theo quét chồng thêm một ngày để phát hiện thư mới. App mở Inbox ở chế độ chỉ đọc, cập nhật sổ ngay khi xác định chính xác ví và gán giao dịch cho chủ ví đã chọn trong **Ví & Thẻ**. Khi có hai Gmail, đối chiếu một email tiền ra mới từ mỗi người trước khi bật lịch tự động.

## Máy mua bán

Khi nội dung thư ngân hàng ghi rõ khoản mua một iPhone trên Shopee, TikTok Shop, Lazada hoặc Tiki, app dùng khoản ghi nợ đó để hiện máy trong **Máy mua bán**. Ví dụ `Shopee ip18prm 256` hiện là `iPhone 18 Pro Max 256 GB`. Với khoản trên sàn thiếu tên máy, dùng **Hộp Chờ Xác Nhận → Mua / pass máy** để nhập tên hoặc gắn giao dịch vào máy đã có.

Chọn **Ghi nhận pass**, nhập tiền thực thu rồi lưu. Để gắn tiền thu vào Ví & Thẻ, mở **Sửa thông tin** và chọn giao dịch nhận tiền có sẵn hoặc ví nhận. Nhập hoàn thẻ và ngày nhận trong **Hoàn thẻ, chi phí và ghi chú**. Tiền hoàn theo ngày nhận, khoản cũ thiếu ngày dùng ngày bán hoặc ngày mua. Lãi ròng của máy đã pass tính cả hoàn thẻ đã ghi. Shopee Xu theo dõi riêng.

## 3. Tạo lịch cron-job.org và bật Web Push

1. Tạo tài khoản miễn phí tại [cron-job.org](https://cron-job.org/en/faq/) rồi chọn **Create cronjob**. Dùng URL Production `https://supernabo.vercel.app/api/sync/gmail` và đặt lịch mỗi 2–5 phút để quét cả hai hộp thư.
2. Chọn phương thức **POST**, thêm header `Authorization` với giá trị `Bearer <CRON_SECRET>`. Chạy thử một lần và kiểm tra nhật ký trong **Cài đặt**.
3. Trên iPhone, mở SuperNaBo bằng Safari, chọn **Chia sẻ → Thêm vào MH chính**, mở app từ biểu tượng mới rồi bật Web Push trong **Cài đặt**. Mỗi thiết bị muốn nhận thông báo có thể bật riêng. Chạm vào thông báo để xem **Hộp Chờ Xác Nhận**.
4. Nếu từng dùng Gmail → Google Apps Script để nhập giao dịch, tắt lịch cũ trước lần quét IMAP đầu. SuperNaBo đối chiếu mã nội bộ Gmail với mã mà script cũ đã lưu để bỏ qua thư đã ghi. Một bản ghi cũ thiếu mã Gmail cần được đối chiếu với thư trong Inbox trước lần quét đầu.

## 4. Tạo Phím tắt iOS với Chạm hai lần mặt lưng

1. Sao chép nội dung biến động số dư mà app ngân hàng hoặc SMS cho phép sao chép. Nội dung cần có tên ngân hàng, 4 số cuối, số tiền và dấu/chiều biến động. Khi thông báo không sao chép được, mở app ngân hàng để lấy nội dung, hoặc dán/nhập mẫu theo nội dung hiển thị. Back Tap khởi chạy phím tắt từ clipboard, còn iOS không cấp quyền đọc thông báo của app khác cho phím tắt này.
2. Tạo phím tắt **Ghi biến động SuperNaBo** với hành động **Lấy bảng nhớ tạm** và **Lấy nội dung của URL**. Dùng URL `https://supernabo.vercel.app/api/ingest/quick`, phương thức **POST**, header `Authorization: Bearer <WEBHOOK_API_KEY>`, body **JSON** có trường `text` lấy từ bảng nhớ tạm. Thêm **Hiển thị kết quả** để biết đã ghi hay bị bỏ qua do trùng.
3. Chọn **Cài đặt → Trợ năng → Cảm ứng → Chạm vào mặt sau → Chạm hai lần** rồi chọn phím tắt vừa tạo. Xem [hướng dẫn Back Tap của Apple](https://support.apple.com/guide/shortcuts/run-shortcuts-tapping-iphone-apd897693606/ios).
4. Trên Android, MacroDroid có thể gửi cùng payload từ thông báo ngân hàng. Nếu có mã lần phát sinh ổn định, có thể gửi thêm `eventId` để nhận diện từng thông báo; mọi lần gửi lại phải dùng cùng mã. Khi chỉ gửi `text`, giữ lại ngày giờ, số dư hoặc mã giao dịch để phân biệt các biến động khác nhau. Khi Gmail và phím tắt cùng nhận một biến động, chọn một kênh nhập vì hai nguồn có thể dùng mã và nội dung khác nhau.

Giữ khóa trong phím tắt riêng và tránh chia sẻ bản phím tắt còn chứa khóa. Khi không có thông báo tiền vào, mở **Ví & Thẻ → ⚡ Khớp số dư** và nhập số dư ngân hàng đang hiển thị.

### VPBank Online

Danh sách mặc định nhận thêm đúng địa chỉ `vpbankonline@vpb.com.vn`. Nếu đặt `GMAIL_BANK_SENDERS`, biến này thay thế toàn bộ danh sách mặc định. Để nhận mẫu chuyển khoản này, giữ các mục đang dùng và thêm `VPBANK=vpbankonline@vpb.com.vn` vào danh sách, phân cách bằng dấu phẩy. Không mở rộng sang toàn miền. Vẫn cần kết quả DMARC hợp lệ.

Thư “Transfer Successful” có hai cột trích nợ và ghi có của cùng một giao dịch. Đối chiếu ví nguồn loại tài khoản ngân hàng VPBank theo 4 số cuối tài khoản trích nợ. Thẻ tín dụng VPBank không thay thế cho tài khoản thanh toán. Nếu thiếu ví, xem Hộp chờ và kiểm tra khoản đã nhập trước khi thiết lập ví rồi quét lại. Phải tránh cộng lặp các khoản đã nằm trong số dư đầu kỳ. Cửa sổ quét tay là 15 ngày.
