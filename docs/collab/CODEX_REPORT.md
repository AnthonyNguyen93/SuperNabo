ROUND: 2
STATUS: READY_FOR_AUDIT
SCOPE: Polish Round 1 và Phase 3. Hợp nhất hồ sơ thẻ, hạn mức chung, tiến độ cashback, Tiền Rảnh Thực Tế, liên kết Sổ máy và báo cáo theo dòng tiền.

CHANGED_FILES

- `docs/collab/CODEX_REPORT.md`
- `scripts/test-card-auto-sync.cjs`
- `scripts/test-notebook-collapse.cjs`
- `scripts/test-round1-auth-http.cjs`
- `scripts/test-round2.cjs`
- `src/app/api/auth/session/route.ts`
- `src/app/page.tsx`
- `src/components/dashboard/CreditCardWidget.tsx`
- `src/components/dashboard/FlowScopeToggle.tsx`
- `src/components/dashboard/RecentTransactions.tsx`
- `src/components/dashboard/SummaryCards.tsx`
- `src/components/navigation/PasscodeGate.tsx`
- `src/components/reports/MonthlyReportView.tsx`
- `src/components/settings/NotebookSyncPanel.tsx`
- `src/components/settings/PhoneTradeForm.tsx`
- `src/components/settings/PhoneTrades.tsx`
- `src/components/settings/ProductPrices.tsx`
- `src/components/settings/SettingsView.tsx`
- `src/components/settings/useNotebookCloud.ts`
- `src/components/transactions/TransactionFormModal.tsx`
- `src/components/wallets/CardDraftPreview.tsx`
- `src/components/wallets/CardManagementPanel.tsx`
- `src/components/wallets/CreditProgressView.tsx`
- `src/components/wallets/WalletDetailModal.tsx`
- `src/components/wallets/WalletList.tsx`
- `src/lib/parser/bankParser.ts`
- `src/lib/sync/merger.ts`
- `src/lib/utils/cardActivation.ts`
- `src/lib/utils/creditInsights.ts`
- `src/lib/utils/financeFlows.ts`
- `src/lib/utils/formatters.ts`
- `src/lib/utils/notebookSync.ts`
- `src/lib/utils/phoneLedger.ts`
- `src/lib/utils/phoneNotebook.ts`
- `src/store/useFinanceStore.ts`
- `src/types/index.ts`

VERIFICATION

- PASS `npx tsc --noEmit` sau cả hai bản build. PASS `npm run build` thường và `DATA_SANDBOX=true npm run build`. Bỏ lint theo quy trình hiện tại của repo.
- PASS 13 tập lệnh CJS offline, gồm 11 tập kiểm thử gốc và hai bộ Round 1/2. `scripts/test-parser.js` báo 5/5.
- PASS `scripts/test-notebook-api.cjs` trên bản sandbox đã build. Hai tài nguyên hồ sơ thẻ và sổ máy qua kiểm tra hai thiết bị, CAS, thử lại, trường không hợp lệ và khôi phục dữ liệu thử.
- PASS `scripts/test-round1-auth-http.cjs` trên build thường với thông tin thử nghiệm. DELETE cùng origin xóa cookie, DELETE từ origin khác bị từ chối, phiên sau khi xóa không truy cập được API.
- PASS Chromium 390×844 và 1280×844 trên build sandbox. Đã kiểm tra dữ liệu cũ và số dư, xem trước VND, hồ sơ sandbox khi tệp mẫu không truy cập được, kích hoạt thẻ, mua bằng thẻ, bán về ngân hàng, chốt lãi, đổi phạm vi báo cáo, mở lại máy từ giao dịch liên kết, xác nhận xóa/nhập và khôi phục dữ liệu từ JSON. Không thấy lỗi hydration hay tràn ngang trong các màn đã kiểm tra.
- PASS Chromium trên build thường với khóa PIN thử nghiệm. Nút Khóa ứng dụng đưa người dùng về cổng PIN và xóa cookie. Phản hồi HTTP 401 giả lập riêng cho API Sổ máy cũng đưa người dùng về màn PIN.

ENV_REQUIRED

- Không có biến mới. Các yêu cầu Vercel cho PIN, mã gia đình, Redis và khóa webhook theo hướng dẫn Round 1 trong README.

KNOWN_ISSUES / NOTES

- Các trường mới là tùy chọn. Dữ liệu cũ đọc theo quy tắc mặc định: chuyển ví là INTERNAL, còn thu/chi là FAMILY. Giữ nguyên khóa lưu trữ, ID bản ghi Sổ máy và các hồ sơ thẻ cũ. Kích hoạt thẻ đã tồn tại giữ nguyên ID và số dư. Thẻ mới cần người dùng nhập dư nợ đã đối chiếu, kể cả khi bằng 0.
- Hạn mức cùng nhóm được tính một lần. Nhóm có nhiều mức khác nhau dùng mức thấp nhất và hiển thị cảnh báo. Tiến độ cashback chỉ dùng quy tắc được cấu hình, tách VND và Shopee Xu. Auditor nên đối chiếu quy tắc, ngày chốt, số dư chưa lên sao kê và mốc miễn phí với dữ liệu ngân hàng thử.
- Liên kết giao dịch hiện có giữ ID, số tiền và ngày; giao dịch tạo từ Sổ máy có ID theo máy và vai trò. Hai tài nguyên Sổ máy và sổ giao dịch lưu riêng. Nếu một bước chưa đồng bộ, mở bản ghi máy và lưu lại để thử tiếp. Tài khoản, ngày và số tiền phải khớp khi gắn vào giao dịch đã có.
- Chốt lãi ghi một dòng thu nhập dùng cho báo cáo gia đình. Không cộng lần nữa vào số dư, vì tiền bán đã có giao dịch riêng. Chế độ Kèm Sổ Máy dùng các dòng mua/bán để tránh cộng lãi hai lần. Phí và cashback tiền mặt được tính vào lãi ròng; ghi nhận dòng tiền thực tế cho các khoản đó riêng nếu cần đối chiếu ngân hàng. Shopee Xu chỉ nằm ở Kho Shopee Xu. Bản Round 1 chưa hiểu dòng chốt lãi dành riêng cho báo cáo, cần xem xét trước khi chạy rollback với dữ liệu Round 2.
- Điểm khôi phục ghi đè vẫn lưu trên thiết bị trước thao tác. Cần Auditor thử Safari PWA trên iPhone thật và kiểm tra môi trường triển khai. Kiểm thử lần này dùng dữ liệu giả. Phase 4–5 ngoài phạm vi Round 2.
