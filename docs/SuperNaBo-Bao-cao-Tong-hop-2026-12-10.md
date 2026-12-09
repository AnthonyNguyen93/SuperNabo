# SuperNaBo — Báo cáo tổng hợp

| | |
|---|---|
| **Ngày báo cáo** | 10/12/2026 |
| **Ứng dụng** | SuperNaBo / Nabo Final — https://supernabo.vercel.app/ |
| **Kho mã nguồn** | https://github.com/AnthonyNguyen93/SuperNabo.git |
| **Trạng thái mã nguồn tại thời điểm báo cáo** | main `8d84393a` (merge PR #25, 10/12/2026) |
| **Người viết** | Muse (trợ lý cá nhân của Nam), theo yêu cầu của Nam ngày 10/12/2026 |
| **Mục đích** | Tài liệu tham chiếu đầy đủ và tự chứa về ứng dụng: cách sử dụng, luồng tiền, logic tính toán, ngữ cảnh và mong muốn của chủ app, các case có thể sai — để Nam sử dụng lâu dài và để đưa cho Antigravity audit toàn diện. |
| **Dữ liệu trong báo cáo** | Số liệu thật trên production, kiểm chứng ngày 09/12/2026 (xem §9). Các con số ví dụ trong §4 và §8 được ghi rõ là ví dụ. |

---

## 1. Tổng quan ứng dụng

SuperNaBo (tên đầy đủ Nabo Final) là ứng dụng quản lý tài chính gia đình của **Nam (Nguyễn Thành Nam)** và vợ **Hà (Nguyễn Nhật Hà)**. Ứng dụng dùng thật hàng ngày từ **01/12/2026**.

- **Production:** https://supernabo.vercel.app/
- **GitHub:** https://github.com/AnthonyNguyen93/SuperNabo.git
- **Công nghệ:** ứng dụng Next.js, deploy trên Vercel, đồng bộ Gmail qua IMAP, dữ liệu lưu localStorage/IndexedDB kết hợp đồng bộ cloud.
- **Người dùng:** Nam dùng chính. Hà là đồng người dùng (cùng đối soát, đặc biệt là Quỹ tiết kiệm chung — xem §4). **Tài khoản/thẻ của Hà CHƯA được thêm vào app** — chỉ thêm khi app chạy ổn định cho Nam. Gmail của Hà là `nhatha310` (chưa xác nhận domain; thư ngân hàng của Hà đi về hộp thư đó). App hiện tại chỉ quét Gmail của Nam, nên giao dịch của Hà sẽ không tự nhập cho tới khi Gmail của Hà được kết nối hoặc nhập tay.
- **Thành viên trong app:** Nam, Hà, Cả nhà (Chung). **Danh mục:** 15 danh mục (baseline).
- **Thông báo đẩy (push) tới cả 2 iPhone:** đã kiểm tra, PASS.
- **PIN không phải là lỗi:** Nam đã gỡ bỏ hoàn toàn PIN ngày 06/12/2026. App mở thẳng vào (chỉ chớp nhanh "Đang kiểm tra…") là **cố ý**. Không được báo PIN là lỗi, không được yêu cầu thêm lại PIN.

### 1.1. Tài khoản và thẻ đang theo dõi (production, kiểm chứng 09/12/2026)

Sau PR #25, app có **11 ví/thẻ** (trước đó 12; ví "Quỹ Tiết Kiệm Chung" đã bị xóa — xem §4). Tổng hạn mức thẻ: **395.000.000đ**.

| # | Ví / Thẻ | Loại | Số dư / Dư nợ (09/12/2026) |
|---|---|---|---|
| 1 | Tài khoản MB (0889082668) | Tài khoản ngân hàng | 3.616.682đ |
| 2 | Tài khoản VIB (tài khoản thanh toán •5861) | Tài khoản ngân hàng | 50.500.000đ |
| 3 | Ví Tiền Mặt | Tiền mặt | 3.000.000đ |
| 4 | TK Siêu lãi ngày MB | Tài khoản tiết kiệm lãi ngày | 35.269.027đ |
| 5 | VIB MAX •0982 | Thẻ tín dụng | Nợ 37.914.000đ |
| 6 | VPBank Mastercard •4992 | Thẻ tín dụng | Nợ 5.753.350đ |
| 7 | MB Visa •1374 | Thẻ tín dụng | Nợ 5.672.650đ |
| 8 | MB JCB •9009 | Thẻ tín dụng | Nợ 1.431.713đ |
| 9 | MB Mastercard •4433 | Thẻ tín dụng | Nợ 7.836.000đ |
| 10 | Tài khoản BIDV | Tài khoản ngân hàng | 0đ (chưa có số thật) |
| 11 | Thẻ Tín Dụng VPBank •2450 | Thẻ tín dụng | 0đ (chưa có số nợ thật) |

Lưu ý:

- "Tài khoản VIB" trong app là **tổng** VIB: tài khoản chính 098795861 (500.000đ) + Tài khoản Siêu Lợi Suất (50.000.000đ). Khoản 50.000.000đ chuyển mua chứng chỉ Siêu Lợi Suất ngày 08/12 15:00 là chuyển nội bộ trong VIB, không làm đổi tổng 50.500.000đ.
- "TK Siêu lãi ngày MB" 35.269.027đ = gốc 35.000.000đ + lãi 269.027đ.
- Số dư BIDV, số nợ VPBank •2450 và lượng tiền mặt thực tế đang cầm (sau khi đã tiêu tiền mặt) **chưa được Nam cung cấp** — giá trị 0đ / 3.000.000đ trong app chưa được xác nhận là số thật.
- Ngoài 11 ví trên, Nam còn **ít nhất 1 tài khoản của riêng mình KHÔNG có trong app** — anh gọi là **"quỹ đen"** (xem §5). Không được tự ý thêm quỹ đen vào app.

---

## 2. Cách sử dụng app

### 2.1. Dashboard (Tổng quan)

Màn hình chính hiển thị 4 con số tiền (xem công thức đầy đủ ở §3):

1. **Tiền đang có** — tổng tài sản (92.385.709đ).
2. **Tài sản ròng** — tổng tài sản trừ tổng nợ thẻ (33.777.996đ).
3. **Tiền được phép tiêu** — số tiền thực sự được phép tiêu (28.777.996đ). **Đây là con số quan trọng nhất với Nam.**
4. **Tổng dư nợ thẻ** — tổng nợ tất cả thẻ tín dụng (58.607.713đ), kèm ngày đến hạn gần nhất.

Mỗi dòng tiền có **dấu ⓘ** ở cạnh. Ấn vào dấu ⓘ sẽ hiện **công thức tính và cách tính chi tiết** (ví dụ: "Tiền được phép tiêu = Tài sản ròng 33.777.996 − Quỹ tiết kiệm chung 5.000.000 = 28.777.996đ"). Dấu ⓘ được thêm ở PR #25 theo yêu cầu của Nam, vì anh thấy mô hình tiền khó hiểu và muốn tự kiểm tra được số liệu từ đâu ra.

Bên dưới là biểu đồ dòng tiền tích lũy trong tháng (tháng 12/2026: thu 30.475.075đ − chi 2.256.343đ = 28.218.732đ) và lịch sử giao dịch gần nhất. Ấn vào một giao dịch sẽ mở **popup chi tiết** (9 trường: số tiền, loại, danh mục, ví, thành viên, ngày, ghi chú, trạng thái, nguồn) — có thể sửa và xóa ngay trong popup.

### 2.2. Ví & Thẻ

Liệt kê tất cả ví và thẻ, số dư/dư nợ từng cái, tổng tài sản, tổng nợ thẻ, tài sản ròng và tổng hạn mức thẻ (395tr, còn trống 336,4tr).

**Sửa số dư (thao tác quan trọng nhất):** Ví & Thẻ → chọn ví/thẻ → **Sửa** → gõ số dư thật (lấy từ app ngân hàng) → lưu. Về mặt kỹ thuật, sửa số dư sẽ điều chỉnh `initialBalance` để số dư hiển thị đúng về sau mà không tạo giao dịch bù. Dùng thao tác này để:

- Đưa số dư app về khớp với app ngân hàng sau khi đã nhập đủ giao dịch (xem thứ tự đúng ở §6.6).
- Sửa số nợ thẻ khi sao kê về (so sánh nợ thẻ trong app với sao kê/số nợ hiện tại trong app ngân hàng, khác thì sửa số dư thẻ).

**Ghi giao dịch trả nợ thẻ:** khi trả tiền thẻ, ghi một giao dịch **chuyển khoản** từ tài khoản trả (ví dụ MB) sang ví thẻ cần trả. Nợ thẻ sẽ giảm đúng số tiền đó.

**Thẻ Quỹ tiết kiệm chung:** trong mục Ví & Thẻ có một thẻ banner riêng "Quỹ tiết kiệm chung" với 2 nút **Nạp vào quỹ** và **Rút từ quỹ** (xem §4). Thẻ này không phải là một ví — không có số dư ví, không sửa tay, không xóa.

### 2.3. Thêm giao dịch mới

Nút thêm giao dịch mở form với 3 tab: **Thu nhập**, **Chi tiêu**, **Chuyển / Trả**. Mỗi giao dịch gồm: số tiền, danh mục, ví nguồn/ví đích, thành viên, ngày, ghi chú.

- **Thu nhập:** có tickbox **"Cho vào Quỹ tiết kiệm chung"** — tick vào nếu khoản thu này là tiền cho vào quỹ (ví dụ Hà đưa 5tr bảo cho vào quỹ). App sẽ tự cộng khoản đó vào Quỹ tiết kiệm chung (xem §4.3).
- **Chi tiêu:** có tickbox **"Rút từ Quỹ tiết kiệm chung"** — tick vào nếu khoản chi này lấy tiền từ quỹ ra tiêu. App sẽ tự trừ khoản đó khỏi Quỹ tiết kiệm chung.
- **Chuyển / Trả:** chuyển tiền giữa 2 ví trong app (ghi 1 giao dịch INTERNAL TRANSFER), hoặc trả nợ thẻ (chuyển từ tài khoản sang ví thẻ).
- Màu sắc: tiền vào (chuyển vào) hiện **xanh lá** kèm dấu +, tiền ra (chuyển ra) hiện **đỏ rose-600** (theo lựa chọn của Nam ngày 08/12).
- **Smart Paste:** dán nội dung sao chép (ví dụ tin nhắn/sao kê) để app tự điền form giao dịch. Lưu ý nhỏ đã biết: ngày trong bản nháp Smart Paste có thể hiển thị khác định dạng với lịch sử (ví dụ nháp "12/07/2026" trong khi lịch sử "07/12/2026"); giá trị đã lưu là đúng, chỉ hiển thị chưa thống nhất.

### 2.4. Hộp Chờ (triage inbox)

Nơi chứa các giao dịch quét từ Gmail mà app **chưa chắc chắn** và cần Nam xác nhận. Mỗi mục có 3 nút:

- **Khớp** — khớp mục này với một giao dịch đã có sẵn (ví dụ đã nhập tay trước đó).
- **Tạo** — tạo giao dịch mới từ mục này.
- **💸 Chi tiêu khác** — xác nhận 1 chạm: ghi luôn thành chi tiêu khác (theo quy tắc PR #22, §6.3).

Trạng thái kiểm chứng 09/12/2026: Hộp Chờ = **0 mục**. Nút "💸 Chi tiêu khác" **chưa từng được quan sát hoạt động với mục thật** (vì Hộp Chờ trống trong các lần kiểm tra) — vẫn là mục chưa kiểm chứng (xem §8.11).

### 2.5. Cần đối chiếu (reconcile queue)

Nơi chứa các thư ngân hàng mà app **không xử lý được** (lỗi phân tích `parse_error` hoặc không khớp được `unmatched` — ví dụ thư không có 4 số cuối tài khoản/thẻ để đối chiếu, hoặc thư không đúng định dạng đã biết). Mỗi mục có các nút **Bỏ qua / Khớp / Tạo**.

- Khi bấm "Cập nhật giao dịch", app sẽ quét lại các thư kẹt này bằng parser mới nhất (đã sửa ở PR #23).
- Trạng thái kiểm chứng 09/12/2026: còn **1 mục** — thư VIB ngày 07/12/2026, lý do "không tìm thấy 4 số cuối tài khoản/thẻ trong thư". Khoản chuyển 1.000.000đ VIB→MB ngày 07/12 20:54 liên quan đã được nhập tay vào lịch sử, nên bấm **"Bỏ qua"** mục này là an toàn. Nam chưa xác nhận đã bấm hay chưa — không tự ý bấm khi chưa có lệnh của Nam.
- **Không được bấm Bỏ qua / Khớp / Tạo trên Hộp Chờ đối chiếu khi chưa có phê duyệt rõ ràng của Nam**, trừ khi anh yêu cầu cụ thể.

### 2.6. Cập nhật giao dịch (nút quét Gmail)

Nút "Cập nhật giao dịch" quét **15 ngày Gmail gần nhất** (theo ngày thư đến) và tự ghi các giao dịch mà ngân hàng đã gửi thư. Sau mỗi lần quét, app báo đã đọc bao nhiêu thư và lưu bao nhiêu giao dịch mới (ví dụ lần quét 09/12 20:39: đọc 12 thư, lưu 0 giao dịch mới).

**Nút này làm được gì:** chỉ ghi được những gì **ngân hàng đã gửi thư và parser đọc được**. Xem chi tiết quy tắc ở §6.

**Nút này KHÔNG làm được:**

- Không ghi được lương/phụ cấp nếu không có thư (lương tháng 11 của Nam không có thư, phải nhập tay).
- Không ghi được tiền rút ATM bằng mã (MB không gửi thư xác nhận rút tiền — xem §5.3; PR #25 đã thêm parser đọc thư *tạo mã* để ghi giao dịch rút tiền, xem §6.5).
- Không ghi được tiền mặt đã tiêu, tiền bán máy nhận bằng tài khoản ngoài app, tiền trong các túi tiết kiệm (Siêu lãi) khi không có thư tương ứng.
- Không tự tính được số dư đầu kỳ trước 01/12.

**Thói quen khuyên dùng:** bấm "Cập nhật giao dịch" **mỗi 2–3 ngày, ít nhất mỗi tuần một lần**. Kiểm tra "Cần đối chiếu" mỗi khi có mục mới. **Mỗi tháng một lần** (hoặc mỗi lần sao kê thẻ về): đối chiếu số dư/số nợ trong app với app ngân hàng, lệch chỗ nào thì sửa số dư chỗ đó (xem §2.2).

### 2.7. Cài đặt → Gmail (nhật ký quét)

Mục "Tự Động Từ Gmail (IMAP) & Thông Báo" trong Cài đặt hiển thị nhật ký quét Gmail: từng thư đã đọc, kết quả xử lý (đã ghi / trùng lặp / lỗi / bỏ qua). Các nhãn cần biết:

- **"Bỏ qua thư cũ đã tính vào số dư"** (mã `skipped`): thư giao dịch thẻ MB nhận trước 2026-12-10 đã nằm trong số dư thẻ chỉnh tay nên bỏ qua, không tạo giao dịch trùng (quy tắc PR #24, §6.4).
- **"Bỏ qua vì đã đồng bộ gần đây"**: lần quét chạy quá sát lần trước nên bỏ qua.
- **Lỗi "không tìm thấy 4 số cuối tài khoản/thẻ trong thư"**: thư không đối chiếu được ví/thẻ, chuyển vào "Cần đối chiếu".

Lưu ý: Gmail **tắt** trong bản preview (sandbox). Nhật ký quét chỉ có ý nghĩa trên production.

### 2.8. Báo cáo tháng

Mục Báo cáo hiển thị tổng thu/chi theo tháng, theo danh mục, và lịch sử giao dịch đầy đủ (có lọc theo ví). Ấn vào giao dịch sẽ mở popup chi tiết như ở Dashboard.

### 2.9. Sổ máy (phone notebook)

Sổ theo dõi mua/bán điện thoại. Theo quyết định của Nam ngày 07/12, sổ máy đã **đơn giản hóa chỉ còn: mua / bán / giá / lợi nhuận** (không theo dõi thêm trường nào khác). Mua máy bằng thẻ tín dụng được ghi là nợ thẻ; chỉ khi bán máy thành tiền thì tiền mới được tính vào tài sản (xem §3 và §5.1).

### 2.10. Sao lưu / Khôi phục / Xóa sạch về 0đ

- **Sao lưu:** xuất file JSON sao lưu toàn bộ dữ liệu (ví, giao dịch, danh mục, thành viên). Ví dụ: bản sao lưu ngày 09/12/2026 (60.822 byte, 17 giao dịch tháng 12). File sao lưu **không chứa trạng thái Gmail** (danh sách thư đã xử lý, hàng chờ đối chiếu, nhật ký). Nên sao lưu trước mỗi lần thay đổi lớn.
- **Khôi phục:** nạp lại file sao lưu đã xuất. App tự lưu một điểm khôi phục trước mỗi lần xóa sạch.
- **Nút "Xóa sạch về 0đ" — CẢNH BÁO:** nút này giữ lại ví (đưa số dư và số dư ban đầu về 0), giữ danh mục và thành viên, **XÓA HẾT giao dịch**, và tự lưu điểm khôi phục "Trước khi làm sạch về 0đ". Nhưng nó **KHÔNG đụng tới trạng thái Gmail** (processedMessageIds, reconcileQueue, logs). Vì vậy sau khi xóa, bấm "Cập nhật giao dịch" sẽ **KHÔNG nhập lại được** các giao dịch đã xóa (thư vẫn bị đánh dấu đã xử lý → trả "trùng lặp", không tạo giao dịch mới); chỉ có khôi phục từ điểm lưu mới lấy lại được. Trong code cũng không có chức năng reset trạng thái Gmail. **Kết luận: không bao giờ dùng nút xóa để làm sạch rồi quét lại.** Đây là một cái bẫy đã được xác nhận bằng kiểm tra code ngày 09/12/2026.
- Bản preview đã từng bị xóa sạch về 0đ trong quá trình test (điểm khôi phục "Trước khi làm sạch về 0đ" tạo ngày 09/12 13:31:55). Dữ liệu preview không ảnh hưởng production.


---

## 3. Logic tiền — công thức và định nghĩa

Đây là phần quan trọng nhất của báo cáo. Công thức dưới đây là **mô hình cuối cùng do chính Nam chốt ngày 09/12/2026** (sau nhiều vòng giải thích và hiệu chỉnh), và đã được triển khai trong **PR #25, merge ngày 10/12/2026, commit `8d84393a`**.

Trước PR #25, Dashboard tính sai: "Tiền được phép tiêu" = Tổng tài sản − các khoản giữ riêng (trong đó có TK Siêu lãi ngày MB 35.269.027đ) = **57.116.682đ**, hoàn toàn **không trừ nợ thẻ**. Nam đã chỉ ra con số này sai: tiền bán máy trong tài khoản phần lớn là tiền mua máy bằng thẻ tín dụng, chưa trả, nên không thể tính là tiền được phép tiêu.

### 3.1. Bốn con số tiền

| # | Chỉ số | Công thức | Giá trị (09/12/2026) |
|---|---|---|---|
| 1 | **Tiền đang có** (tổng tài sản) | Tổng số dư tất cả tài khoản ngân hàng + tiền mặt | **92.385.709đ** |
| 2 | **Tài sản ròng** | Tổng tài sản − Tổng dư nợ thẻ | **33.777.996đ** |
| 3 | **Tiền được phép tiêu** | Tài sản ròng − Quỹ tiết kiệm chung | **28.777.996đ** |
| 4 | **Tổng dư nợ thẻ** | Tổng nợ tất cả thẻ tín dụng | **58.607.713đ** |

**Tiền được phép tiêu là con số quan trọng nhất với Nam** — số tiền thực sự được phép tiêu sau khi đã trừ hết nợ thẻ chưa trả và trừ đi tiền đã để dành vào Quỹ tiết kiệm chung.

### 3.2. Tiền đang có = 92.385.709đ

Tổng số dư tất cả tài khoản ngân hàng (mọi loại tài khoản) **cộng tiền mặt**:

| Thành phần | Số tiền |
|---|---|
| Tài khoản MB | 3.616.682đ |
| Tài khoản VIB | 50.500.000đ |
| TK Siêu lãi ngày MB | 35.269.027đ |
| Ví Tiền Mặt | 3.000.000đ |
| **Tổng** | **92.385.709đ** |

Lưu ý quan trọng (Nam đã sửa lại định nghĩa ngày 09/12 23:16): **tiền mặt PHẢI được cộng vào tổng tài sản**. Trước đó mô hình chỉ nói "tổng số dư các tài khoản ngân hàng" và dễ hiểu lầm là không gồm tiền mặt. Tổng 92.385.709đ hiện tại đã bao gồm 3.000.000đ tiền mặt.

Tiền trong các tài khoản này phần lớn là **tiền bán máy** (xem §5.1): bán được máy, tiền về tài khoản ngoài app trước, rồi Nam chuyển vào MB hoặc VIB. Tiền bán máy nằm trong tài khoản nhưng phần lớn là tiền mua máy bằng thẻ tín dụng — tức là **tiền chưa trả nợ**, không phải tiền tự do.

### 3.3. Tài sản ròng = 33.777.996đ (GIỮ LẠI)

```
Tài sản ròng = Tổng tài sản − Tổng dư nợ thẻ
             = 92.385.709 − 58.607.713
             = 33.777.996đ
```

Nam đã chốt **giữ lại** chỉ số Tài sản ròng (ban đầu anh hỏi có cần nó không, vì nó trùng với một trong các phương án tính "Tiền được phép tiêu"). Lý do giữ lại: nó là bước trung gian rõ ràng trong cách tính — Tiền được phép tiêu = Tài sản ròng − Quỹ tiết kiệm chung — và ấn dấu ⓘ sẽ hiện cả chuỗi tính này.

### 3.4. Tiền được phép tiêu = 28.777.996đ

```
Tiền được phép tiêu = Tài sản ròng − Quỹ tiết kiệm chung
                     = 33.777.996 − 5.000.000
                     = 28.777.996đ
```

### 3.5. Tổng dư nợ thẻ = 58.607.713đ

| Thẻ | Dư nợ | Ghi chú |
|---|---|---|
| VIB MAX •0982 | 37.914.000đ | Hạn mức 165tr; sao kê ngày 1, hạn trả 25/12/2026 |
| VPBank Mastercard •4992 | 5.753.350đ | Hạn mức 100tr; sao kê ngày 26, hạn trả 21/12/2026; sao kê gần nhất 5.586.350đ, trả tối thiểu 279.318đ |
| MB Visa •1374 | 5.672.650đ | Chung hạn mức 100tr với 2 thẻ MB còn lại; sao kê ngày 18, sao kê hiện tại 0đ |
| MB JCB •9009 | 1.431.713đ | Chung hạn mức 100tr; sao kê ngày 8, hạn trả 23/12/2026, trả tối thiểu 100.000đ |
| MB Mastercard •4433 | 7.836.000đ | Chung hạn mức 100tr; sao kê ngày 10, hạn trả 25; sao kê hiện tại 0đ |
| **Tổng** | **58.607.713đ** | Tổng hạn mức tất cả thẻ: 395tr |

**Cách chia nợ 3 thẻ MB (đã hiệu chỉnh ngày 09/12):** 3 thẻ MB chung một hạn mức 100tr. Tổng nợ 3 thẻ đo được từ hạn mức còn lại trong app MB: 100.000.000 − 85.059.637 = **14.940.363đ**. Chia đúng nhờ thư giao dịch thẻ MB (xem §6.4): Visa •1374 = 5.672.650đ (cộng dồn từ 10 thư thẻ, 29/11–06/12); JCB •9009 = 1.431.713đ (theo sao kê); MC •4433 = 7.836.000đ (**suy ra bằng phép trừ, chưa đo trực tiếp** — cần kiểm lịch sử MC trong app MB để xác nhận, xem §8.11).

### 3.6. Chu kỳ sao kê các thẻ

| Thẻ | Ngày sao kê | Ngày đến hạn | Hạn mức |
|---|---|---|---|
| VPBank •2450 | 20 | — | 30.000.000đ |
| MB Mastercard •4433 | 10 | 25 | Chung 100tr (3 thẻ MB) |
| MB Visa •1374 | 18 | — | Chung 100tr |
| MB JCB •9009 | 8 | 23/12/2026 (kỳ hiện tại) | Chung 100tr |
| VIB MAX •0982 | 1 | 25 | 165.000.000đ |
| VPBank Mastercard •4992 | 26 | 21 | 100.000.000đ |

Hạn trả thẻ tháng 12/2026 đã biết: VPBank •4992 ngày **21/12**, MB JCB •9009 ngày **23/12**, VIB MAX ngày **25/12**.

### 3.7. Hai quy tắc nền tảng (Nam chốt 09/12 23:13)

1. **Mua bằng thẻ tín dụng là nợ, nợ thì phải trả.** Mua cái gì bằng thẻ cũng là vay trước trả sau — vẫn phải trả. Vì vậy **TOÀN BỘ nợ thẻ chưa trả đều bị trừ khỏi Tiền được phép tiêu, kể cả phần chưa đến hạn** (trong 58.607.713đ có ~13,5tr nợ Visa + MC chưa đến hạn, phải sang tháng 1 mới trả). Cách tính này là cách chắc chắn nhất (conservative) — xem hệ quả ở §8.4.
2. **Chỉ tính tiền khi máy đã bán thành tiền.** Máy chưa bán thì không tính vào tài sản. Điện thoại tồn kho (đã mua bằng thẻ, chưa bán) **không** được tính là tài sản trong app. Vì vậy Tài sản ròng thấp hơn "tổng của cải thực sự" của Nam một chút khi anh đang cầm nhiều máy — nhưng với mục đích tính tiền được phép tiêu thì như vậy là đúng (máy chưa bán thì chưa thành tiền tiêu được).

---

## 4. Quỹ tiết kiệm chung

### 4.1. Quỹ là gì

**Quỹ tiết kiệm chung** là khoản tiền tiết kiệm chung của hai vợ chồng Nam và Hà.

- **Số tiền hiện tại: 5.000.000đ** (ngày 09/12/2026).
- **Đóng góp:** mỗi tháng hai vợ chồng tự bỏ vào khoảng **10–13tr**. Ngoài ra, ai cho tiền hoặc làm gì đó thừa ra thì cũng cho vào quỹ.
- **Tiền quỹ nằm ở đâu:** tiền quỹ **nằm lẫn** trong tài khoản VIB và/hoặc TK Siêu lãi ngày MB, trộn chung với tiền bán máy. Quỹ **không có tài khoản riêng**. Quỹ là một **con số khái niệm** (conceptual amount), không phải một ví.

### 4.2. TK Siêu lãi ngày MB và TK VIB KHÔNG PHẢI là Quỹ tiết kiệm chung

Đây là điểm dễ nhầm nhất, Nam đã nhấn mạnh nhiều lần:

- **TK Siêu lãi ngày MB (35.269.027đ)** và **TK VIB (50.500.000đ, trong đó có 50.000.000đ chứng chỉ Siêu Lợi Suất)** là nơi Nam **đỗ tiền bán máy chưa đến hạn trả** để ăn lãi theo ngày, chờ đến hạn trả thẻ. Đó là tiền bán máy, không phải tiền tiết kiệm.
- Tiền Quỹ tiết kiệm chung (5tr) nằm **lẫn trong** 2 tài khoản đó, cùng với tiền bán máy chờ trả thẻ. Từ số dư tài khoản không thể phân biệt được bao nhiêu là quỹ, bao nhiêu là tiền bán máy — số quỹ 5tr là do Nam (và Hà) tự nhớ và theo dõi.

Trước PR #25, app tính **toàn bộ** TK Siêu lãi ngày MB (35.269.027đ) là "khoản giữ riêng" và trừ khỏi Tiền được phép tiêu — **đây là một trong hai lỗi của công thức cũ** (lỗi còn lại là không trừ nợ thẻ). PR #25 đã sửa: Siêu lãi MB không còn bị trừ riêng nữa; chỉ trừ đúng Quỹ tiết kiệm chung (5tr).

### 4.3. Quỹ chỉ thay đổi bằng giao dịch — KHÔNG cho sửa tay

Đây là thiết kế đã được Nam chốt ngày 09/12 23:53:

- **Quỹ không có ô nhập số tay.** Ấn vào quỹ không có chỗ gõ số. Quỹ **chỉ thay đổi bằng giao dịch**, giống như một tài khoản bình thường:
  - **Nạp vào quỹ:** ghi giao dịch "Nạp vào Quỹ tiết kiệm chung" → quỹ tăng lên.
  - **Rút từ quỹ:** ghi giao dịch "Rút từ Quỹ tiết kiệm chung" → quỹ giảm xuống.
- **Số quỹ = tổng tiền nạp vào − tổng tiền rút ra.** Số quỹ ban đầu (5.000.000đ) là điểm xuất phát đã chốt ngày 09/12/2026.
- **Khi có tiền cho vào quỹ** (ví dụ Hà đưa 5tr bảo cho vào quỹ): ghi **một** giao dịch thu nhập 5tr và tick **"Cho vào Quỹ"** — app tự cộng 5tr vào quỹ. Một thao tác, không cần nhập tay số quỹ riêng (xem ví dụ tính toán ở §4.4).
- **Khi rút quỹ ra tiêu:** ghi giao dịch chi tiêu và tick **"Rút từ Quỹ"** — app tự trừ quỹ.
- **Ví "Quỹ Tiết Kiệm Chung" cũ đã bị XÓA trong PR #25.** Trước đây app có một ví tên "Quỹ Tiết Kiệm Chung" (số dư 0đ). Nếu ai đó gõ 5tr vào ví đó thì tổng tài sản sẽ bị **tính trùng** (vì 5tr đó đã nằm trong số dư VIB/Siêu lãi MB rồi). PR #25 đã xóa hẳn ví này khỏi danh sách ví, khỏi mọi dropdown chọn ví, khỏi bộ lọc — quỹ giờ chỉ còn là con số theo giao dịch. **Không bao giờ được tạo lại ví quỹ có số dư.**
- **Chuyển tiền quỹ giữa các tài khoản của Nam (ví dụ MB → VIB) không thay đổi gì cả** — đó là chuyển nội bộ: tổng tài sản, tài sản ròng, quỹ và tiền được phép tiêu đều giữ nguyên, chỉ là tiền chuyển từ túi này sang túi khác.

### 4.4. Ví dụ tính toán (đã kiểm chứng số học cùng Nam ngày 09/12)

**Ví dụ A — Hà đưa thêm 5tr cho vào quỹ:**

Trạng thái đầu: Tổng tài sản 92.385.709đ; Tài sản ròng 33.777.996đ; Quỹ 5.000.000đ; Tiền được phép tiêu 28.777.996đ.

Hà đưa 5tr, Nam ghi thu nhập 5tr (tick "Cho vào Quỹ"):

| Chỉ số | Trước | Sau | Thay đổi |
|---|---|---|---|
| Tổng tài sản | 92.385.709 | 97.385.709 | +5.000.000 |
| Tài sản ròng | 33.777.996 | 38.777.996 | +5.000.000 |
| Quỹ tiết kiệm chung | 5.000.000 | 10.000.000 | +5.000.000 |
| **Tiền được phép tiêu** | **28.777.996** | **28.777.996** | **không đổi** |

Tiền được phép tiêu **không giảm 5tr** (như Nam ban đầu lo) và cũng **không tăng**. Vì 5tr Hà đưa là tiền tiết kiệm, không phải tiền tiêu: tổng tài sản tăng 5tr nhưng quỹ cũng tăng 5tr, hai bên triệt tiêu nhau. Điều này đúng: 5tr đó không phải tiền được phép tiêu.

**Bắt buộc làm đủ 2 việc trong cùng một lần** (ghi thu nhập VÀ tick "Cho vào Quỹ"): nếu chỉ cập nhật quỹ lên 10tr mà chưa ghi 5tr tiền vào, tiền được phép tiêu sẽ tạm tụt xuống 23.777.996đ (sai — đang trừ quỹ 10tr trong khi tiền mới chưa vào tài khoản). Nếu chỉ ghi 5tr tiền vào mà chưa tick quỹ, tiền được phép tiêu sẽ tạm tăng lên 33.777.996đ (sai — tiền mới chưa được đánh dấu là quỹ). Thiết kế tick "Cho vào Quỹ" trong cùng một giao dịch (PR #25) chính là để loại bỏ rủi ro này: một thao tác, cả hai việc cùng xảy ra.

**Ví dụ B — Tiêu hết tiền, phải rút quỹ ra tiêu:**

Giả sử Nam đã tiêu hết 28.777.996đ tiền được phép tiêu (còn 0đ), giờ cần gấp 3tr nên rút quỹ ra tiêu.

- Trước khi rút: Tài sản ròng 10.000.000đ, Quỹ 10.000.000đ, Tiền được phép tiêu **0đ** (toàn bộ tài sản ròng đang nằm trong quỹ).
- Rút 3tr từ quỹ ra tiêu: Tổng tài sản −3tr; Tài sản ròng 10.000.000 − 3.000.000 = **7.000.000đ**; Quỹ 10.000.000 − 3.000.000 = **7.000.000đ**; Tiền được phép tiêu = 7.000.000 − 7.000.000 = **0đ (vẫn 0)**.
- Tiền được phép tiêu **không tăng**. Rút quỹ ra tiêu là đang dùng tiền tiết kiệm, không phải đang tạo ra tiền tiêu mới. Ròng và quỹ cùng giảm 3tr nên tiền được phép tiêu giữ nguyên. Muốn tiền được phép tiêu tăng trở lại thì phải có thu nhập mới (không cho vào quỹ) hoặc quyết định giảm quỹ xuống (tiết kiệm ít đi).

### 4.5. Rủi ro của quỹ và cách phòng

- **Quên ghi giao dịch quỹ:** nếu thêm tiền vào quỹ hoặc lấy tiền quỹ ra mà quên ghi giao dịch, số quỹ trong app sai → tiền được phép tiêu sai (xem §8.1). Cách phòng: cả hai vợ chồng cùng dùng app và **đối soát chéo** nhau về quỹ — Nam cho rằng nhờ vậy khó quên hơn. Ngoài ra quỹ có lịch sử giao dịch rõ ràng (ngày nào nạp/rút bao nhiêu, ai thực hiện) nên kiểm tra được.
- **Quỹ lớn hơn tài sản ròng:** nếu quỹ tích lũy vượt tài sản ròng, tiền được phép tiêu sẽ **âm**. App phải hiển thị số âm bình thường (không lỗi, không crash); số âm nghĩa là toàn bộ tài sản ròng đang nằm trong quỹ, cần rút quỹ ra mới có tiền tiêu (xem §8.6).


---

## 5. Luồng tiền của Nam

### 5.1. Kinh doanh điện thoại (nguồn tiền chính)

Nam mua bán điện thoại. Luồng tiền như sau:

1. **Mua máy bằng thẻ tín dụng** → nợ thẻ tăng (xem §3.7 quy tắc 1: mua bằng thẻ là nợ, phải trả).
2. **Bán máy** → người mua trả tiền vào **tài khoản ngoài app** của Nam (tài khoản "quỹ đen" — xem §5.2). Chỉ khi máy **đã bán thành tiền** thì tiền mới được tính vào tài sản (xem §3.7 quy tắc 2).
3. Nam **chuyển tiền bán máy** từ tài khoản ngoài app vào **tài khoản MB** (tài khoản chính) hoặc thỉnh thoảng chuyển thẳng vào **tài khoản VIB**. Cả MB và VIB đều đã có trong app, nên các khoản chuyển vào này được **nhập tay** vào app (app không tự ghi tiền vào khi không có thư ngân hàng).
4. Tiền bán máy chưa đến hạn trả thẻ được **đỗ vào TK Siêu lãi ngày MB hoặc TK VIB (Siêu Lợi Suất)** để ăn lãi theo ngày, chờ đến hạn trả thẻ (xem §4.2).
5. Đến hạn, Nam trả nợ thẻ bằng tiền trong các tài khoản (ghi giao dịch chuyển khoản từ tài khoản sang ví thẻ).

### 5.2. Tài khoản ngoài app ("quỹ đen")

Nam có ít nhất một tài khoản của riêng mình **không có trong app**, anh gọi là **"quỹ đen"**. Tiền bán máy về tài khoản này trước, rồi Nam mới chuyển vào MB/VIB.

- **Không được tự ý thêm quỹ đen vào app** — Nam chưa yêu cầu.
- Chuyển tiền từ MB **sang quỹ đen** được app ghi là **chi tiêu "Chi tiêu khác"** (vì đích đến là tài khoản ngoài app — theo quy tắc phân loại §6.2). Nếu số tiền **≥ 2.000.000đ**, giao dịch có thể rơi vào Hộp Chờ để xác nhận; dưới 2.000.000đ thì tự ghi theo quy tắc PR #22.

### 5.3. Lương và tiền vào không có thư

- **Lương tháng 11: 30.075.075đ** + **phụ cấp tháng 11: 400.000đ**, đều nhận ngày **07/12/2026** vào MB từ **CTY CP CONG NGHE AIRDATA** (lương 08:28:25, mã FT26341916854982; phụ cấp 08:31:17, mã FT26341431100961). Cả hai khoản đều **không có thư ngân hàng** nên app không tự ghi được — đã nhập tay ngày 09/12/2026.
- **MB là tài khoản nhận lương** và cũng là tài khoản chính nhận tiền bán máy.
- **Nguyên tắc chung (Nam chấp nhận): tiền vào không có thư thì nhập tay.** Nếu nhập sai thì số dư lệch, Nam tự biết đó là trách nhiệm của mình. Ngược lại, **tiền ra và mọi thứ thư ngân hàng thông báo phải được quét đầy đủ, không được sót** — đây là tiêu chuẩn nghiệm thu Nam đặt ra ngày 09/12/2026 (xem §6).

### 5.4. Rút tiền mặt bằng mã ATM (MB)

Nam rút tiền mặt bằng **mã ATM** (không dùng thẻ vật lý): tạo mã trên app MB, rồi ra ATM nhập mã để rút.

- **MB chỉ gửi thư "thông báo tạo mã rút tiền thành công"** (báo đã tạo mã). **MB KHÔNG gửi thư xác nhận đã rút tiền** đối với lần rút bằng mã. Đã kiểm chứng: khoản rút **3.000.000đ bằng mã ATM MB •2668 ngày 08/12/2026** không có thư xác nhận rút tiền nào trong Gmail (kiểm ngày 09/12 lúc 09:13 và 12:21 — chỉ có thư tạo mã). Vì vậy trước PR #25, khoản rút này **không bao giờ tự ghi được** và phải nhập tay: TRANSFER MB •2668 → Ví Tiền Mặt, 3.000.000đ, ngày 08/12.
- **PR #25 (merge 10/12/2026) đã thêm parser tự đọc thư tạo mã**: vì tạo mã thành công thì thường là sẽ rút tiền thành công (không ai tự nhiên đi tạo mã rút tiền làm gì), app giờ tự đọc thư "thông báo tạo mã rút tiền thành công" và ghi thành giao dịch rút tiền (MB → Ví Tiền Mặt). Parser này **chưa kiểm chứng được trên production** (cần một thư tạo mã mới sau khi merge; thư 08/12 đã có giao dịch nhập tay 3tr nên quét lại sẽ không trùng nhờ chống trùng theo số tiền + ngày + ví).
- **Case biên:** nếu hệ thống chậm và Nam phải tạo mã 2 lần, app có thể ghi 2 lần rút tiền trong khi thực tế chỉ rút 1 lần. Cách sửa: **sửa tay trong ví Tiền Mặt, giảm tiền xuống** cho đúng, hoặc xóa giao dịch rút trùng trong lịch sử (xóa giao dịch thì cả số dư lẫn lịch sử đều đúng).
- **Bảo mật:** mã số rút tiền ATM không bao giờ được ghi vào chat hay tài liệu.

---

## 6. Quy tắc quét Gmail và phân loại

### 6.1. Cách quét hoạt động

- **Quét tay** (nút "Cập nhật giao dịch"): quét **15 ngày gần nhất theo ngày thư đến**. Chỉ ghi được thư ngân hàng đã gửi và parser đọc được.
- **Quét tự động / cron:** chạy theo con trỏ (cursor) từng hộp thư, tự bắt kịp từ vị trí đã lưu. Trong `vercel.json` chỉ có cron `/api/cron/card-reminders` lúc 02:00 hàng ngày; **không tìm thấy cron Vercel cho `/api/sync/gmail`** (kiểm tra ngày 09/12/2026). Nút quét tay là cách chắc chắn nhất.
- **Thư MB về chậm:** thư MB nhiều khi về chậm. Quét tay xử lý được thư đến muộn nếu lần quét tiếp theo vẫn nằm trong cửa sổ 15 ngày theo ngày thư đến. Parser thư thẻ dùng "Ngày, giờ giao dịch" trong thư làm ngày giao dịch, không dùng ngày thư đến.
- **Không có phát hiện lệch số dư tự động:** parser trích `reportedBalance` và ingest có lưu/log nó, nhưng **không có gì so sánh với số dư ví để cảnh báo**. Lệch số dư chỉ phát hiện khi đối chiếu app với app ngân hàng (xem §2.6).
- **Chống trùng (dedup):** processedMessageIds ngăn ghi trùng thư; liên kết khớp tay (manual-match) ngăn trùng với giao dịch đã nhập tay. Không quan sát thấy ghi trùng trong thư tài khoản MB tháng 12.

### 6.2. Ba quy tắc phân loại của Nam (07/12/2026)

1. **Chuyển tiền giữa 2 ví trong app → 1 giao dịch INTERNAL TRANSFER**, thư phía nhận bị bỏ qua (không ghi 2 lần).
2. **Chuyển tiền sang tài khoản/thẻ ngoài app → chi tiêu "Chi tiêu khác"** (ví dụ chuyển sang quỹ đen).
3. **Rút tiền mặt ATM trong thư → TRANSFER sang Ví Tiền Mặt.**

### 6.3. Quy tắc tự ghi "Chi tiêu khác" (PR #22, merge 08/12/2026)

Khoản trừ nhỏ bằng VND (**< 2.000.000đ**), ghi chú không có từ khóa danh mục và không gợi ý chuyển nội bộ/trả nợ thẻ → **tự xác nhận thành "Chi tiêu khác"**. Các khoản có gợi ý chuyển nội bộ, khoản lớn (≥ 2tr) và khoản khớp từ khóa danh mục giữ nguyên cách xử lý cũ. Mỗi lần quét cũng xử lý lại các mục PENDING cũ trong Hộp Chờ theo cùng quy tắc. Hộp Chờ có thêm nút 1 chạm "💸 Chi tiêu khác".

**Lưu ý:** việc tự phân loại thu nhập thành "Thu nhập khác" **không** được triển khai làm quy tắc chung — chỉ thêm nếu Nam yêu cầu.

### 6.4. Parser thư giao dịch thẻ MB (PR #24, merge 09/12/2026)

- **Vấn đề gốc:** thư giao dịch thẻ MB từ `mbcard@mbbank.com.vn`, tiêu đề "Thông báo thông tin giao dịch thẻ", **không được đọc** — `mbcard` không có trong code, tiêu đề không có chữ "MB", nhãn số tiền "Giao dịch gần nhất" không khớp, và số thẻ che dạng `472615....1374` bị đọc nhầm 4 số cuối thành 2615 thay vì 1374. 10 thư thẻ (24/11–09/12, toàn bộ là Visa •1374) đã bị bỏ qua âm thầm: ở chế độ tự động chúng chỉ được ghi là lỗi, không vào "Cần đối chiếu", không thành giao dịch.
- **Cách sửa (parser `parseMbCardMail`):** ngân hàng lấy từ người gửi tin cậy (domain `@mbbank.com.vn`), không lấy từ tiêu đề; số thẻ che bằng dấu chấm cho ra 4 số cuối đúng (1374); số tiền lấy từ "Giao dịch gần nhất", dấu quyết định chiều; ngày giao dịch lấy từ "Ngày, giờ giao dịch"; ghi chú lấy từ "Nội dung".
- **Chi tiêu thẻ → tự ghi** thành chi tiêu thẻ (qua luồng ingest bình thường, gồm quy tắc PR #22).
- **Trả sao kê thẻ → vào "Cần đối chiếu"** (mã `card_payment`), **không tự ghi** (vì không biết tài khoản nguồn, tự ghi có thể trùng nếu thư phía nguồn cũng được ghi).
- **Ngưỡng (cutoff) 2026-12-10:** thư thẻ MB nhận trước **2026-12-10T00:00:00+07:00** bị bỏ qua (đã nằm trong số dư thẻ chỉnh tay). Ingest đánh dấu `skipped:mb-card-mail-cutoff`, ghi log `skipped`, không tạo giao dịch, không tạo mục đối chiếu. Nhật ký Gmail có nhãn **"Bỏ qua thư cũ đã tính vào số dư"**. `GMAIL_PARSER_VERSION` tăng 3 → 4.
- **Đã xác nhận v4 live trên production ngày 09/12 20:40** (kiểm tra trực tiếp bundle JS production có chứa đoạn code `skipped` chỉ có ở v4). Kiểm chứng chức năng vẫn chờ thư thẻ MB mới: thư nhận từ 10/12 trở đi sẽ tự ghi đúng thẻ; thư trước đó bị bỏ qua kèm dòng log.
- **Không được thêm chi tiêu thẻ cũ hay các khoản trả sao kê cũ thành giao dịch** — số tiền đã nằm trong số dư thẻ chỉnh tay, ghi thêm sẽ trùng. Chỉ sửa phần chia nợ giữa 3 thẻ MB (đã xong ngày 09/12 15:46).

### 6.5. Parser thư tạo mã rút tiền ATM (PR #25, merge 10/12/2026)

- Parser mới `parseMbAtmCodeMail`: đọc thư MB "thông báo tạo mã rút tiền thành công" và ghi thành giao dịch rút tiền (MB → Ví Tiền Mặt). Xem lý do và case biên ở §5.4.
- `GMAIL_PARSER_VERSION` tăng 4 → 5.
- **Chưa kiểm chứng trên production** (cần thư tạo mã mới sau khi merge; Gmail tắt ở preview nên preview không kiểm được).

### 6.6. Thứ tự nhập liệu đúng: giao dịch TRƯỚC, sửa số dư SAU

Đây là quy tắc đã được **chứng minh bằng test kịch bản trên preview ngày 09/12** (dùng số liệu giả định, không phải số thật của Nam): nhập giao dịch trước, sửa số dư cuối cùng thì khớp 100%; sửa số dư trước rồi mới nhập giao dịch cũ sẽ **tính trùng**, làm tổng tài sản lệch **+45.000.000đ** (lương giả định 45tr bị tính 2 lần). Lý do: sửa số dư điều chỉnh `initialBalance` mà không tạo giao dịch bù, nên giao dịch nhập sau sẽ cộng thêm một lần nữa.

### 6.7. Các tính năng liên quan khác

- **F2 — chống trùng lặp nhật ký Gmail (PR #19): ĐANG TẠM DỪNG.** PR #19 đã tạo nhưng chưa merge, chưa lên production. Nam yêu cầu dừng mọi việc ngày 07/12 17:19 để anh dùng app. **Không merge PR #19, không tiếp tục F2** trừ khi Nam nói lại. Preview không kiểm được F2 vì Gmail tắt ở đó.
- **Thư không có 4 số cuối:** một số thư VIB/MB thật không cho ra 4 số cuối tài khoản/thẻ, nên bị đưa vào "Cần đối chiếu" với lý do "không tìm thấy 4 số cuối tài khoản/thẻ trong thư". PR #23 đã sửa việc quét lại các thư kẹt này, nhưng thư VIB 1.000.000đ ngày 07/12 vẫn không khớp được — đã giải quyết bằng nhập tay, không cần sửa code matcher cho khoản đó.
- **Thư kích hoạt thẻ VIB Sapphire ngày 09/12 09:11 không phải là giao dịch** — không được ghi thành giao dịch.
- **Thư VIB −4đ ngày 30/10 đuôi •0448 không bao giờ khớp tự động được** (không có ví nào đuôi 0448).
- **Định dạng thư ngân hàng thay đổi có thể làm hỏng parser** mà không báo rõ ở chế độ tự động (đã từng xảy ra: lỗi dính bảng HTML của mailparser, lỗi khớp 4 số cuối VIB/MB, và lỗi bỏ sót thư thẻ MB). Đây là rủi ro dài hạn — xem §8.3.


---

## 7. Ngữ cảnh và mong muốn của Nam

Phần này ghi lại **nguyên văn tinh thần** các trao đổi giữa Nam và Muse ngày 09/12/2026 (đặc biệt là buổi tối 20:55–23:53), vì đây là cơ sở để hiểu tại sao app được thiết kế như hiện tại — và để người audit hiểu đúng ý chủ app thay vì đoán.

### 7.1. Nam muốn Muse chủ động tối ưu, không muốn phải dạy từng bước

Nam đã nói thẳng ngày 09/12 (22:35):

> "Mà đéo hiểu sao tao đang muốn chúng mày tối ưu việc quản lí mà bây giờ lại đi chỉ ngược lại cách làm cho mày thế."

Ý của Nam: anh muốn Muse **tự nhìn ra cách quản lý tiền tối ưu và đề xuất cho anh**, chứ không phải anh ngồi chỉ từng bước cho Muse. Muse đã nhận lỗi, tóm tắt lại mô hình để Nam xác nhận, rồi mới làm. **Kỳ vọng này vẫn còn nguyên cho tương lai:** khi audit hoặc đề xuất cải tiến, hãy tự suy ra mô hình tối ưu từ dữ liệu và luồng tiền của Nam rồi đề xuất — đừng bắt Nam dạy lại từ đầu. (Muse đã ghi nhớ kỳ vọng này thành một preference lâu dài.)

### 7.2. "Tiền được phép tiêu" là con số quan trọng nhất

Nam nhiều lần nhấn mạnh: trong các con số trên Dashboard, **"Tiền được phép tiêu" là quan trọng nhất**. Anh muốn biết chính xác mình thực sự được tiêu bao nhiêu — sau khi đã trừ hết nợ thẻ chưa trả và trừ đi tiền đã để dành vào quỹ. Toàn bộ cuộc thảo luận tối 09/12 xoay quanh việc định nghĩa đúng con số này. Các con số khác (Tiền đang có, Tài sản ròng, Tổng dư nợ thẻ) phục vụ cho việc tính ra và kiểm chứng con số này.

### 7.3. Số liệu phải minh bạch, dễ hiểu — dấu ⓘ

Nam thấy mô hình tiền "hơi loằng ngoằng" và khó hiểu, và lo có những case quét mail tạo ra sai số mà anh không phát hiện được. Giải pháp anh tự đề xuất (09/12 23:36):

> "Có thể cho cái dấu tròn có chấm than ở giữa để ở cạnh các loại dòng tiền được hiển thị xong ấn vào là ra công thức tính để hiểu được không nhỉ"

→ PR #25 đã thêm dấu **ⓘ** ở cạnh mỗi dòng tiền trên Dashboard; ấn vào hiện công thức và cách tính chi tiết. Cùng với thói quen đối chiếu số dư app với app ngân hàng mỗi tháng (§2.6), đây là 2 lớp bảo vệ chống sai số.

### 7.4. Quỹ phải đơn giản và không thể sai do gõ nhầm

Nam chốt thiết kế quỹ theo hướng **không cho sửa tay, chỉ đổi bằng giao dịch** (xem §4.3) vì:

- Quỹ là tiền của cả hai vợ chồng; cả hai cùng dùng app và **đối soát chéo** nhau về quỹ nên khó quên cập nhật.
- Giao dịch có lịch sử rõ ràng (ngày, số tiền, người thực hiện, ghi chú) nên kiểm tra được; gõ tay một con số thì không có lịch sử và dễ gõ nhầm.
- Anh đã hỏi kỹ các case biên (Hà đưa thêm 5tr; tiêu hết tiền phải rút quỹ ra) trước khi chốt — xem ví dụ ở §4.4.

### 7.5. App phải tự động được chỗ nào tự động được

Nam muốn app **tự đọc thư tạo mã rút tiền ATM** thành giao dịch rút tiền (PR #25, §5.4) vì tạo mã thì gần như chắc chắn sẽ rút. Tương tự, anh kỳ vọng nút "Cập nhật giao dịch" tự điền đầy đủ lịch sử (xem §2.6 về giới hạn thực tế: nút chỉ điền được những gì ngân hàng đã gửi thư).

### 7.6. Mục tiêu dài hạn

App phải **đáng tin để dùng hàng ngày, lâu dài, cho cả hai vợ chồng**. Tài khoản của Hà sẽ chỉ được thêm khi app đã chạy ổn định cho Nam. Nam yêu cầu viết báo cáo này và đưa cho **Antigravity audit toàn diện một vòng** để yên tâm sử dụng lâu dài — đó là lý do báo cáo này tồn tại và phải thật chi tiết, chính xác, tự chứa.

---

## 8. Những điều còn lăn tăn — các case có thể sai

Mỗi mục gồm: **tình huống → hậu quả → cách phòng**.

### 8.1. Số quỹ trong app lệch với thực tế (quên ghi giao dịch quỹ)

- **Tình huống:** Nam hoặc Hà thêm tiền vào quỹ (ai cho tiền, thừa tiền) hoặc lấy tiền quỹ ra tiêu mà quên ghi giao dịch nạp/rút.
- **Hậu quả:** số quỹ sai → Tiền được phép tiêu sai. Thêm tiền vào quỹ mà không ghi → tiền được phép tiêu hiện **cao hơn** thực tế (tưởng tiêu được mà thực ra tiền đó đã là tiết kiệm). Lấy tiền quỹ ra mà không ghi → tiền được phép tiêu hiện **thấp hơn** thực tế.
- **Cách phòng:** cả hai vợ chồng cùng dùng app và đối soát chéo về quỹ; quỹ chỉ đổi bằng giao dịch có lịch sử rõ ràng (§4.3); dấu ⓘ hiện số quỹ đang dùng để tính, sai thì thấy ngay.

### 8.2. Tính trùng Quỹ tiết kiệm chung

- **Tình huống:** ai đó tạo lại ví "Quỹ Tiết Kiệm Chung" có số dư, hoặc gõ số quỹ vào một ví nào đó.
- **Hậu quả:** tổng tài sản bị đội lên đúng số quỹ (tính trùng — vì tiền quỹ đã nằm trong số dư VIB/Siêu lãi MB).
- **Cách phòng:** PR #25 đã **xóa hẳn ví quỹ** khỏi danh sách ví, mọi dropdown và bộ lọc; quỹ chỉ còn là con số theo giao dịch. Không bao giờ tạo lại ví quỹ có số dư.

### 8.3. Quét Gmail tạo sai số

- **Tình huống:** thư bị quét trùng (lỗi chống trùng); thư bị sót (lỗi parser, ngân hàng đổi định dạng thư, thư đến muộn quá 15 ngày); ghi nhầm ví; đọc sai số tiền/chiều giao dịch; chuyển nội bộ bị ghi thành 2 giao dịch riêng; trả sao kê thẻ bị phân loại nhầm thành chi tiêu.
- **Hậu quả:** số dư ví / nợ thẻ / tổng tài sản lệch dần theo thời gian (drift) mà không báo động.
- **Cách phòng:** chống trùng bằng processedMessageIds; liên kết khớp tay; dấu ⓘ hiện cách tính để phát hiện số sai; **đối chiếu số dư app với app ngân hàng mỗi tháng** (hoặc mỗi lần sao kê về) và sửa số dư khi lệch. Không có phát hiện lệch tự động trong app — đây là điểm yếu đã biết (xem §6.1).

### 8.4. Nợ thẻ trừ hết, kể cả phần chưa đến hạn — số được phép tiêu là số chắc chắn nhất

- **Tình huống:** Tiền được phép tiêu trừ **toàn bộ** nợ thẻ 58.607.713đ, trong đó có ~13,5tr (Visa •1374 + MC •4433) chưa đến hạn, phải sang tháng 1 mới trả.
- **Hậu quả:** số được phép tiêu thấp hơn cảm giác "tháng này còn tiêu được bao nhiêu". Đây là cách tính **chắc chắn nhất** (đảm bảo đủ tiền trả nợ), và là điều Nam muốn (nợ thì phải trả — §3.7), nhưng cần biết rõ: con số này đã trừ cả nợ chưa đến hạn.
- **Cách phòng:** không có gì phải sửa; chỉ cần hiểu đúng ý nghĩa con số. Nếu sau này Nam muốn thêm một con số "được phép tiêu trong tháng này" (chỉ trừ nợ đến hạn trong tháng), đó sẽ là tính năng mới — hiện tại chưa có.

### 8.5. Hàng tồn kho không được tính — Tài sản ròng không phải tổng của cải

- **Tình huống:** Nam mua máy bằng thẻ, chưa bán. Máy đang cầm có giá trị nhưng app không tính.
- **Hậu quả:** Tài sản ròng **thấp hơn** tổng của cải thực sự của Nam khi anh đang cầm nhiều máy. Với mục đích tính tiền được phép tiêu thì như vậy là đúng (máy chưa bán thì chưa thành tiền tiêu được), nhưng đừng hiểu "Tài sản ròng" là toàn bộ tài sản của Nam.

### 8.6. Quỹ lớn hơn tài sản ròng → Tiền được phép tiêu âm

- **Tình huống:** quỹ tích lũy vượt tài sản ròng (tiết kiệm nhiều hơn tài sản ròng hiện có).
- **Hậu quả:** Tiền được phép tiêu = số âm. App phải hiển thị số âm bình thường (không lỗi, không crash); số âm nghĩa là toàn bộ tài sản ròng đang nằm trong quỹ, cần rút quỹ ra mới có tiền tiêu. Dấu ⓘ của Tiền được phép tiêu đã giải thích trường hợp này.
- **Cách phòng:** kiểm thử hồi quy phải bao gồm case quỹ > tài sản ròng (test `scripts/test-dashboard-money-model.cjs` đã có các nhóm kiểm tra công thức).

### 8.7. Tạo mã rút tiền ATM 2 lần (hệ thống chậm)

- **Tình huống:** hệ thống chậm, Nam phải tạo mã rút tiền 2 lần → app (parser PR #25) có thể ghi 2 giao dịch rút tiền trong khi thực tế chỉ rút 1 lần.
- **Hậu quả:** số dư MB thấp hơn thực tế, tiền mặt cao hơn thực tế (lệch đúng số tiền rút).
- **Cách phòng:** sửa tay trong ví Tiền Mặt (giảm tiền xuống) cho đúng số dư, hoặc xóa giao dịch rút trùng trong lịch sử (xóa giao dịch thì cả số dư lẫn lịch sử đều đúng). Xem §5.4.

### 8.8. Bẫy "Xóa sạch về 0đ"

- **Tình huống:** dùng nút xóa để làm sạch rồi quét lại Gmail mong nhập lại dữ liệu.
- **Hậu quả:** giao dịch đã xóa **không bao giờ** được nhập lại (thư vẫn bị đánh dấu đã xử lý). Dữ liệu mất vĩnh viễn trừ khi khôi phục từ điểm lưu tự động.
- **Cách phòng:** không bao giờ dùng wipe-then-rescan làm cách khởi đầu sạch. Xem §2.10.

### 8.9. Build Vercel cũ (stale build)

- **Tình huống:** test trong vòng ~1–2 phút sau khi push/merge sẽ test phải **bản build cũ** — preview từng mất ~9 phút, production từng mất ~1 giờ. Ngoài ra, trên trình duyệt test cloud, hard reload không xóa được cache (phím tắt Ctrl+U / Ctrl+Shift+I không được chuyển tiếp).
- **Hậu quả:** kết luận test sai (tưởng tính năng chưa lên / tưởng lỗi còn đó).
- **Cách phòng:** sau push/merge luôn **chờ 2–3 phút** (preview nên chờ tới khi Vercel báo Ready); mở production/preview bằng URL có tham số phá cache (ví dụ `?v=pr25`). Bài học rút ra từ PR #25: lần re-test đầu tiên chạy 1 phút sau push đã test nhầm bản cũ; lần 2 dùng đúng alias theo nhánh mới cho kết quả đúng.

### 8.10. Preview không kiểm được Gmail

- **Tình huống:** Gmail tắt ở preview (sandbox), nên mọi hành vi liên quan Gmail — parser thư tạo mã ATM (PR #25), parser thư thẻ MB, nút Hộp Chờ khi có thư mới — **không thể kiểm trên preview**.
- **Hậu quả:** các parser mới chỉ kiểm chứng được trên production khi có thư thật mới (thư tạo mã ATM mới; thư thẻ MB nhận từ 10/12 trở đi).
- **Cách phòng:** kiểm chứng chức năng Gmail duy nhất bằng cách chờ thư thật trên production rồi kiểm tra log/giao dịch; không kết luận "deploy chưa live" chỉ vì không thấy dòng log (bài học từ PR #24: kết luận sai 2 lần vì không có thư thẻ nào được xử lý trong lần quét đó).

### 8.11. Các mục chưa kiểm chứng (tính đến 10/12/2026)

1. Nút **Khớp / Tạo** trong Hộp Chờ với một mục thật (chưa có cơ hội test end-to-end).
2. Nút 1 chạm **"💸 Chi tiêu khác"** trong Hộp Chờ (Hộp Chờ trống trong các lần kiểm tra nên chưa từng quan sát).
3. Layout mobile **390×844** trên iPhone thật của Nam và Hà (popup ví/thẻ đã sửa cho vừa màn hình ở PR #23 nhưng vẫn cần xác nhận trên máy thật).
4. **Lịch sử thẻ MC •4433** để xác nhận số nợ 7.836.000đ (hiện là số suy ra bằng phép trừ — xem §3.5).
5. Số thật của **tài khoản BIDV**, **lượng tiền mặt thực tế đang cầm**, **số nợ VPBank •2450** (đều đang 0đ trong app, chưa xác nhận).
6. Mục **"Cần đối chiếu" còn lại** (thư VIB 07/12 — bấm "Bỏ qua" được, xem §2.5).
7. **Thư thẻ MB đầu tiên** nhận từ 2026-12-10 trở đi (kiểm chứng parser PR #24 tự ghi đúng thẻ).
8. **Thư tạo mã rút tiền ATM đầu tiên** sau PR #25 (kiểm chứng parser mới, xem §5.4).
9. Dư nợ **MC •4433 suy ra** (mục 4) và số dư đầu kỳ MB tháng 12 (phần dư ~3.897.950đ chưa giải thích được nếu số dư đầu kỳ là 5.000.000đ — đã được hấp thụ bằng lần sửa số dư cuối cùng, không ảnh hưởng số dư hiện tại).
10. Việc Nam **chuyển MB → quỹ đen** để test (anh nói sẽ test tối 09/12; chưa xác nhận đã chuyển hay chưa, app ghi nhận ra sao).

### 8.12. Các vấn đề nhỏ đã biết khác

- **Smart Paste hiển thị ngày không thống nhất:** ngày trong bản nháp có thể hiển thị khác định dạng với lịch sử (ví dụ "12/07/2026" so với "07/12/2026"); giá trị đã lưu là đúng.
- **Chọn danh mục lần đầu nhảy về "Đi chợ & Siêu thị":** có thể là hiện tượng riêng của trình duyệt test cloud, chưa xác nhận trên máy thật.
- **Hộp thoại tóm tắt sau khi quét tay** (thiết kế ở PR #12) chưa từng thấy xuất hiện trong lần kiểm tra ngày 07/12 20:44.

---

## 9. Trạng thái hiện tại và lịch sử PR

### 9.1. Trạng thái production (kiểm chứng 09/12/2026)

| Chỉ số | Giá trị |
|---|---|
| Giao dịch tháng 12/2026 | 17 |
| Thu nhập tháng 12 | 30.475.075đ (lương 30.075.075đ + phụ cấp 400.000đ) |
| Chi tiêu tháng 12 | 2.256.343đ |
| Dòng tiền tháng 12 (biểu đồ) | 28.218.732đ |
| Tổng tài sản (Tiền đang có) | 92.385.709đ |
| Tổng dư nợ thẻ | 58.607.713đ |
| Tài sản ròng | 33.777.996đ |
| Tiền được phép tiêu (công thức mới, PR #25) | 28.777.996đ |
| Quỹ tiết kiệm chung | 5.000.000đ |
| Hộp Chờ | 0 mục |
| Cần đối chiếu | 1 mục (VIB 07/12) |

Lịch sử tháng 12 gồm: 13 giao dịch quét từ thư MB (chi tiêu 06–09/12 tổng 2.256.343đ; chuyển nội bộ MB→VIB 5.000.000đ ngày 07/12 và 46.500.000đ ngày 08/12 14:13) + 4 giao dịch nhập tay ngày 09/12 (chuyển VIB→MB 1.000.000đ ngày 07/12 20:54; rút ATM 3.000.000đ ngày 08/12; lương 30.075.075đ; phụ cấp 400.000đ). Không có lịch sử trước 01/12, không còn giao dịch test.

### 9.2. Lịch sử PR (đã merge)

| PR | Nội dung | Merge | Commit |
|---|---|---|---|
| #21 | Tự xử lý chuyển khoản qua Gmail (3 quy tắc §6.2) | 07/12 23:10 | `a60ea007` |
| #22 | Tự ghi "Chi tiêu khác" cho khoản trừ nhỏ <2tr; nút 1 chạm trong Hộp Chờ | 08/12 11:22 | `3555c98e` |
| #23 | Popup chi tiết giao dịch; popup ví/thẻ vừa màn hình iPhone; chuyển vào xanh lá / chuyển ra đỏ; quét lại thư kẹt | 09/12 ~12:33 | `8151cb99` |
| #24 | Parser thư giao dịch thẻ MB (`parseMbCardMail`), ngưỡng 2026-12-10, `GMAIL_PARSER_VERSION` 3→4 | 09/12 ~17:15 | `5c528e8b` |
| #25 | **Mô hình tiền Tổng quan + Quỹ tiết kiệm chung + parser thư tạo mã rút tiền ATM + dấu ⓘ** (công thức §3, quỹ theo giao dịch §4, xóa ví quỹ, `GMAIL_PARSER_VERSION` 4→5) | 10/12 02:07 (+07) | `8d84393a` |

**PR #19 (F2 — chống trùng lặp nhật ký Gmail): ĐANG TẠM DỪNG, chưa merge, chưa lên production.** Nam dừng ngày 07/12 17:19 để dùng app. Không merge, không tiếp tục trừ khi Nam nói lại.

### 9.3. Quy trình làm việc đã thống nhất (test-fix loop, 07/12/2026)

- Làm theo lô **5 kịch bản**: nghĩ ra 5 kịch bản → test trên production → sửa trên nhánh riêng → test lại trên preview/local → merge/deploy.
- **Chỉ merge/deploy sau khi `.github/codex/verify.sh` PASS và bản sửa PASS trên preview.** Build/test lỗi thì không bao giờ deploy.
- **Không bao giờ wipe / load dữ liệu mẫu / khôi phục dữ liệu production.**
- Mỗi lần merge trên GitHub có 1 thẻ phê duyệt để Nam bấm 1 lần.
- Đường deploy: push nhánh qua GitHub connector `push-files` (danh sách file thay đổi; snapshot toàn cây bị từ chối vì file nhị phân `public/apple-touch-icon.png`) → tạo PR → Vercel preview → test trên trình duyệt → merge → Vercel tự deploy production → test lại trên production.
- Tiêu chí hoàn thành vòng lặp: 2 lô liên tiếp PASS ngay lần test đầu, không còn P0/P1, đồng bộ Gmail không lỗi, 3 nút Hộp Chờ đã kiểm chứng. Vòng lặp đã đóng ở lô 9 và 10 (với các mục chưa kiểm chứng ở §8.11).
- Preview/local hoàn toàn độc lập với production (dữ liệu riêng; Gmail/Push/cron thật tắt trong sandbox). **Preview không kiểm được hành vi Gmail.**
- Vercel build có thể cũ: chờ 2–3 phút sau push/merge rồi mới test (preview ~9 phút, production ~1 giờ trong các lần quan sát trước). Trình duyệt test cloud không chuyển tiếp phím tắt hard reload — dùng tham số phá cache `?v=...` trong URL.

---

## 10. Ghi chú cho người audit (Antigravity)

Báo cáo này được viết để đưa cho Antigravity audit toàn diện ứng dụng. Những điểm dưới đây là hướng dẫn trực tiếp cho người audit.

### 10.1. Cần kiểm chứng

1. **Bốn công thức tiền (§3)** đối chiếu với dữ liệu thật trên production: Tiền đang có 92.385.709đ, Tài sản ròng 33.777.996đ, Tiền được phép tiêu 28.777.996đ, Tổng dư nợ thẻ 58.607.713đ. Kiểm tra cả trường hợp biên: quỹ > tài sản ròng (tiền được phép tiêu âm), ví rỗng, nợ thẻ bằng 0.
2. **Luồng Quỹ tiết kiệm chung (§4):** nạp/rút quỹ bằng giao dịch (không sửa tay); số quỹ = tổng nạp − tổng rút; tick "Cho vào Quỹ" (thu nhập) và "Rút từ Quỹ" (chi tiêu) cập nhật quỹ đúng; **không còn ví "Quỹ Tiết Kiệm Chung"** ở bất kỳ đâu (danh sách ví, dropdown nguồn tiền, bộ lọc, Smart Paste, Sổ máy, Hộp Chờ, đối soát); không có chỗ nào tính trùng quỹ vào tổng tài sản.
3. **Parser thư tạo mã rút tiền ATM (§5.4, §6.5):** chỉ kiểm chứng được trên production khi có thư tạo mã mới (Gmail tắt ở preview). Kiểm tra: thư tạo mã → 1 giao dịch rút tiền MB → Ví Tiền Mặt; thư tạo mã 2 lần → 2 giao dịch (case biên, sửa tay).
4. **Parser thư thẻ MB (§6.4):** thư chi tiêu tự ghi đúng thẻ; thư trả sao kê vào "Cần đối chiếu" (không tự ghi); thư trước 2026-12-10 bị bỏ qua với nhãn "Bỏ qua thư cũ đã tính vào số dư".
5. **Quy tắc quét Gmail và phân loại (§6):** chống trùng (processedMessageIds), liên kết khớp tay, 3 quy tắc chuyển khoản của Nam, quy tắc PR #22 (<2tr → "Chi tiêu khác"), xử lý lại mục PENDING cũ.
6. **Bẫy "Xóa sạch về 0đ" (§2.10, §8.8):** xác nhận wipe không reset trạng thái Gmail và cảnh báo trong app (nếu có) có đủ rõ không.
7. **Layout mobile 390×844** (iPhone): popup ví/thẻ, popup chi tiết giao dịch, Dashboard, form giao dịch.
8. **Các mục chưa kiểm chứng ở §8.11** — kiểm tra được mục nào thì kiểm tra, mục nào cần dữ liệu thật/máy thật thì ghi rõ.

### 10.2. KHÔNG được làm

- **Không wipe, không load dữ liệu mẫu, không khôi phục dữ liệu production.** Production là dữ liệu thật dùng hàng ngày.
- **Không thêm giao dịch test, ví test, danh mục test vào production.**
- **Không bấm Bỏ qua / Khớp / Tạo** trên Hộp Chờ đối chiếu khi chưa có phê duyệt rõ ràng của Nam.
- **PIN bị gỡ là cố ý** (xem §1) — không báo là lỗi, không yêu cầu thêm lại.
- Không thêm tài khoản/thẻ của Hà, không thêm quỹ đen vào app khi chưa có yêu cầu của Nam.
- Không merge PR #19 (F2) khi chưa có lệnh của Nam.

### 10.3. Thông tin tham chiếu

- Production: https://supernabo.vercel.app/
- GitHub: https://github.com/AnthonyNguyen93/SuperNabo.git
- Báo cáo QA trước: `docs/` trong repo (báo cáo QA hoàn thiện 06/12/2026) và `workspace/goals/test-supernabo-preview-theo-k-ch-b-n/files/SuperNaBo-Bao-cao-QA-hoan-thien-2026-12-06.md` (bản lưu trong workspace).
- Code liên quan chính: `src/components/dashboard/SummaryCards.tsx` (Dashboard, dấu ⓘ), `src/lib/utils/financeFlows.ts` (`householdMoney`, công thức tiền, quỹ), `src/components/wallets/CommonSavingsFundCard.tsx` (thẻ quỹ Nạp/Rút), `src/lib/email-parsers/index.ts` (`parseMbCardMail`, `parseMbAtmCodeMail`), `src/lib/server/bankIngest.ts` (ingest, `GMAIL_PARSER_VERSION` = 5), `src/lib/sync/merger.ts` (migration xóa ví quỹ cũ `w-saving`).

---

*Hết báo cáo. Tài liệu được viết ngày 10/12/2026 theo yêu cầu của Nam, dựa trên toàn bộ trao đổi và kiểm chứng thực tế từ 01/12 đến 10/12/2026. Số liệu production trong báo cáo là số liệu kiểm chứng ngày 09/12/2026; số dư và nợ thẻ sẽ thay đổi theo thời gian — khi audit, hãy đối chiếu lại với app ngân hàng và production hiện tại.*
