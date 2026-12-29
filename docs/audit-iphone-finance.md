# SuperNaBo · Rà soát ứng dụng gia đình

Mốc đối chiếu là `65155fc`. Bản này dành cho Nam duyệt trên nhánh `codex/iphone-finance-audit`. Toàn bộ số liệu minh họa dưới đây là dữ liệu giả lập.

## Vấn đề cần đối chiếu trước khi phát hành

**Cập nhật sau vòng hai.** Lỗi cộng trùng khi nhận thư đã được sửa trên nhánh thử. Phần sau mô tả kết quả trước khi sửa. Xem [báo cáo sao kê và Gmail](audit-gmail-sao-ke.md) để biết phạm vi bản sửa và hai rủi ro còn lại.

**Mức cao · Một lần trả thẻ có thể làm tăng số “đã trả” hai lần.** Tạo sao kê 5 triệu đồng, đã trả 0. Ghi một chuyển khoản 1 triệu tới thẻ, áp dụng bước cập nhật sao kê của thao tác nhập tay. Sau đó cho `ingestBankAlert` nhận thư báo tăng hạn mức khớp đúng giao dịch đó. Kết quả chạy cô lập là một giao dịch, trạng thái `matched`, số đã trả từ 1 triệu thành 2 triệu. Số còn phải trả hiển thị có thể thấp hơn thực tế, ảnh hưởng đến nhắc hạn. Đây là lỗi trong luồng tự ghép, tách biệt với thao tác đóng thư ở Hộp chờ đã sửa bên dưới.

- Ca kiểm thử cũ ở mục 5a trong `scripts/test-audit-round5.cjs` bắt đầu với số đã trả bằng 0 và giao dịch tồn tại sẵn. Để tái hiện, đặt cả số chuyển và số trong thư thành 1 triệu, gọi `applyCardPaymentToStatement` cho thẻ trước khi nhận thư, rồi so sánh số đã trả và số dòng trước và sau khi ghép.
- Đã thêm cảnh báo khi quản lý sao kê. Cần đối chiếu với ứng dụng ngân hàng khi nhập tay rồi nhận thư cùng khoản trả. Giữ nguyên thuật toán cập nhật sao kê theo yêu cầu của Nam. Chưa kiểm tra dữ liệu thật và chưa kết luận có kỳ nào bị ảnh hưởng.

**Quyền truy cập.** Giữ chế độ mở theo quyết định bỏ PIN. Nếu không có lớp bảo vệ bên ngoài, người có đường dẫn có thể vào ứng dụng khi chế độ mở được bật. Kiểm tra cùng nguồn chỉ bảo vệ một số thao tác ghi. Cần xác minh quyền truy cập của môi trường triển khai và tính riêng tư của kho mã, vì trong lịch sử kho có tệp dữ liệu gia đình. Đợt này không sửa tệp đó hoặc cấu hình triển khai.

**Gmail tự động.** Mã có đường đi cho quét thư, khớp giao dịch và đối chiếu. Trong `vercel.json` chỉ có lịch nhắc thẻ. Không xác nhận được có bộ lập lịch Gmail bên ngoài hay không. Không thay lịch, thông tin xác thực hoặc quy tắc phân loại thư.

## Thay đổi

| Khu vực | Trước | Sau |
| --- | --- | --- |
| Tổng quan | Số đang có nổi bật hơn số được tiêu. Vùng nhấn bao cả biểu đồ dễ mở nhầm ví. | Đặt số được tiêu lên đầu. Có nút giải thích từng số, hạn trả gần nhất, lối tắt và liên kết riêng tới ví cùng báo cáo. |
| Dòng tiền | Biểu đồ có nhãn “tích lũy” dù mỗi điểm là chênh lệch của một tháng. | Ghi rõ “Thu trừ chi · 6 tháng”. Số dư hiện tại tách khỏi kỳ báo cáo. |
| Điều hướng | Tiêu đề di động nhiều hàng. Chuyển tab có thể giữ vị trí cuộn cũ. | Thanh thao tác dưới trên điện thoại, trên cùng ở màn hình lớn. Chuyển tab về đầu trang, hỗ trợ vùng an toàn, hai nền màu và giảm chuyển động. |
| Lịch sử | Chọn năm tạm rồi đóng có thể đổi kỳ. Bộ lọc ngày có thể còn sau khi đổi tháng. | Chỉ đổi kỳ khi chọn tháng. Xóa ngày cũ khi chuyển kỳ, gom bộ lọc, có thao tác xóa lọc. Hộp thoại giữ và trả lại tiêu điểm. |
| Thẻ | Thanh mức dùng dễ bị hiểu theo nợ riêng khi thẻ dùng chung hạn mức. | Hiển thị riêng nợ từng thẻ, mức dùng của nhóm, cảnh báo thông tin không khớp và ưu tiên hạn gần. Dùng lại kết quả từ hàm tính hiện có. |
| Gmail | Một hộp thư lỗi có thể che mất kết quả hộp còn lại. Có thể đóng yêu cầu đối chiếu khi chưa có bản ghi trên cloud. | Nêu rõ quét chưa xong, tải lại phần đã lưu. Đợi ghi cloud rồi kiểm tra mã, loại chuyển, thẻ đích, số tiền và trạng thái giao dịch trước khi đóng thư. Gửi lại cùng mã an toàn. |
| Đồng bộ | Thông báo giữa các tab có thể tạo trạng thái đã đồng bộ giả. Dấu thời gian trùng nhau có thể che mất phiên bản mới. | Phân biệt thay đổi cục bộ với xác nhận máy chủ, kiểm tra phiên bản, giới hạn thời gian chờ và giữ thay đổi phát sinh khi đang tải. |
| Riêng tư | Một số logo ngân hàng tải từ bên thứ ba. | Dùng tài nguyên cục bộ hoặc tên viết tắt. Ảnh duyệt chỉ dùng dữ liệu giả. |

## Gỡ Máy mua bán

Đã xóa màn hình, biểu mẫu, bảng giá, nút truy cập và các thao tác tạo hoặc xóa bút toán chuyên biệt. Lịch sử có mã hoặc vai trò liên kết chỉ cho xem. Không xóa ví còn liên kết. Bản sao lưu đầy đủ vẫn chứa dữ liệu lưu trữ cũ và chỉ khởi động phần đọc này khi mở quản lý sao lưu. Giữ định dạng, API tương thích và các hàm kiểm thử dữ liệu cũ.

Giữ các phạm vi tính báo cáo hiện có khi có khoản ngoài gia đình. Quy tắc tự phân loại thư cũ vẫn có thể gắn `RESALE` cho giao dịch. Không tạo hồ sơ máy từ giao diện. Không chuyển loại giao dịch hàng loạt hoặc tính lại lịch sử khi nâng cấp.

## Kiểm chứng

- Chạy `bash .github/codex/verify.sh` trên bản sao cô lập của mã nguồn, loại trừ thư mục dữ liệu. Script kiểm tra parser, store, đồng bộ, API HTTP, hai cấu hình build, TypeScript và chế độ mở. Nhánh kiểm tra tương thích PIN chỉ dùng bí mật giả tại máy thử.
- Bổ sung hồi quy thư trả thẻ, phản hồi Gmail lỗi một phần, hai phiên bản cùng dấu thời gian, bảo vệ giao dịch cũ và gỡ giao diện.
- Mẫu có 3 thẻ, trong đó 2 thẻ dùng chung một hạn mức. Tổng hạn mức là 80 triệu, khả dụng 74,24 triệu, dư nợ 5,76 triệu. Tài sản ròng 8,02 triệu, quỹ 3 triệu, tiền được tiêu 5,02 triệu. Các ca này dùng công thức sẵn có.
- Phạm vi kiểm tra không bao gồm Safari trên iPhone vật lý, bàn phím iOS thật, gửi thông báo thật, đọc hộp thư thật, ghi dữ liệu nhà hoặc kiểm tra hạ tầng production.

### Đối chiếu bằng trình duyệt

| Kịch bản | Kết quả trên dữ liệu mẫu |
| --- | --- |
| Chromium 390×844 và 1280×844, WebKit 390×844 | Mở bốn tab, đổi sáng và tối, tải lại để kiểm tra giao diện đã chọn. Không tràn ngang trong các màn đã thử. |
| Số dư và lịch | Mở giải thích, chuyển tiêu điểm bằng bàn phím, đóng bằng Escape. Chọn năm khác rồi hủy vẫn giữ nguyên kỳ. |
| Lịch sử và ghi chép | Tìm và xem giao dịch, xóa lọc, mở chuyển tiền, kiểm tra hộp thoại quỹ, thẻ và khớp số dư. Ghi chi 20.000 đồng, còn 5.000.000 đồng được tiêu sau khi tải lại. |
| Khoản cũ chỉ có mã liên kết | Đổi phạm vi báo cáo làm tổng chi đổi từ 9.125.000 sang 9.260.000 đồng. Số được tiêu vẫn là 5.020.000 đồng. Không có nút sửa hoặc xóa trong chi tiết. |
| Xuất JSON | Đã mở tệp và kiểm tra giao dịch liên kết, hồ sơ, báo giá và quỹ trong bản sao lưu mẫu ở cả hai kích thước. |

Có thể chạy lại ca bảo vệ lịch sử bằng `python scripts/qa-iphone.py 3000` với Python 3.10+, Playwright, Chromium và bản thử cục bộ đã build, khởi động với `DATA_SANDBOX=true` trên cổng 3000. Script chặn truy cập bên ngoài, giả lập dữ liệu lưu trữ và từ chối chạy khi máy chủ không trả đúng mã bản thử. Đây là bài kiểm tra bổ sung ngoài `verify.sh`.

Lint chạy với ESLint 8 và eslint-config-next cài riêng trong môi trường kiểm tra. Không có lỗi. Còn 6 cảnh báo về thẻ ảnh và phụ thuộc hook React. Không đổi các gói phụ thuộc của ứng dụng.
