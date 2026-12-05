ROUND: 3
STATUS: READY_FOR_AUDIT
SCOPE: Phase 5. Giao diện mobile 390×844, hộp thoại Ví & Thẻ, logo VPBank, thành viên và Web Push, KPI theo bộ lọc và form Sổ máy.

CHANGED_FILES

- `docs/collab/CODEX_REPORT.md`
- `public/banks/vpbank.jpg`
- `scripts/test-push-key-rotation.cjs`
- `scripts/test-round3.cjs`
- `src/app/api/v1/sync/route.ts`
- `src/app/api/v1/webhook/ingest/route.ts`
- `src/app/page.tsx`
- `src/components/dashboard/CashflowTrendChart.tsx`
- `src/components/dashboard/RecentTransactions.tsx`
- `src/components/dashboard/SummaryCards.tsx`
- `src/components/navigation/Header.tsx`
- `src/components/reports/MonthlyReportView.tsx`
- `src/components/settings/NotebookFields.tsx`
- `src/components/settings/ReferencePrices.tsx`
- `src/components/settings/SettingsView.tsx`
- `src/components/transactions/SmartPasteModal.tsx`
- `src/components/transactions/TransactionFormModal.tsx`
- `src/components/transactions/WithdrawCashModal.tsx`
- `src/components/ui/CompactVndTick.tsx`
- `src/components/wallets/BankLogo.tsx`
- `src/components/wallets/WalletDetailModal.tsx`
- `src/components/wallets/WalletDialog.tsx`
- `src/components/wallets/WalletList.tsx`
- `src/lib/constants/bankBranding.ts`
- `src/lib/parser/bankParser.ts`
- `src/lib/parser/smartMultiParser.ts`
- `src/lib/server/pushManager.ts`
- `src/lib/utils/formatters.ts`
- `src/lib/utils/memberPresentation.ts`
- `src/lib/utils/pushClient.ts`
- `src/lib/utils/transactionHistory.ts`
- `src/store/useFinanceStore.ts`

VERIFICATION

- PASS `bash .github/codex/verify.sh` trong Cloud. Hai bản `npm run build` với `DATA_SANDBOX=false` và `DATA_SANDBOX=true` đều qua. `tsc --noEmit` qua sau mỗi bản build.
- PASS 14 tập lệnh CJS offline, gồm 11 tập gốc và các bộ Round 1–3. `scripts/test-parser.js` qua 5/5. Hai bài HTTP kiểm tra PIN và phiên trong bản thường, cùng API hồ sơ/Sổ máy trong sandbox, đều qua.
- PASS Chromium 390×844 và 1280×844 trên build sandbox với dữ liệu thử. Kiểm tra header và phản hồi đồng bộ, bộ lọc và KPI với thành viên thứ ba, Smart Paste và form thêm giao dịch, ảnh VPBank, mở chi tiết bằng bàn phím, hai dialog ví sáng/tối, Escape và trả focus, lưu tên thẻ cũ giữ nguyên số dư, ATM, tên dài trong Cài đặt, hai nút Hủy của Sổ máy và bố cục Báo cáo. Không ghi nhận lỗi hydration hoặc tràn ngang ở các màn đã kiểm tra.
- PASS `node scripts/test-round3.cjs 5e84b66`, gồm đối chiếu `package.json` và `package-lock.json` với commit bàn giao. `NEXT_TASK.md` và `MASTER_SPEC.md` giữ nguyên.

ENV_REQUIRED

- Không có biến mới.

KNOWN_ISSUES / NOTES

- Bộ lọc lịch sử tính tổng từ chính các dòng đang xem, kể cả ngày được chọn trong lịch. Giao dịch chuyển tiền có tổng riêng. Dòng nội bộ không cộng vào thu hoặc chi.
- Ánh xạ logo VPBank và tên lương được áp dụng khi hiển thị. Các ID cũ của ví, danh mục, thành viên và khóa lưu trữ được giữ để đọc dữ liệu đã có. Ảnh logo VPBank được lưu cùng ứng dụng từ nguồn chính thức đã dùng trước đây.
- Khi bấm Đồng bộ, header chờ kết quả kéo dữ liệu. Kiểm thử sandbox kiểm tra thông báo tắt cloud, kiểm thử hồi quy giả lập riêng phản hồi thành công và thất bại của API. Web Push dùng danh sách thành viên đang lưu và có kiểm thử đăng ký lại với thành viên thứ ba.
- Kiểm tra trình duyệt dùng Chromium với kích thước mô phỏng. Auditor có thể kiểm tra thêm bàn phím và Web Push trên Safari PWA với iPhone thật. Phase 4 Gmail IMAP thuộc bàn giao vòng tiếp theo.
