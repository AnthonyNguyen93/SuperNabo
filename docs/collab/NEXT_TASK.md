ROUND: 3
STATUS: READY_FOR_CODEX
AUDITED_ROUND: 2 (PR #8 · codex/round-1 · commit 0344de3)
SCOPE: Toàn bộ Phase 5 (Sửa lỗi UI/UX, Modal nền đục, Logo VPBank, HTML lồng button, Dynamic Members, Mobile 390x844)

## 1. Kết quả Audit Round 2 — ĐẠT (Approved)

- Đã xác minh độc lập trong VM bằng `.github/codex/verify.sh` (`npx tsc --noEmit`, `npm run build` bản thường & sandbox, toàn bộ offline tests kể cả `scripts/test-round2.cjs`, `scripts/test-round1-auth-http.cjs` kèm `DELETE /api/auth/session`, `scripts/test-notebook-api.cjs`) và kiểm tra trình duyệt Desktop (`1280x844`) & Mobile (`390x844`) với 0 lỗi console/hydration.
- Toàn bộ 5 mục polish Round 1 (in-app `<dialog>` xác nhận ghi đè, `DELETE /api/auth/session` + nút `Khóa ứng dụng` + 401 cho Notebook, parser 4 số cuối thẻ `MB JCB 9009 27tr990`, preview VND cho số nguyên, sửa `locked` ở `useNotebookCloud('profiles')`) và toàn bộ **Phase 3** (hợp nhất thẻ & kích hoạt hồ sơ thẻ, hạn mức chung MB không cộng đúp, tiến độ cashback tách `VND` & `Shopee Xu`, `Tiền Rảnh Thực Tế`, `Sổ máy` 1 chạm + `flowType` + chốt lãi idempotent không tính đúp) đều **ĐẠT**.
- Lưu ý điều phối: Giao **Phase 5** ở Round 3 trước vì Phase 5 không cần cài thêm npm dependency trong sandbox offline của GitHub Actions; **Phase 4 (Gmail IMAP + App Password)** sẽ thực hiện ở Round 4 sau khi chốt phương án package (`imapflow`/`mailparser` hoặc client IMAP TLS).

## 2. Scope chính Round 3 — Toàn bộ Phase 5 (chi tiết theo `docs/collab/MASTER_SPEC.md` Mục 6)

### 2.1. Sửa nền trong suốt modal `Ví & Thẻ` (`src/components/wallets/WalletList.tsx`)
- Cả modal **`Thêm Ví / Thẻ Ngân Hàng Mới`** và **`Chỉnh Sửa Thông Tin Ví / Thẻ`** phải dùng nền đục hoàn toàn (`bg-white dark:bg-slate-900` + backdrop tối/blur rõ ràng `bg-black/60 backdrop-blur-xs`), tuyệt đối không để chữ/logo của card ví phía sau xuyên qua form.

### 2.2. Sửa sai logo ngân hàng trên thẻ `VPBank` (`src/lib/constants/bankBranding.ts`, `src/components/wallets/BankLogo.tsx`, `WalletList.tsx`)
- Đảm bảo `Thẻ Tín Dụng VPBank` (kể cả thẻ cũ có id/dữ liệu legacy như `2450` hoặc `w-cc-vpbank`) hiển thị chính xác logo & `alt="Logo VPBank"` (tuyệt đối không nhầm sang `alt="Logo BIDV"`).
- Nhất quán chuẩn hóa hiển thị tên chủ thẻ (viết hoa/dấu gọn gàng, không lặp tên thành viên 2 lần trên cùng 1 card ví trong `Ví & Thẻ`).

### 2.3. Sửa HTML lồng `<button>` không hợp lệ trong `Ví & Thẻ` (`src/components/wallets/WalletList.tsx`)
- Loại bỏ hoàn toàn cấu trúc `<button>` bọc bên trong các `<button>` con (`Chỉnh sửa ví`, `Xóa ví`, `Trả nợ thẻ`, v.v.).
- Đổi container card ví thành `<div role="button" tabIndex={0}>` (có xử lý `onKeyDown` cho `Enter`/`Space` và `stopPropagation` sạch trên các nút hành động con) hoặc tách rõ vùng bấm chi tiết với thanh nút hành động để 0 lỗi HTML nesting / hydration / accessibility.

### 2.4. Hóa giải toàn bộ chỗ hardcode `"2 vợ chồng"` / 2 thành viên tĩnh
- Rà soát toàn bộ `src/` và `public/` (đặc biệt `SummaryCards.tsx`, `SettingsView.tsx`, `WalletList.tsx`, `MonthlyReportView.tsx`, `RecentTransactions.tsx`, `pushManager.ts`, `pushClient.ts`, `api/v1/sync/route.ts`, `api/v1/webhook/ingest/route.ts`):
  - Thay các copy cứng `"2 vợ chồng"`, `"vợ/chồng"` sang copy linh hoạt cho gia đình / các thành viên.
  - Phần chọn thiết bị nhận Web Push trong `Cài đặt` đọc **động** từ danh sách `members` trong store (thay vì chỉ hardcode 2 nút `Nam` / `Hà`), hỗ trợ bất kỳ thành viên nào được thêm mới.
  - Danh mục lương / nhãn thành viên vẫn tương thích ngược 100% với dữ liệu cũ (`HUSBAND`, `WIFE`, `cat-sal-hus`, `cat-sal-wife`) nhưng hiển thị theo tên thực trong `members` thay vì hardcode tĩnh.

### 2.5. Sửa triệt để giao diện Mobile `390x844` & UX polish (`MASTER_SPEC.md` §6.5)
1. **Header (`src/components/navigation/Header.tsx`):**
   - KHÔNG ẩn thương hiệu `SuperNaBo` và nút **`Đồng bộ`** bằng `hidden sm:block` trên mobile.
   - Trên màn `390px`, hiển thị gọn logo + tên `SuperNaBo` + nút chấm xanh **`Đồng bộ`** cùng nút chọn tháng & `Smart Paste ⚡` mà không tràn ngang.
   - Khi bấm nút **`Đồng bộ`**: thực sự kích hoạt `fetchFromCloud(true)` và hiển thị toast/trạng thái phản hồi rõ ràng (`"Đang đồng bộ…"` → `"Đã đồng bộ mới nhất"` hoặc thông báo nếu offline/sandbox).
2. **Hero Card (`Tổng quan`):** giữ `whitespace-nowrap shrink-0` cho badge `X ví khả dụng`, kiểm tra khoảng cách đẹp ở `390px`.
3. **`Ví & Thẻ`:**
   - 3 nút hành động đầu trang (`Rút Tiền Mặt`, `Chuyển Tiền`, `Thêm Thẻ / Ví`) đồng đều chiều cao, chữ 1–2 dòng gọn gàng trên `390px`.
   - Hàng filter (`Tất cả`, `TK Ngân Hàng`, `Thẻ Tín Dụng`, `Tiền Mặt & Tiết Kiệm`) cuộn ngang mượt (`overflow-x-auto no-scrollbar` + `shrink-0 whitespace-nowrap`) không bị cắt ngang chữ.
   - Bỏ lặp tên thành viên 2 lần trên cùng 1 card ví.
4. **`Rút Tiền Mặt ATM`:** giữ nút `Cả nhà (Chung)` và các thành viên bọc gọn (`flex-wrap` / grid đều), không bị cắt ngang ở `390px`.
5. **Không cắt chữ quá gắt (`truncate`):** mở rộng layout/chiều rộng cho tên thành viên trong `Cài đặt → Quản Lý Thành Viên` và `<select>` trong modal `Thêm / Sửa Ví & Thẻ`.
6. **KPI theo bộ lọc (`Tổng quan` — `RecentTransactions.tsx`):** khi lọc lịch sử giao dịch theo 1 thành viên hoặc theo loại giao dịch (Chi tiêu / Thu nhập / Chuyển tiền), hiển thị rõ thanh/badge tổng thu & tổng chi của chính bộ lọc đang chọn để người dùng không nhầm với tổng cả tháng.
7. **Thống nhất format tiền tệ & nút đóng `Hủy` trên `Sổ máy`:** thống nhất format tiền tệ rõ ràng (kèm `title` số tiền đầy đủ ở các chỗ dùng format rút gọn `formatCompactVND`) và thống nhất nút đóng form (`Hủy`) trên cả 2 sub-tab (`Giá tham khảo` và `Máy đã mua / bán`) của `Sổ máy`.

## 3. Yêu cầu kiểm chứng trước khi nộp Round 3

- PASS `npx tsc --noEmit`, `npm run build` (cả bản thường và `DATA_SANDBOX=true`) và toàn bộ test trong `.github/codex/verify.sh`.
- Bổ sung `scripts/test-round3.cjs` kiểm tra:
  1. `getWalletBranding` / `getBankBranding` map chính xác `VPBank` (kể cả legacy `w-cc-vpbank` / `2450`) → `VPBank`, không bao giờ trả `BIDV`.
  2. Không còn cấu trúc `<button>` lồng `<button>` trong `WalletList.tsx` (kiểm tra tĩnh / render check).
  3. Header hiển thị thương hiệu `SuperNaBo` và nút `Đồng bộ` trên mobile (không bọc `hidden sm:block`).
  4. Bộ lọc giao dịch tính đúng tổng theo thành viên / loại giao dịch đang chọn; danh sách thành viên động hoạt động khi có > 2 thành viên.
  5. Không thêm dependency npm mới; dữ liệu cũ (wallets, transactions, categories, members, profiles, notebook) load nguyên vẹn.
- Cập nhật `docs/collab/CODEX_REPORT.md` với `ROUND: 3`, `STATUS: READY_FOR_AUDIT`, kèm danh sách file thay đổi, kết quả kiểm chứng và các lưu ý.
