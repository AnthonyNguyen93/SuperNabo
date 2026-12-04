ROUND: 2
STATUS: READY_FOR_CODEX
AUDITED_ROUND: 1 (PR #8 · codex/round-1 · commit c628c66)
SCOPE: Round 1 Audit Polish + Phase 3 (Thẻ Tín Dụng hợp nhất & Hạn mức chung, Tiền Rảnh Thực Tế, Sổ máy + flowType)

## 1. Kết quả Audit Round 1 — ĐẠT (Approved)

- Đã xác minh trực tiếp trong VM: `npx tsc --noEmit`, `npm run build` (cả bản thường & sandbox), toàn bộ 13 bộ test offline (`scripts/test-*.cjs`, `scripts/test-round1.cjs`, `scripts/test-parser.js`), `scripts/test-notebook-api.cjs`, `scripts/test-round1-auth-http.cjs`, và kiểm tra trình duyệt thực tế trên Desktop (`1280x844`) & Mobile (`390x844`) với 0 lỗi console/hydration.
- Các hạng mục Phase 1 (Rebrand `SuperNaBo`, bỏ duplicate `<link>`, xóa lộ mã gia đình, khóa PIN `scrypt` + session cookie 30 ngày `HttpOnly/Secure/SameSite=Lax`, Redis rate-limit, same-origin CSRF, `familyScope`, CAS merge, guarded destructive actions + Snapshot) và Phase 2 (Auto-categorize `normalizeVi` + từ khóa sửa được + `Nhà ở & Tiền thuê`, Smart Paste không map nhầm `"tiền"` vào `Ví Tiền Mặt` + chọn ngày, Modal `+` / `Chuyển / Trả` / `Rút ATM`, hạn trả thẻ `Asia/Ho_Chi_Minh`, biểu đồ dòng tiền `cashflowTrend` + tắt animation lệch trục, bỏ cắt 8 danh mục ở Ngân sách) đều **ĐẠT**.

## 2. Hạng mục Polish từ Audit Round 1 (Thực hiện cùng Round 2)

1. **Thay `window.prompt()` ở thao tác nguy hiểm (`src/components/settings/SettingsView.tsx`) bằng In-App Confirmation Modal:**
   - Trên iOS Safari Standalone PWA, `window.prompt()` kém ổn định (đặc biệt khi gọi bên trong async `FileReader.onload` ở `handleImport`).
   - Tạo modal xác nhận trong app (nền đục rõ ràng `bg-white dark:bg-slate-900`, có nút Hủy/Xác nhận, yêu cầu gõ `XAC NHAN`) cho `Xóa sạch về 0đ`, `Nạp dữ liệu mẫu`, `Nhập file JSON ghi đè`, và `Khôi phục mốc`. Giữ nguyên cơ chế tạo Snapshot trước khi ghi đè.
2. **Bổ sung nút `Khóa ứng dụng` (`DELETE /api/auth/session`) & đồng bộ 401 cho Notebook:**
   - Thêm handler `DELETE` trong `src/app/api/auth/session/route.ts` (kiểm tra `isSameSiteWrite`, xóa cookie `supernabo_session` với `maxAge: 0`) và nút `Khóa ứng dụng` trong `Cài đặt` để người dùng khóa ngay `PasscodeGate` khi cần.
   - Trong `src/components/settings/useNotebookCloud.ts`, khi nhận HTTP `401` cũng phát `window.dispatchEvent(new Event('supernabo:session-expired'))` đồng bộ với `useFinanceStore`.
3. **Sửa edge case parser 4 số cuối thẻ trong `src/lib/parser/bankParser.ts`:**
   - Với chuỗi có tên mạng/hạng thẻ xen giữa tên ngân hàng và 4 số cuối (VD: `"mua iphone thẻ MB JCB 9009 27tr990"` hoặc `"Shopee MB 9009 15tr"`), hiện `moneyPattern` có thể bắt nhầm `9009` (`9.009đ`) thay vì `27tr990`.
   - Mở rộng regex nhận diện số thẻ/STK cho phép token trung gian (`JCB`, `Visa`, `Mastercard`, `Platinum`, `Signature`, `Priority`, `S Rewards`) và ưu tiên match số tiền có đơn vị/dấu phân tách (`tr`/`triệu`/`k`/`nghìn`/`đ`/`vnd`/`1.000.000`) trước số nguyên trần 4 chữ số. Thêm unit test cho các case này.
4. **Hiển thị preview định dạng VND trong `src/components/transactions/TransactionFormModal.tsx`:**
   - Khi người dùng nhập số nguyên không có phép tính (VD: `27990000`), vẫn hiển thị dòng preview `= 27.990.000 ₫` ngay dưới ô nhập (khi `evaluateExpression(amountExpr) > 0`) để tránh gõ thiếu/thừa số 0 trên iPhone.
5. **Kiểm tra trạng thái `locked` của `useNotebookCloud('profiles')` trong sandbox:**
   - Khi mở tab `Ví & Thẻ` trong chế độ `DATA_SANDBOX=true`, `CardDraftPreview` hiện thông báo `"Không đọc được bản đã lưu. Đã khóa ghi để giữ nguyên dữ liệu cũ."`. Kiểm tra nguyên nhân và xử lý sạch khi hợp nhất `Hồ sơ thẻ` ở Phase 3 bên dưới.

## 3. Scope chính Round 2 — Toàn bộ Phase 3 (chi tiết theo `docs/collab/MASTER_SPEC.md` Mục 4)

### 3.1. Hợp nhất `Thẻ Tín Dụng` & `Hồ sơ thẻ` + Hạn mức chung & Tiến độ Cashback (`MASTER_SPEC.md` §4.1)
- Nâng cấp model `Wallet` (`type === CREDIT`) / `creditDetails` chứa đầy đủ metadata:
  - `sharedLimitGroupId?: string`, `sharedLimitAmount?: number`
  - `statementDay`, `dueDay`, `autoDebitMode?: 'NONE' | 'MINIMUM' | 'FULL'` (hiển thị badge cảnh báo cam/đỏ nếu là `MINIMUM` nhắc thanh toán đủ 100% trước hạn)
  - `annualFeeWaiverTarget?: number`, `annualFeeMilestoneDate?: string`
  - `cashbackRules`: mảng rule có cấu trúc gồm `rewardUnit: 'VND' | 'SHOPEE_XU'`, `minCycleSpend`, `ratePercent`, `capAmount`, `capPeriod: 'STATEMENT_CYCLE' | 'CALENDAR_MONTH'`, `applicableTags` (`shopee`, `tiktok`, `dining`, `supermarket`, `online`, `all`)
  - `statementBalance?: number` tách bạch với `unbilledBalance` (chi tiêu sau ngày chốt, trả kỳ sau)
- Cung cấp nút **"Chuyển thành thẻ đang dùng"** trên các bản ghi `Hồ sơ thẻ` cũ để migrate thành thẻ `CREDIT` hoạt động mà không mất dữ liệu (idempotent, Zero Data Loss).
- **Tính hạn mức dùng chung chuẩn xác:** Các thẻ cùng `sharedLimitGroupId` (VD: `MB JCB Platinum 9009` + `MB Priority Visa Signature 1374` chung hạn mức `100.000.000 ₫`) tuyệt đối KHÔNG cộng thành 200tr; `availableLimit = Math.max(0, sharedLimitAmount - sum(currentDebt of active cards in group))`.
- Trên mỗi thẻ tín dụng, hiển thị **thanh tiến độ kỳ sao kê hiện tại**:
  - Doanh số kỳ sao kê / Ngưỡng tối thiểu mở khóa cashback (`minCycleSpend`).
  - Cashback dự kiến kỳ này / Trần hoàn (`capAmount`), **tách bạch tuyệt đối `VND` và `Shopee Xu`**.
  - Nâng cấp gợi ý thẻ tối ưu hôm nay (xét: ngày miễn lãi dài nhất + chưa chạm trần cashback + còn hạn mức chung).

### 3.2. Chỉ số sống còn trên Hero Card (`Tổng quan`): `Tiền Rảnh Thực Tế` (`MASTER_SPEC.md` §4.2)
- Hiển thị nổi bật **`Tiền Rảnh Thực Tế (Được phép tiêu)`** = `Số Tiền Khả Dụng (Tổng TK ngân hàng + Tiền mặt) - Tổng Dư Nợ Thẻ Tín Dụng - Tiền Cầm Hộ Trả Thẻ (nếu tách)`.
- Kèm chú thích 1 dòng dễ hiểu (và tooltip/chi tiết công thức) để 2 vợ chồng không tiêu lẹm vào tiền bán máy chờ trả thẻ.
- Tuyệt đối **KHÔNG** cộng `Shopee Xu` vào `Số Tiền Khả Dụng` hay `Tiền Rảnh Thực Tế`.

### 3.3. Nâng cấp & đưa `Sổ máy` lên vị trí dễ bấm + Cầu nối dòng tiền an toàn qua `flowType` (`MASTER_SPEC.md` §4.3)
- Đưa `Sổ máy` lên vị trí truy cập 1 chạm thuận tiện (tab con/shortcut nổi bật ở `Ví & Thẻ` hoặc Header/Bottom Nav; vẫn giữ lối vào trong `Cài đặt` nếu cần).
- Thêm trường `flowType?: 'FAMILY' | 'RESALE' | 'INTERNAL'` vào `Transaction` (tương thích ngược: giao dịch cũ `type === TRANSFER` → `'INTERNAL'`, còn lại mặc định `'FAMILY'`).
- Luật tính toán bắt buộc:
  - `FAMILY`: tính vào toàn bộ báo cáo chi tiêu, thu nhập & tỷ lệ tiết kiệm gia đình.
  - `INTERNAL`: KHÔNG tính vào `Tổng Thu / Tổng Chi` sinh hoạt; riêng chuyển sang `Quỹ Tiết Kiệm` tính vào cột **`Tiết Kiệm`** trong biểu đồ `Xu Hướng Tài Chính Các Tháng Gần Đây`.
  - `RESALE`: **CÓ** cập nhật số dư TK ngân hàng / dư nợ thẻ tín dụng thật & tiến độ doanh số/cashback thẻ; **KHÔNG** tính vào `Tổng Chi Tiêu sinh hoạt gia đình` trên `Tổng quan` / `Báo cáo`, kèm toggle **`Chỉ Gia Đình | Kèm Sổ Máy`** khi cần xem tổng gộp.
- Liên kết 2 chiều (tùy chọn bật/tắt per-device, giữ idempotency qua `linkedTransactionId` / `saleTransactionId` / `profitTransactionId` để không bao giờ ghi trùng):
  - Khi thêm máy mua bằng thẻ tín dụng / TK ngân hàng: tùy chọn tự tạo giao dịch `RESALE` vào thẻ/ví nguồn (hoặc gắn với giao dịch có sẵn).
  - Khi đổi trạng thái máy sang `Đã bán / đã thu tiền`: chọn TK nhận tiền → tự cộng tiền bán (`RESALE`), tự tính **Lãi ròng** = `Giá bán - Giá mua - Chi phí thêm + Cashback tiền mặt thực nhận`, tách riêng **`Shopee Xu nhận được`** cộng vào bộ đếm **`Kho Shopee Xu`** riêng (KHÔNG cộng vào lãi tiền mặt), và nút 1 chạm **"Chốt lãi vào Thu nhập gia đình"** (ghi đúng phần lãi ròng vào danh mục `Thưởng & Làm thêm` / `Lãi Sổ máy`, chống chốt trùng 2 lần).

## 4. Yêu cầu kiểm chứng trước khi nộp Round 2

- PASS `npx tsc --noEmit` và `npm run build` (cả chế độ thường và `DATA_SANDBOX=true`).
- PASS toàn bộ test cũ + bổ sung `scripts/test-round2.cjs` kiểm tra:
  1. `DELETE /api/auth/session` + `bankParser` với chuỗi thẻ `MB JCB 9009 27tr990`.
  2. Tính hạn mức dùng chung (`MB JCB 9009` + `MB Visa 1374` chung 100tr, không cộng thành 200tr) & migrate `Hồ sơ thẻ` sang thẻ đang dùng.
  3. Tính tiến độ doanh số kỳ sao kê & trần cashback (tách rõ `VND` vs `Shopee Xu`).
  4. Tính `Tiền Rảnh Thực Tế` (`True Free Cash`) không cộng `Shopee Xu`.
  5. Tách biệt 3 dòng tiền `FAMILY` / `RESALE` / `INTERNAL`, toggle `Chỉ Gia Đình | Kèm Sổ Máy`, cột `Tiết Kiệm` cho chuyển vào `Quỹ Tiết Kiệm`.
  6. `Sổ máy` tính lãi ròng, tách `Kho Shopee Xu`, liên kết 2 chiều không ghi trùng và chốt lãi idempotent.
- Kiểm tra trình duyệt Desktop (`1280x844`) & Mobile (`390x844`): không lỗi hydration, không tràn ngang, dữ liệu cũ load nguyên vẹn.
- Cập nhật `docs/collab/CODEX_REPORT.md` với `ROUND: 2`, `STATUS: READY_FOR_AUDIT`, kèm danh sách file thay đổi, kết quả test và ghi chú migration. Commit & push thẳng lên nhánh PR hiện tại (`codex/round-1`).
