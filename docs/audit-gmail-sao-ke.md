# Kiểm tra lần hai · Sao kê và Cập nhật giao dịch

Bản đối chiếu là `8cf4a35`. Các ví dụ, số tiền và tên hộp thư dùng trong kiểm thử đều giả lập. Không ghi danh sách thư, mã nhận dạng tài khoản, số dư gia đình, log máy chủ hoặc thông tin đăng nhập vào báo cáo này.

## 1. Khoản đã trả bị cộng hai lần

Lúc ghi một giao dịch chuyển tiền tới thẻ, `addTransaction` cập nhật ví và gọi `applyCardPaymentToStatement`. Một giao dịch tạo trực tiếp từ email phía nguồn cũng có thể đã cập nhật sao kê. Khi thư phía thẻ về sau, `tryPairCardPayment` tìm giao dịch theo thẻ, số tiền và ngày. Trước đây hàm suy ra khoản chưa ghi chỉ vì chưa có sự kiện nhận thư phía thẻ. Nhập tay không có sự kiện này.

Ví dụ kiểm thử có sao kê 5 triệu đồng. Nhập trả 1 triệu rồi nhận thư khớp. Trước sửa có đúng một chuyển khoản nhưng đã trả 2 triệu. Sau sửa vẫn có đúng một chuyển khoản, đã trả 1 triệu, còn phải trả 4 triệu.

- Khi khớp một chuyển khoản đã tồn tại và sao kê đã ghi tiền trả, chỉ gắn biên nhận thư, giữ nguyên số dư và số đã trả. Không suy đoán cần cộng thêm dựa trên số tiền còn thiếu. Tiếp tục hỗ trợ trường hợp cũ có chuyển khoản tồn tại, số đã trả bằng 0 và chưa có biên nhận phía thẻ. Vẫn áp dụng giới hạn và cửa sổ kỳ sao kê có sẵn.
- Khi chuyển một dòng chi từ tài khoản thanh toán sang giao dịch trả thẻ lần đầu, vẫn cập nhật sao kê theo đường cũ. Không thay đổi cách ghép thẻ, chuyển tiền, tính thu chi, hạn mức hoặc phân bổ quỹ.
- Cùng quy tắc áp dụng cho quét tay, quét tự động và ghép các thư còn trong Hộp chờ. Thử gửi lại cùng mã, bản sao khác mã, thư đến trước khi nhập tay, sao kê có khoản trả trước đó và xóa khoản trả vừa khớp.
- Không tự sửa kỳ cũ. Trường tổng đã trả không có bảng phân bổ cho từng giao dịch nên không thể suy ra chắc chắn số đúng nếu lịch sử đã lệch. Khi đối chiếu, dùng số đã trả của đúng kỳ do ngân hàng cung cấp. Không tạo thêm chuyển khoản để chỉnh số theo dõi.

## 2. Kiểm tra đường đi của thư

Nút **Cập nhật giao dịch** ở Tổng quan và Cài đặt dùng chung `useManualGmailScan`, gửi POST đến `/api/sync/gmail/manual`. Nút đồng bộ trên đầu trang có thể gọi đường quét khác. Kiểm tra IMAP chỉ thử mở hộp thư. Ba thao tác có trạng thái khác nhau.

1. Hệ thống kiểm tra quyền, cấu hình từng Gmail, mốc nhập và khóa dùng chung. Mỗi lượt quét tay đối chiếu 15 ngày theo thời điểm thư tới, trong giới hạn mốc nhập.
2. IMAP mở INBOX ở chế độ chỉ đọc. Email phải thuộc miền được phép và qua kiểm tra DMARC. Lọc theo UID và mã thư, kiểm tra kích thước, phân tích nội dung và khớp ví.
3. Thư sao kê định kỳ được bỏ qua theo chủ đích. Giao dịch mới có thể vào sổ, chờ xác nhận hoặc khớp một khoản đã nhập. Thư chưa đọc được và thư không khớp ví có thể cần đối chiếu riêng.
4. Khoản chờ xác nhận đã tác động tới số dư ví, nhưng chưa vào lịch sử thông thường hoặc báo cáo. Kiểm tra Hộp chờ trước khi nhập lại. Thư đến sau lượt quét không thuộc kết quả của lượt đó.
5. Khi đối chiếu với dữ liệu thật, dùng thời điểm nhận và mã thư đã chuẩn hóa theo `gmailReceipt`. Không kết luận một thư bị mất chỉ vì số giao dịch mới trong lượt cuối bằng 0.

### Các lỗi đã xử lý

| Tình huống | Cách xử lý |
| --- | --- |
| Quét tay thành công nhưng từng Gmail vẫn thiếu trạng thái | Đọc riêng tiến độ tay của mỗi tài khoản đang cấu hình, giữ độc lập với mốc tự động. Hiện số thư đọc, đã xử lý trước, lưu, khớp và cần xem. |
| Một Gmail xong, Gmail kia cần thêm lượt | Lượt tiếp nối nhận biết hộp đã hoàn thành cùng lần quét. Không quét lại hộp đó hoặc ghi đè số vừa lưu bằng 0. Cộng dồn kết quả các trang liên tiếp. |
| Hết thời gian ngay sau bước tìm UID | Trước đây có thể đẩy con trỏ qua UID chưa xử lý và báo xong. Bây giờ giữ vị trí thực tế, trả về trạng thái chưa hoàn tất và đọc tiếp ở lượt sau. |
| Chỉ một trong hai cấu hình hợp lệ hoặc một hộp lỗi | Nêu rõ hộp cần kiểm tra và giữ kết quả hộp thành công. Tách lỗi kết nối, tìm, đọc và lưu. |
| Quét lại thư từng nhận | Cho biết có thư đã xử lý để phân biệt với chưa kết nối. Không đưa địa chỉ, khóa hộp thư hoặc con trỏ IMAP ra giao diện. |

Số thư đọc khác số giao dịch ghi mới. Số lưu của hộp thư có thể bao gồm giao dịch chờ xác nhận. Số cần xem có thể bao gồm cả thư còn chờ đối chiếu. Không cộng các số này để suy ra số giao dịch.

## 3. Kiểm tra dòng tiền

Chạy 36 tổ hợp trên dữ liệu giả gồm sáu mức thanh toán, hai trạng thái chờ hoặc đã xác nhận, ba mức nạp, rút hoặc giữ quỹ. Đối chiếu số dư từng ví, dư nợ, phần trả thừa, hạn mức nhóm, tài sản ròng, số được tiêu, thu chi và tiết kiệm tháng. Kết quả khớp trong 36 tổ hợp. Chạy thêm các nhóm kiểm thử có sẵn về chuyển nội bộ, rút tiền, sao lưu, ghép dữ liệu, khôi phục, xóa và chống ghi trùng.

Đã đối chiếu thêm mã tại `8cf4a35` với mã sau sửa trên 200 sổ mẫu, mỗi sổ 50 dòng qua hai tháng. Kiểm tra hai phạm vi báo cáo trên mỗi sổ được 400 tổ hợp. Kết quả so sánh trùng khớp cho số dư từng ví, tài sản gia đình, tiền được tiêu, tiền khả dụng, hạn mức, báo cáo tháng và lịch sử đã lọc. Phép so sánh này kiểm tra các công thức chung trên cùng dữ liệu đầu vào. Các đường nhập thư và ghép sao kê được kiểm tra bằng các ca riêng ở trên.

### Sửa và xóa khoản trả sao kê

Đã tái hiện và sửa hai lỗi với dữ liệu giả.

| Thao tác | Trước | Sau |
| --- | --- | --- |
| Đã trả 0 đồng, trả 1 triệu, sửa thành 600 nghìn rồi xóa | Sau sửa vẫn là 1 triệu, sau xóa còn 400 nghìn | Sau sửa là 600 nghìn, sau xóa về 0 |
| Kỳ 3 triệu đã trả 2,6 triệu, chuyển thêm 1 triệu rồi xóa khoản mới | Còn 2 triệu | Trở về 2,6 triệu |

Mỗi kỳ lưu số đã trả ban đầu và các khoản chuyển được ghi nhận theo mã giao dịch. Khi sửa hoặc xóa, tính lại tổng đã trả của kỳ, tối đa bằng dư nợ sao kê. Ví vẫn ghi đủ số tiền chuyển. Ví dụ khi còn thiếu 400 nghìn và chuyển lần lượt 1 triệu rồi 300 nghìn, xóa khoản 1 triệu thì vẫn còn khoản 300 nghìn và còn thiếu 100 nghìn.

Đổi kỳ hoặc nhập lại số đã trả khác với tổng hiện tại sẽ đặt mốc mới. Bật nhắc hạn vẫn giữ liên kết. Với giao dịch cũ thiếu liên kết, nếu không xác định được phần đã tính vào kỳ thì giữ nguyên tổng của kỳ đó và nhắc người dùng đối chiếu khi sửa hoặc xóa. Không tự sửa dữ liệu lịch sử.

Kiểm thử hồi quy dùng 120 tổ hợp số đã trả ban đầu, số sau sửa và khoản trả khác. Kiểm tra cả tải lại và ghép hai chiều với bản cũ sau sửa, sau xóa. Các ca riêng kiểm tra đổi ngày, đổi thẻ, đổi loại giao dịch, điều chỉnh tay, xóa ví nguồn và khoản trả được ghép từ thư.

### Dữ liệu và giới hạn

Không chạy quét ghi sổ hoặc sửa cấu hình production trong đợt kiểm tra. Kiểm thử tích hợp dùng IMAP, thời gian, dữ liệu gia đình và máy chủ giả lập. Giao diện dùng phản hồi giả lập cho cả trường hợp thành công và HTTP 502. Giữ nguyên chế độ mở không PIN. Cần giới hạn quyền truy cập từ bên ngoài nếu muốn sổ riêng tư. Nếu bật Gemini, đường dự phòng khi bộ đọc mẫu thư thất bại có thể gửi tiêu đề và nội dung thư tới nhà cung cấp. Đợt này không thay đổi đường đó.

## 4. Mẫu thư chuyển khoản VPBank Online

Miền gửi `vpb.com.vn` khác với `vpbank.com.vn`. Bộ lọc cũ bỏ qua địa chỉ chuyển khoản VPBank Online ngay ở bước tìm thư. Đã thêm đúng một địa chỉ vào danh sách mặc định. Cấu hình tùy chỉnh vẫn có quyền thay thế danh sách này, xem [cấu hình Gmail](GMAIL_IMAP_SETUP.md).

Bộ đọc riêng kiểm tra tiêu đề báo thành công, đúng thứ tự trích nợ và ghi có, số tiền VND ở hai cột bằng nhau và không suy đoán khi dữ liệu thiếu hoặc có phí khác 0. Không dùng AI để suy ra khoản này. Nếu chưa khớp tài khoản thanh toán nguồn, thư đã đọc được sẽ chờ đối chiếu khi quét tay. Không tự thêm ví, không dùng riêng cột ghi có để ghi thu. Khi xác định được hai ví, tiếp tục dùng luồng chuyển nội bộ sẵn có.

Đã thử trong môi trường cô lập với địa chỉ khác cùng miền, DMARC không đạt, tiêu đề báo thất bại, số tiền không khớp, thiếu số tài khoản, thư lặp, thiếu ví, bổ sung ví và quét lại. Chỉ trường hợp hợp lệ ghi một chuyển khoản giữa hai ví mẫu. Không thay đổi mã phân loại giao dịch của các ngân hàng khác.
