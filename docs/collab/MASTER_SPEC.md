# SuperNaBo — Comprehensive Audit Fix & Upgrade Prompt for Codex

> **Mục tiêu:** Nâng cấp repository `AnthonyNguyen93/SuperNabo` (Next.js PWA quản lý tài chính cá nhân & gia đình) từ bản hiện tại (`NaBo Final v1.3.0`) lên **`SuperNaBo v2.0`**: sửa triệt để toàn bộ lỗi logic, lỗi biểu đồ, lỗi phân loại tự động và lỗi UI/Mobile đã phát hiện qua 2 vòng audit trực tiếp trên bản production, đồng thời chuẩn hóa nghiệp vụ cho mô hình **quản lý tài chính 2 vợ chồng + xoay vòng thẻ tín dụng mua/bán điện thoại ăn chênh & cashback + tự động cập nhật số dư từ Gmail & Web Push**.

---

## 0. Nguyên Tắc Bắt Buộc Cho Codex Trước Khi Sửa Code

1. **Khảo sát codebase trước khi code:** Đọc toàn bộ cấu trúc `src/`, schema dữ liệu (DB / Cloud Sync / `localStorage`), các API routes hiện có, service worker / Web Push, và `scripts/` trước khi lập kế hoạch sửa.
2. **An toàn dữ liệu tuyệt đối (Zero Data Loss):**
   - Ứng dụng đang lưu dữ liệu thật của gia đình (các ví/thẻ, lịch sử giao dịch, quỹ tiết kiệm, `Hồ sơ thẻ`, `Sổ máy`).
   - Mọi thay đổi schema PHẢI có hàm **migration tự động, idempotent, tương thích ngược** với dữ liệu cũ — tuyệt đối không reset hay làm mất giao dịch/số dư hiện có.
3. **Thực hiện theo từng Phase rõ ràng**, ưu tiên sửa triệt để các bug **P0** trước rồi mới mở rộng tính năng **P1/P2**.
4. **Kiểm chứng kỹ sau khi sửa:** Chạy `npm run build`, TypeScript check (`npx tsc --noEmit`), lint, và bổ sung **unit tests** cho toàn bộ hàm tính toán cốt lõi (đếm ngược hạn trả thẻ, auto-categorize, Smart Paste parser, email parser, tính hạn mức chung thẻ tín dụng, tính số dư khả dụng thực tế, tính lãi/vốn `Sổ máy`).

---

## 1. Bối Cảnh Sử Dụng Thực Tế (Domain Context)

- **Người dùng:** Gia đình 2 vợ chồng (**Nam** & **Hà**, có thể mở rộng thành viên động) dùng app trên cả desktop và **iPhone PWA**.
- **3 dòng tiền PHẢI tách biệt tuyệt đối:**
  1. **Dòng sinh hoạt gia đình (`FAMILY`):** Thu nhập (Lương, thưởng, lãi ròng buôn máy) và Chi tiêu sinh hoạt thật (Tiền nhà, ăn uống, đi chợ, y tế, con cái...).
  2. **Dòng chuyển nội bộ & tích lũy (`INTERNAL`):** Chuyển sang `Quỹ Tiết Kiệm Chung`, `Trả nợ thẻ tín dụng`, `Rút tiền mặt ATM`. **Tuyệt đối không bao giờ được tính vào `Tổng Chi Tiêu` hay làm méo biểu đồ báo cáo.**
  3. **Dòng vốn xoay vòng săn điện thoại (`RESALE` / `Sổ máy`):** Hàng tháng quẹt thẻ tín dụng (`MB JCB Platinum`, `MB Priority Visa Signature`, `VPBank S Rewards Mastercard`...) mua điện thoại trên Shopee / TikTok Shop rồi bán lại cho thợ ăn chênh lệch giá + cashback thẻ.
     - Quẹt thẻ mua máy **PHẢI cộng vào dư nợ thẻ thật & trừ hạn mức khả dụng (kể cả hạn mức chung giữa nhiều thẻ MB)** và **cộng vào tiến độ doanh số kỳ sao kê / trần cashback**.
     - Nhưng **KHÔNG ĐƯỢC tính vào `Chi tiêu sinh hoạt gia đình`**.
     - Khi bán máy xong: tiền thợ chuyển về cộng vào TK ngân hàng tương ứng; phần **Lãi ròng thực nhận** (`Giá bán - Giá mua - Chi phí + Cashback tiền mặt thực nhận`) có thể chốt 1 chạm vào thu nhập gia đình. **Shopee Xu PHẢI tách riêng**, không cộng vào tiền mặt trả nợ thẻ.

---

## 2. Phase 1 — Rebrand `NaBo Final` → `SuperNaBo` & Bảo Mật (P0)

### 2.1. Rebrand toàn bộ thương hiệu sang `SuperNaBo`
- Đổi toàn bộ hiển thị `NaBo Final` / `Nabo Final` thành **`SuperNaBo`**:
  - `<title>` trong layout/metadata (VD: `SuperNaBo - Tài Chính Gia Đình & Tối Ưu Thẻ`).
  - Header brand text & subtitle.
  - `public/manifest.json`: `name`, `short_name` (`SuperNaBo`), `description`.
  - `<meta name="apple-mobile-web-app-title" content="SuperNaBo">`.
  - Footer version string trong `Cài đặt` (`SuperNaBo v2.0`).
- **Fix lỗi trùng thẻ `<link>` trong `<head>`:** Bản hiện tại đang render lặp 2 lần 4 thẻ icon (`/apple-touch-icon.png`, `/favicon.png`, `/icon-192.png`, `/icon-512.png`). Loại bỏ thẻ trùng.

### 2.2. Khóa truy cập & loại bỏ lỗ hổng lộ mã gia đình
- **Hiện trạng nguy hiểm trên bản live:**
  - Ai có URL cũng truy cập thẳng vào toàn bộ số dư, giao dịch, nợ thẻ của gia đình và có thể bấm **`Xóa sạch về 0đ`** mà không cần đăng nhập hay PIN.
  - Mã đồng bộ `FAMILY-FIN-8888` đang bị lộ công khai trong thuộc tính `title` của nút `Đồng bộ` trên DOM.
- **Yêu cầu khắc phục:**
  1. Xóa ngay mã đồng bộ khỏi mọi `title` / DOM text công khai; chuyển sang quản lý trong `Cài đặt` (dạng ẩn `••••••` có nút hiện/copy).
  2. Thêm **màn hình khóa mã PIN (4–6 số) / Passcode** (bật qua biến môi trường `APP_PASSCODE_HASH` hoặc thiết lập lần đầu trong DB):
     - Xác thực qua API server và lưu phiên bằng cookie `HttpOnly; SameSite=Lax; Secure` (giữ đăng nhập 30 ngày trên iPhone PWA để không gây phiền khi ghi chi tiêu hàng ngày).
     - Bảo vệ toàn bộ API đọc/ghi dữ liệu và API ingest bằng xác thực server-side (không chỉ ẩn bằng UI client).
  3. Bảo vệ các hành động nguy hiểm (`Xóa sạch về 0đ`, `Nạp dữ liệu mẫu`, `Nhập file JSON ghi đè`): bắt buộc nhập lại mã PIN hoặc gõ từ khóa xác nhận + tự động tạo 1 **Điểm Khôi Phục (Snapshot)** ngay trước khi thực thi.

---

## 3. Phase 2 — Sửa Toàn Bộ Bug Nghiêm Trọng Đã Xác Minh Trên Bản Live (P0)

### 3.1. Sửa triệt để Auto-Categorization & Smart Paste ⚡
- **Lỗi đã xác minh trên bản live:**
  1. Trong `Smart Paste ⚡`, **100% dòng chi tiêu** (`đổ xăng 70k`, `mua thuốc 120k`, `tiền điện 850k`, `mua áo 100k`, `Gửi xe 5k`, `Xem phim 120k`, `Học phí 1tr`) đều rơi về danh mục đầu tiên **`cat-food` (`Ăn uống & Cà phê`)**, và **100% dòng thu nhập** (`thưởng 2/9 700k MB`) đều rơi về **`cat-sal-hus` (`Lương Chồng`)**. Đây là nguyên nhân giao dịch `Gửi xe 5.000đ` bị gắn nhãn `Auto` vào `Ăn uống & Cà phê`.
  2. Trong modal `+ Thêm Giao Dịch Mới`, gõ từ khóa vào `Ghi chú chi tiết` không tự gợi ý/chọn danh mục.
  3. **Lỗi nhận diện sai ví trong Smart Paste:** Bất kỳ dòng nào chứa chữ `"tiền"` (như `Tiền điện 500k`, `tiền mạng 250k`, `tiền nhà 9tr`) đều bị khớp nhầm sang **`Ví Tiền Mặt` (`w-cash`)**!
  4. **Lỗi mặc định người thực hiện:** Mọi dòng Smart Paste đều mặc định `Cả nhà (Chung)` kể cả khi đã nhận diện đúng tài khoản cá nhân (`Tài khoản MB` của Nam).
  5. **Thiếu chọn ngày** trong Smart Paste.
  6. Trong `Cài đặt → Quản Lý Danh Mục`, 14 danh mục mặc định render tĩnh, không xem/sửa được danh sách từ khóa auto-categorize.
- **Yêu cầu sửa:**
  1. Chuẩn hóa hàm chuẩn hóa tiếng Việt bỏ dấu (`normalizeVi`: lowercase + NFD strip diacritics + `đ -> d`) và match theo **word boundary / cụm từ có trọng số** (ưu tiên cụm từ dài trước, VD: `"gửi xe"` / `"gui xe"` → `Di chuyển & Xăng xe`; `"tiền điện"` / `"tiền mạng"` → `Hóa đơn & Điện nước`; `"tiền nhà"` → `Nhà ở & Tiền thuê`; `"thuốc"` / `"long châu"` → `Y tế & Sức khỏe`; `"thưởng"` → `Thưởng & Làm thêm`).
  2. Sửa matcher ví trong Smart Paste: chỉ match `Ví Tiền Mặt` khi có cụm **`"tiền mặt"` / `"tien mat"` / `"tm"` / `"cash"`**, tuyệt đối KHÔNG match theo từ đơn `"tiền"`. Loại `Quỹ Tiết Kiệm Chung` khỏi danh sách ví chi tiêu mặc định của Smart Paste (trừ khi dòng đó là lệnh chuyển tiết kiệm).
  3. Tự động suy ra `Người thực hiện` từ chủ sở hữu của ví đã chọn (vẫn cho phép đổi tay).
  4. Bổ sung trường chọn **Ngày giao dịch** (mặc định hôm nay, hỗ trợ parse ngày trong chuỗi như `08/10` nếu có).
  5. Trong modal `+ Thêm Giao Dịch Mới`: khi người dùng gõ `Ghi chú` mà chưa bấm chọn tay danh mục, tự động chọn danh mục khớp từ khóa và hiển thị badge nhỏ `Auto` (dừng auto ghi đè ngay khi người dùng tự chọn danh mục khác).
  6. Cho phép **xem, thêm, xóa từ khóa** ngay trên cả các danh mục mặc định trong `Cài đặt → Quản Lý Danh Mục`, và thêm danh mục mặc định **`Nhà ở & Tiền thuê`** (`tiền nhà`, `thuê nhà`, `phí dịch vụ`, `chung cư`).

### 3.2. Sửa Modal `+ Thêm Giao Dịch Mới`, `Chuyển / Trả` & `Rút Tiền Mặt ATM`
- **Lỗi đã xác minh trên bản live:**
  1. Khi mở `+`, `Chuyển Tiền`, hoặc `Trả nợ thẻ`, ngăn kéo **`Máy tính` tự động mở sẵn**, che khuất nửa dưới form (ô chọn `Từ Ví` / `Sang Ví`, ghi chú, ngày, nút `Ghi Nhận Giao Dịch`), hơi đè lên ô `0 VNĐ`, và hiển thị 2 nút `"Thu gọn"` cùng lúc.
  2. Ở tab `Chi tiêu` và `Thu nhập`:
     - Chọn `Giao dịch thường` → **ẩn hoàn toàn ô chọn Ví/TK nguồn**.
     - Chọn `Giao dịch qua thẻ` → **ẩn hoàn toàn ô `Người thực hiện`**, lại liệt kê cả `Ví Tiền Mặt` và `Quỹ Tiết Kiệm Chung` vào danh sách "thẻ".
  3. Ở tab `Chuyển / Trả`:
     - Không có `Người thực hiện`.
     - Ô `Từ Ví` cho phép chọn cả **Thẻ Tín Dụng** làm nguồn chuyển tiền; và cả 2 ô `Từ Ví` / `Sang Ví` không loại trừ nhau (cho phép tự chuyển sang chính nó).
  4. Ở modal `Rút Tiền Mặt ATM`: thiếu trường **`Ngày giao dịch`**.
- **Yêu cầu sửa:**
  1. Mặc định **thu gọn** bàn phím `Máy tính` khi mở modal (chỉ bung ra khi bấm vào icon máy tính hoặc nút mở rộng), và khi mở thì đẩy layout gọn gàng (không chồng đè ô số tiền, chỉ giữ 1 nút đóng duy nhất).
  2. Bỏ tách đôi gây rối `Giao dịch thường` vs `Giao dịch qua thẻ` → luôn hiển thị đồng thời **2 trường rõ ràng**:
     - **`Nguồn tiền (Ví / TK / Thẻ)`** (nhóm rõ: `Tài khoản & Tiền mặt` và `Thẻ tín dụng`, có gợi ý thẻ tối ưu số ngày miễn lãi; không hiện `Quỹ Tiết Kiệm Chung` ở tab `Chi tiêu`).
     - **`Người thực hiện`** (tự chọn theo chủ ví đã chọn, nhưng luôn cho phép đổi sang `Cả nhà (Chung)` hoặc thành viên khác).
  3. Ở tab `Chuyển / Trả`:
     - Luôn hiển thị ngay `Từ Ví (Nguồn chuyển)` và `Sang Ví (Đích / Trả thẻ)` khi bấm từ nút `+` cũng như từ `Ví & Thẻ`.
     - Lọc bỏ `Thẻ Tín Dụng` khỏi `Từ Ví` (mặc định chỉ cho chuyển từ TK Ngân hàng / Tiền mặt / Tiết kiệm); tự động loại ví đang chọn ở `Từ Ví` khỏi danh sách `Sang Ví`; validate `fromWalletId !== toWalletId`.
     - Thêm chip chọn nhanh mục đích: `💰 Gửi tiết kiệm`, `💳 Trả nợ thẻ`, `🔄 Chuyển nội bộ` để pre-select đúng cặp ví trong 1 chạm.
     - Thêm `Người thực hiện`.
  4. Thêm trường **`Ngày giao dịch`** cho modal `Rút Tiền Mặt ATM`.
  5. **Phát hiện & cảnh báo ghi nhầm giao dịch nội bộ thành Chi tiêu:** Nếu người dùng ở tab `Chi tiêu` gõ ghi chú chứa `tiết kiệm`, `trả thẻ`, `tín dụng`, `rút tiền mặt` → hiển thị gợi ý 1 chạm: *"Khoản này giống giao dịch Chuyển / Trả nội bộ. Chuyển sang tab `Chuyển / Trả` để không làm sai báo cáo chi tiêu?"*.

### 3.3. Sửa Lỗi Đếm Ngược Hạn Trả Thẻ Tín Dụng (Off-by-One)
- **Lỗi đã xác minh:** Ngày `04/12/2026`, thẻ đến hạn `05/12/2026` hiển thị **`(còn 0 ngày)`** thay vì **`còn 1 ngày`** (`23/12` hiện `18 ngày` thay vì `19`; `25/12` hiện `20 ngày` thay vì `21`). Nguyên nhân do trừ `dueDateMidnight - Date.now()` rồi `Math.floor`.
- **Yêu cầu sửa:** Chuẩn hóa cả ngày hiện tại và ngày đến hạn về `00:00:00` theo múi giờ **`Asia/Ho_Chi_Minh`** (hoặc dùng lịch ngày nguyên `UTC(y, m, d)`), tính `diffDays = Math.round((dueDayStart - todayStart) / 86_400_000)`. Xử lý đúng tháng có 28/29/30/31 ngày (clamp `dueDay` về ngày cuối tháng nếu `dueDay > daysInMonth`), và hiển thị `Hôm nay đến hạn!` khi `diffDays === 0`, `Quá hạn X ngày` khi `< 0`.

### 3.4. Sửa Lỗi Biểu Đồ `Xu Hướng Dòng Tiền Tích Lũy` (`Tổng quan` & `Báo cáo`)
- **Lỗi đã xác minh:**
  1. Badge phần trăm hiển thị vô nghĩa **`-0% (Đi xuống)`** khi tháng trước là `0 ₫` và tháng này `-37.511.000 ₫`; hiển thị **`+0% (Đi lên)`** khi cả hai tháng đều `0 ₫` (`+0 ₫`).
  2. Khi đổi tháng (`T12 → T10 → T12`), animation clip-path mặc định của Recharts làm đường cong bị **lệch sang sai nhãn trục X** (cú giảm của `T10` bị vẽ ở cột `T8` / `T9` / `T12`), còn trên tab `Báo cáo` đường bị cắt nửa chừng khi mới mount và thiếu chấm điểm dữ liệu (`dot`).
- **Yêu cầu sửa:**
  1. Tách riêng logic badge xu hướng thành 1 helper chuẩn (có unit test):
     - `diff === 0`: **`0% (Đi ngang)`** (màu trung tính, không hiện `+0% Đi lên`).
     - `prev === 0 && diff !== 0`: **`Mới phát sinh`** + hướng mũi tên tăng/giảm (không chia cho 0 để ra `-0%`).
     - `prev !== 0`: tính `((curr - prev) / Math.abs(prev)) * 100` làm tròn 1 chữ số thập phân (chống `-0%` bằng `Math.abs(pct) < 0.05 ? 0 : pct`).
  2. Trên cả `Tổng quan` và `Báo cáo`, tắt animation morph gây lệch trục (`isAnimationActive={false}`) hoặc gắn `key` theo `selectedMonth` + `chartDataHash`, và thống nhất hiển thị `dot` + `activeDot` + tooltip đầy đủ trên cả 2 màn hình.

### 3.5. Sửa Lỗi `Hạn Mức Ngân Sách` Bị Cắt Mất Danh Mục Thứ 9
- **Lỗi đã xác minh:** `Hạn Mức Ngân Sách` trên `Báo cáo` đang giới hạn cứng **8 mục** (slice 8 sau khi sort theo số tiền chi), khiến danh mục thứ 9 bị biến mất (`Giải trí & Du lịch` biến mất ở T10; `Chi tiêu khác` biến mất ở T12).
- **Yêu cầu sửa:** Bỏ giới hạn `.slice(0, 8)`, render **toàn bộ** danh mục chi tiêu (bao gồm cả các danh mục mới người dùng tự tạo).

---

## 4. Phase 3 — Chuẩn Hóa Nghiệp Vụ Tài Chính Gia Đình + Thẻ Tín Dụng + `Sổ máy` (P1)

### 4.1. Hợp Nhất `Thẻ Tín Dụng` & `Hồ sơ thẻ` + Hạn Mức Chung & Tiến Độ Cashback
- **Vấn đề hiện tại:** Có 2 danh sách thẻ rời rạc (`3 Thẻ Tín Dụng` hoạt động + `3 Hồ sơ thẻ` tĩnh không tính nợ, không nhắc hạn, không theo dõi cashback).
- **Thiết kế mới:**
  1. Nâng cấp model `CreditCard` (Wallet loại `CREDIT`) để chứa đầy đủ metadata của `Hồ sơ thẻ` (có nút **"Chuyển thành thẻ đang dùng"** cho 3 hồ sơ thẻ cũ để migrate không mất dữ liệu):
     - `sharedLimitGroupId?: string` & `sharedLimitAmount?: number`: hỗ trợ **hạn mức dùng chung** (VD: `MB JCB Platinum 9009` + `MB Priority Visa Signature 1374` dùng chung 1 hạn mức `100.000.000 ₫` → **KHÔNG cộng thành 200 triệu**; hạn mức khả dụng của nhóm = `sharedLimitAmount - sum(debt of cards in group)`).
     - `statementDay` (ngày chốt sao kê), `dueDay` (ngày đến hạn trả), `autoDebitMode`: `'NONE' | 'MINIMUM' | 'FULL'` (hiển thị badge cảnh báo màu cam/đỏ nếu đang là `MINIMUM` để nhắc thanh toán đủ 100% dư nợ sao kê trước hạn).
     - `annualFeeWaiverTarget?: number` + `annualFeeMilestoneDate?: string` (theo dõi tiến độ miễn phí thường niên).
     - `cashbackRules`: mảng rule có cấu trúc (hỗ trợ cả `rewardUnit: 'VND' | 'SHOPEE_XU'`):
       - `minCycleSpend`: ngưỡng chi tiêu tối thiểu kỳ sao kê (VD: `2.000.000đ/sàn` với MB JCB, `10.000.000đ` với MB Visa, `5.000.000đ` với VPBank S Rewards).
       - `ratePercent`, `capAmount`, `capPeriod`: `'STATEMENT_CYCLE' | 'CALENDAR_MONTH'`, `applicableTags` (`shopee`, `tiktok`, `dining`, `supermarket`, `online`, `all`).
     - `statementBalance?: number` (dư nợ đã chốt kỳ này cần trả) tách bạch với `unbilledBalance` (chi tiêu sau ngày chốt, trả kỳ sau).
  2. Trên mỗi thẻ tín dụng, hiển thị **thanh tiến độ trực quan cho kỳ sao kê hiện tại**:
     - Doanh số kỳ sao kê hiện tại / Ngưỡng tối thiểu (VD: `8,5tr / 10tr — Còn thiếu 1,5tr để mở khóa cashback`).
     - Cashback dự kiến kỳ này / Trần hoàn (tách rõ **`VND`** vs **`Shopee Xu`**).
     - Gợi ý thẻ tối ưu nhất để quẹt hôm nay (tính theo: số ngày miễn lãi dài nhất + chưa chạm trần cashback + còn hạn mức chung).

### 4.2. Chỉ Số Sống Còn Trên Hero Card (`Tổng quan`): `Tiền Rảnh Thực Tế`
- Ngoài `Số Tiền Khả Dụng` (`Tổng TK ngân hàng + Tiền mặt`) và `Nợ thẻ tín dụng`, hiển thị nổi bật chỉ số:
  - **`Tiền Rảnh Thực Tế (Được phép tiêu)`** = `Số Tiền Khả Dụng - Tổng Dư Nợ Thẻ Tín Dụng - Tiền Cầm Hộ Trả Thẻ (nếu tách)`.
  - Kèm chú thích 1 dòng dễ hiểu (có tooltip giải thích công thức) để 2 vợ chồng không bao giờ tiêu lẹm vào tiền bán máy chờ trả sao kê thẻ.

### 4.3. Nâng Cấp & Đưa `Sổ máy` (Buôn Điện Thoại) Lên Vị Trí Thuận Tiện + Cầu Nối Dòng Tiền An Toàn
- **Vấn đề hiện tại:** `Sổ máy` bị giấu sâu trong `Cài đặt` và tách hoàn toàn khỏi ví/thẻ, gây khó khăn khi đồng bộ giao dịch quẹt thẻ từ ngân hàng.
- **Yêu cầu thiết kế:**
  1. Đưa `Sổ máy` lên vị trí dễ truy cập (VD: tab con/shortcut nổi bật trên Header hoặc Bottom Nav / nhóm cùng `Ví & Thẻ` để 1 chạm mở ngay; vẫn giữ shortcut trong `Cài đặt` nếu cần).
  2. Thêm trường **`flowType: 'FAMILY' | 'RESALE' | 'INTERNAL'`** cho mỗi `Transaction`:
     - `FAMILY` (mặc định cho chi tiêu/thu nhập sinh hoạt): tính vào mọi báo cáo chi tiêu & tỷ lệ tiết kiệm gia đình.
     - `INTERNAL` (chuyển ví, gửi tiết kiệm, trả nợ thẻ, rút ATM): **không** tính vào `Tổng Thu / Tổng Chi` sinh hoạt; riêng chuyển sang `Quỹ Tiết Kiệm` tính vào cột **`Tiết Kiệm`** trong biểu đồ `Xu Hướng Tài Chính Các Tháng Gần Đây`.
     - `RESALE` (mua máy / bán máy / hoàn tiền buôn máy):
       - **Có** cập nhật số dư TK ngân hàng / dư nợ thẻ tín dụng thật (để số dư luôn khớp 100% ngân hàng & cập nhật tiến độ thẻ).
       - **KHÔNG** tính vào `Tổng Chi Tiêu sinh hoạt gia đình` trên `Tổng quan` / `Báo cáo` (có nút toggle `Chỉ Gia Đình | Kèm Sổ Máy` nếu muốn xem tổng dòng tiền gộp).
  3. Liên kết 2 chiều (tùy chọn bật/tắt per-device) giữa `Sổ máy` và `Ví & Thẻ`:
     - Khi thêm máy ở `Sổ máy` (chọn nguồn mua là 1 thẻ tín dụng hoặc TK ngân hàng): tùy chọn **"Tự động ghi nhận vào dư nợ thẻ / ví nguồn (loại `RESALE`)"** (hoặc gắn kết với 1 giao dịch đã tự động kéo về từ Gmail để tránh ghi trùng!).
     - Khi đổi trạng thái máy sang `Đã bán / đã thu tiền`: chọn TK nhận tiền (VD: `Tài khoản MB`) → tự cộng tiền bán về TK đó (`RESALE`), tự tính **Lãi ròng** = `Giá bán - Giá mua - Chi phí thêm + Cashback tiền mặt thực nhận` (tách riêng ô ghi nhận **`Shopee Xu nhận được`** — cộng vào 1 bộ đếm tổng `Kho Shopee Xu` riêng chứ không cộng vào lãi tiền mặt), và có nút 1 chạm **"Chốt lãi vào Thu nhập gia đình"** (ghi đúng phần lãi ròng vào danh mục `Thưởng & Làm thêm` / `Lãi Sổ máy`).

---

## 5. Phase 4 — Tự Động Cập Nhật Từ Email Ngân Hàng + Thông Báo 1 Chạm + Dòng Tiền Vào (P1)

> **Bài toán thực tế:** Hầu hết dòng tiền ra (chuyển khoản đi, quẹt thẻ tín dụng) đều có email ngân hàng gửi về Gmail (`MB`, `BIDV`, `VPBank`, `HSBC`), còn dòng tiền vào (lương, tiền thợ chuyển mua máy) nhiều ngân hàng không gửi email. Cần tự động hóa tối đa mà **không bao giờ làm bẩn báo cáo gia đình**.

### 5.1. Đọc Gmail Trực Tiếp Trong App Qua IMAP + App Password (`POST /api/sync/gmail`) — KHÔNG DÙNG Google Apps Script
- **Yêu cầu kiến trúc (Bỏ hoàn toàn GAS):**
  - Không dùng Google Apps Script hay dịch vụ forward email bên thứ 3. Nếu repo còn script GAS cũ không dùng nữa, dọn gọn hoặc đánh dấu deprecated rõ ràng.
  - Cài đặt trực tiếp trong Next.js API Route (`export const runtime = 'nodejs'`, đặt `maxDuration` phù hợp) sử dụng **`imapflow` + `mailparser`** kết nối TLS tới `imap.gmail.com:993` bằng biến môi trường Vercel **`GMAIL_USER`** và **`GMAIL_APP_PASSWORD`** (tuyệt đối không lộ xuống client).
  - **Không làm ảnh hưởng trạng thái hộp thư Gmail:** Đọc email ở chế độ `PEEK` (không tự đánh dấu đã đọc hay xóa mail của người dùng); theo dõi mail đã xử lý bằng bảng/danh sách `processedMessageIds` (`Message-ID` + `uidValidity:uid`) trong DB của SuperNaBo.
  - **Lọc nhẹ & nhanh:** Chỉ tìm email trong khoảng vài ngày gần nhất (VD: từ `lastSyncedAt - 1 ngày` để không bỏ sót) từ danh sách sender ngân hàng (`MB`, `BIDV`, `VPBank`, `HSBC`, cấu hình được qua biến môi trường `GMAIL_BANK_SENDERS`).
- **Bảo mật, chống trùng & chống race condition:**
  - Endpoint `POST /api/sync/gmail` (hỗ trợ thêm `GET` nếu cần cho cron ngoài) cho phép gọi bằng **1 trong 2 cách**: (a) header `Authorization: Bearer <CRON_SECRET>` từ cron ngoài (**cron-job.org** chạy mỗi 2–5 phút miễn phí), hoặc (b) phiên đăng nhập hợp lệ (PIN session cookie) khi người dùng bấm nút **`Đồng bộ`** trong app.
  - Có khóa chống chạy đè (sync lock / cooldown ~15–30s) để 2 lần gọi gần nhau không xử lý trùng 1 email.
  - Idempotency tuyệt đối theo `externalId` (`Message-ID` chuẩn hóa): gặp lại email đã xử lý sẽ bỏ qua an toàn, không bao giờ trừ tiền 2 lần.
- **Parser chuẩn hóa phía server (`src/lib/email-parsers/`):**
  - Hỗ trợ parse subject + plainText/HTML từ các ngân hàng Việt Nam phổ biến: **MB Bank**, **BIDV**, **VPBank**, **HSBC** (dễ mở rộng theo plugin từng ngân hàng, kèm bộ unit test fixture mẫu cho từng bank).
  - Trích xuất: `bankCode`, `last4` (4 số cuối thẻ/STK), `direction` (`DEBIT` / `CREDIT`), `amount`, `currency`, `merchantOrNote`, `occurredAt`, `reportedBalance` (nếu email có kèm số dư sau GD → đối chiếu luôn!).
  - Map chính xác `bankCode + last4` → đúng `Wallet / CreditCard` trong DB.
- **Quy trình xử lý 2 tầng (Tự động số dư + Hộp chờ 1 chạm):**
  1. **Tầng 1 (Tự động ngay lập tức):** Cập nhật ngay số dư `TK Ngân hàng` hoặc `Dư nợ Thẻ tín dụng` tương ứng trong DB (kèm log `ingestEvent` để đối soát / hoàn tác nếu cần).
  2. **Tầng 2 (Phân loại thông minh & Thông báo):**
     - Nếu giao dịch rõ ràng thuộc chi tiêu sinh hoạt nhỏ quen thuộc (khớp keyword mạnh & dưới ngưỡng, VD `< 2.000.000đ` và không phải sàn TMĐT lớn): tự gắn `flowType = 'FAMILY'`, tự phân loại danh mục, đánh dấu `status = 'CONFIRMED'`.
     - Nếu là giao dịch **mua hàng sàn TMĐT lớn** (Shopee / TikTok Shop / Lazada / Tiki ≥ ngưỡng cấu hình, VD `3.000.000đ`), hoặc chuyển khoản lớn không rõ nội dung, hoặc nghi ngờ trả thẻ/chuyển nội bộ: tạo giao dịch ở trạng thái **`PENDING_TRIAGE`** (số dư ví/thẻ đã cập nhật ngay, nhưng chưa chốt vào chi tiêu gia đình) và hiển thị nổi bật trên **`📥 Hộp Chờ Xác Nhận (N)`** ngay đầu trang `Tổng quan`.
     - Trên mỗi thẻ trong `Hộp Chờ Xác Nhận`, cung cấp **3 nút 1 chạm**:
       - **`🏠 Chi gia đình`** (chọn nhanh danh mục → `FAMILY`).
       - **`📱 Vốn Sổ máy`** (chuyển thành `RESALE` & mở nhanh form gắn/tạo máy trong `Sổ máy` với sẵn giá mua, ngày mua, thẻ mua!).
       - **`🔄 Nội bộ / Trả thẻ`** (chuyển sang `INTERNAL` & chọn ví đối ứng).
  3. **Bắn Web Push Notification tức thì về iPhone:**
     - Ngay khi `POST /api/sync/gmail` phát hiện và lưu giao dịch mới, gọi hệ thống Web Push hiện có để đẩy thông báo về iPhone của chủ thẻ/tài khoản (và tùy chọn cả vợ/chồng theo cài đặt từng người):
       - VD: `💳 MB JCB (••••9009) -27.990.000đ tại SHOPEE` — Body: `Đã cập nhật dư nợ thẻ. Chạm để phân loại: Chi gia đình hay Sổ máy.` (bấm vào notification mở thẳng `/` với Hộp Chờ Xác Nhận).

### 5.2. Giao Diện Quản Lý Đồng Bộ Gmail IMAP Trong `Cài đặt` & Tài Liệu Hướng Dẫn
- **Tích hợp nút `Đồng bộ` trên Header (Desktop + Mobile):** Khi bấm `Đồng bộ`, vừa refresh dữ liệu cloud vừa gọi `/api/sync/gmail` (nếu đã cấu hình IMAP) và hiện toast phản hồi rõ (VD: `"Đã đồng bộ • +2 giao dịch mới từ Gmail"` hoặc `"Đã đồng bộ mới nhất"`).
- **Mục `Tự Động Từ Gmail (IMAP) & Thông Báo` trong tab `Cài đặt`:**
  - Hiển thị trạng thái cấu hình (`Đã kết nối IMAP` / `Chưa cấu hình biến môi trường`), thời điểm quét gần nhất, nút **`Quét Gmail ngay`** và nút **`Kiểm tra kết nối IMAP`**.
  - Cấu hình ngưỡng số tiền tự động đưa vào `Hộp Chờ Xác Nhận` (VD: `3.000.000 ₫`) và hiển thị **10 log đồng bộ gần nhất** (thành công / bỏ qua do trùng / chờ xác nhận / lỗi parse).
- **Tài liệu `docs/GMAIL_IMAP_SETUP.md`:** Hướng dẫn ngắn gọn từng bước bằng tiếng Việt:
  1. Bật 2FA trên Gmail & tạo **App Password (16 ký tự)**.
  2. Thêm 3 biến môi trường lên Vercel (`GMAIL_USER`, `GMAIL_APP_PASSWORD`, `CRON_SECRET`).
  3. Cài **cron-job.org (miễn phí)** gọi `https://supernabo.vercel.app/api/sync/gmail` mỗi 2–5 phút kèm header `Authorization: Bearer <CRON_SECRET>` để nhận thông báo tự động về iPhone mà không cần Google Apps Script.

### 5.3. Giải Quyết Bài Toán "Dòng Tiền VÀO Không Có Email"
1. **Nút `⚡ Khớp số dư` ngay trên từng thẻ TK Ngân hàng / Ví Tiền Mặt (trong `Ví & Thẻ`):**
   - Nhập số dư thực tế đang thấy trên app ngân hàng → hệ thống tự tính chênh lệch `delta = actualBalance - currentAppBalance`:
     - Nếu `delta > 0`: gợi ý tạo nhanh 1 chạm giao dịch tiền vào (`💼 Lương`, `📱 Tiền bán máy`, `🎁 Cashback/Thưởng`, `🔄 Chuyển từ ví khác`).
     - Nếu `delta < 0`: gợi ý ghi bù chi tiêu/chuyển khoản thiếu.
2. **Webhook 1 chạm cho iOS Shortcuts / Android MacroDroid (`POST /api/ingest/quick`):**
   - Nhận text thông báo biến động số dư (VD từ Back-Tap iPhone Shortcut copy notification app ngân hàng hoặc MacroDroid đọc push Android) + dùng chung parser thông minh để tự cộng tiền vào đúng tài khoản ngân hàng và bắn push xác nhận.
   - Ghi rõ hướng dẫn thiết lập **iOS Shortcut (Chạm 2 lần mặt lưng iPhone)** trong `docs/GMAIL_IMAP_SETUP.md`.

---

## 6. Phase 5 — Sửa Toàn Bộ Lỗi UI/UX, Dynamic Members & Responsive Mobile `390px` (P2)

1. **Sửa nền trong suốt modal `Ví & Thẻ`:** `Thêm Ví / Thẻ Ngân Hàng Mới` và `Chỉnh Sửa Thông Tin Ví / Thẻ` phải có nền đục hoàn toàn (`bg-white dark:bg-slate-900` + backdrop blur tối nhẹ), không để chữ/logo của card phía sau xuyên qua form.
2. **Sửa sai logo ngân hàng:** `Thẻ Tín Dụng VPBank (2450)` đang hiển thị nhầm `img alt="Logo BIDV"` → sửa logic map `bankCode` → logo chính xác và nhất quán chuẩn viết hoa/dấu tên chủ thẻ.
3. **Sửa HTML lồng `<button>` không hợp lệ:** Các thẻ ví trong `Ví & Thẻ` đang là `<button>` bọc bên trong nhiều `<button>` con (`Chỉnh sửa ví`, `Xóa ví`, `Trả nợ thẻ`) → đổi container ngoài thành `<div role="button">` hoặc tách vùng bấm rõ ràng để tránh lỗi hydration/accessibility.
4. **Hóa giải toàn bộ chỗ hardcode 2 vợ chồng:**
   - Thay copy cứng `"2 vợ chồng"`, `"vợ/chồng"`, Web Push chỉ có 2 nút `Nam/Hà`, danh mục `Lương Chồng / Lương Vợ Yêu` → đọc động từ danh sách `members` trong DB (vẫn giữ tương thích dữ liệu cũ đã lưu).
5. **Sửa giao diện Mobile (`390x844` — ưu tiên cao vì dùng chủ yếu trên iPhone PWA):**
   - **Header:** Không bọc cả thương hiệu `SuperNaBo` lẫn nút **`Đồng bộ`** trong `hidden sm:block`. Trên mobile hiển thị logo + tên gọn + nút chấm xanh **`Đồng bộ`** có phản hồi rõ (toast `"Đã đồng bộ mới nhất"` + thực sự kích hoạt refresh dữ liệu khi bấm).
   - **Hero Card (`Tổng quan`):** Thêm `whitespace-nowrap shrink-0` cho badge `3 ví khả dụng` để không bị xuống 3 dòng (`3 ví / khả / dụng`).
   - **`Ví & Thẻ`:**
     - 3 nút hành động đầu trang (`Rút Tiền Mặt`, `Chuyển Tiền`, `Thêm Thẻ / Ví`) đồng đều chiều cao, chữ 1–2 dòng gọn gàng.
     - Hàng filter (`Tất cả`, `TK Ngân Hàng`, `Thẻ Tín Dụng`, `Tiền Mặt & Tiết Kiệm`) hỗ trợ cuộn ngang mượt (`overflow-x-auto no-scrollbar` + `shrink-0`) không bị cắt ngang chữ.
     - Bỏ lặp tên thành viên 2 lần trên cùng 1 card ví.
   - **`Rút Tiền Mặt ATM`:** Bỏ cắt ngang nút `Cả nhà (Chung)` ở bước 3 (`flex-wrap` hoặc grid 3 cột đều).
   - **Không cắt chữ (`truncate` quá gắt):** Mở rộng chiều rộng/layout cho tên thành viên trong `Cài đặt → Quản Lý Thành Viên` và `<select>` trong modal `Thêm Ví / Thẻ`.
   - **KPI theo bộ lọc (`Tổng quan`):** Khi lọc lịch sử theo 1 thành viên (Nam / Hà) hoặc theo loại GD, hiển thị rõ tổng của bộ lọc đang chọn (hoặc cập nhật badge tổng lọc) để tránh nhầm lẫn.
   - **Thống nhất format tiền tệ & pattern nút đóng:** Thống nhất cách format tiền (VD: đầy đủ `100.000.000 ₫` hoặc thống nhất rút gọn kèm tooltip đầy đủ) và thống nhất nút đóng form (`Hủy`) trên cả 2 sub-tab của `Sổ máy`.

---

## 7. Checklist Nghiệm Thu Cho Codex (Bắt Buộc Hoàn Thành Trước Khi Báo Xong)

- [ ] `npm run build` và `npx tsc --noEmit` thành công, 0 lỗi TypeScript / ESLint / React hydration.
- [ ] Unit tests pass 100% cho:
  - `normalizeVi` + Auto-categorization (test đủ `Gửi xe`, `Đổ xăng`, `Tiền điện`, `Tiền nhà`, `Long Châu`, `Thưởng`, `Đi chợ`...).
  - Smart Paste parser (khẳng định `Tiền điện 500k` KHÔNG map vào `Ví Tiền Mặt`, `tiền mặt` mới map).
  - Credit card due-date countdown (test ngày `04/12` với hạn `05/12` = **`1 ngày`**, hạn `04/12` = `0 ngày`, tháng 2 năm thường/nhuận).
  - Cashflow trend badge (`0 -> 0` = `0% Đi ngang`, `0 -> -37.5tr` KHÔNG ra `-0%`).
  - Shared credit limit calculation (`MB JCB 9009` + `MB Visa 1374` chung 100tr không cộng thành 200tr).
  - Bank email parsers (`MB`, `BIDV`, `VPBank`, `HSBC`) + cơ chế đồng bộ Gmail IMAP (`Message-ID` idempotency, chế độ đọc `PEEK`, sync lock chống chạy đè).
  - `Sổ máy` net profit & `True Free Cash` calculation (không cộng `Shopee Xu` vào tiền mặt, không cộng `RESALE` / `INTERNAL` vào chi tiêu gia đình).
- [ ] Kiểm tra thủ công cả **Desktop (`1280px`)** và **Mobile (`390x844`)** trên 5 tab chính (`Tổng quan`, `Ví & Thẻ`, `+ Thêm GD`, `Báo cáo`, `Cài đặt`) + `Sổ máy` + `Smart Paste` + `Hộp Chờ Xác Nhận`: không tràn ngang, không đè chữ, không modal trong suốt.
- [ ] Dữ liệu cũ (các ví/thẻ, giao dịch T10, `Hồ sơ thẻ`) load lên nguyên vẹn không mất bất kỳ bản ghi nào.
- [ ] Không còn phụ thuộc Google Apps Script; có đầy đủ API `/api/sync/gmail` (IMAP + App Password) và hướng dẫn `docs/GMAIL_IMAP_SETUP.md` (cài App Password + Vercel Env + cron-job.org + iOS Shortcut).
