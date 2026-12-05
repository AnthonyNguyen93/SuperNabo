ROUND: 4
STATUS: READY_FOR_AUDIT

SCOPE

Hoàn thành Phase 4. Gmail IMAP đọc thư qua TLS ở chế độ chỉ đọc và lọc người gửi ngân hàng. MB, BIDV, VPBank và HSBC dùng chung cấu trúc kết quả, đối chiếu đúng ví và lưu số dư ngân hàng báo về. Đồng bộ Gmail và Quick Ingest lưu giao dịch cùng khóa chống trùng và nhật ký để đối soát. Giao dịch chờ cập nhật số dư ngay và tham gia báo cáo theo phân loại sau khi xác nhận. Tổng quan có ba thao tác xác nhận Chi gia đình, Vốn Sổ máy và Nội bộ / Trả thẻ. Header, Cài đặt Gmail, Web Push và Khớp số dư dùng luồng mới. Tài liệu hướng dẫn triển khai bằng tiếng Việt.

CHANGED_FILES

- `docs/GMAIL_IMAP_SETUP.md`
- `docs/collab/CODEX_REPORT.md`
- `next.config.mjs`
- `package-lock.json`
- `package.json`
- `public/sw.js`
- `scripts/test-round4.cjs`
- `src/app/api/ingest/quick/route.ts`
- `src/app/api/sync/gmail/check/route.ts`
- `src/app/api/sync/gmail/route.ts`
- `src/app/api/v1/sync/route.ts`
- `src/app/page.tsx`
- `src/components/dashboard/BankTriageInbox.tsx`
- `src/components/navigation/Header.tsx`
- `src/components/settings/GmailSettings.tsx`
- `src/components/settings/PhoneTradeForm.tsx`
- `src/components/settings/PhoneTrades.tsx`
- `src/components/settings/ProductPrices.tsx`
- `src/components/settings/SettingsView.tsx`
- `src/components/wallets/BalanceReconciliationDialog.tsx`
- `src/components/wallets/WalletList.tsx`
- `src/lib/email-parsers/index.ts`
- `src/lib/server/bankAuth.ts`
- `src/lib/server/bankIngest.ts`
- `src/lib/server/cloudDb.ts`
- `src/lib/server/gmailImap.ts`
- `src/lib/server/pushManager.ts`
- `src/lib/utils/balanceReconciliation.ts`
- `src/lib/utils/bankTriage.ts`
- `src/lib/utils/financeFlows.ts`
- `src/lib/utils/gmailClient.ts`
- `src/lib/utils/phoneLedger.ts`
- `src/middleware.ts`
- `src/store/useFinanceStore.ts`
- `src/types/index.ts`

VERIFICATION

- PASS toàn bộ 15 tập lệnh offline `scripts/test-*.cjs` (loại trừ hai bộ HTTP).
  - `node scripts/test-card-auto-sync.cjs`
  - `node scripts/test-card-intake.cjs`
  - `node scripts/test-card-list-layout.cjs`
  - `node scripts/test-card-management.cjs`
  - `node scripts/test-card-reminders.cjs`
  - `node scripts/test-notebook-collapse.cjs`
  - `node scripts/test-notebook-sync.cjs`
  - `node scripts/test-phone-notebook.cjs`
  - `node scripts/test-push-key-rotation.cjs`
  - `node scripts/test-push-persistence.cjs`
  - `node scripts/test-reminder-background.cjs`
  - `node scripts/test-round1.cjs`
  - `node scripts/test-round2.cjs`
  - `node scripts/test-round3.cjs`
  - `node scripts/test-round4.cjs`
- PASS `node scripts/test-parser.js`, 5/5 fixtures.
- PASS `DATA_SANDBOX=false npm run build` (exit 0, 7/7 trang tĩnh).
- PASS `npx --no-install tsc --noEmit` ngay sau build thường (exit 0).
- BLOCKED `node scripts/test-round1-auth-http.cjs "http://127.0.0.1:3015"`. Server tạm dùng `test_pin_hash` dừng ở bước bind với `listen EPERM`.
- PASS `DATA_SANDBOX=true npm run build` (exit 0, 7/7 trang tĩnh).
- PASS `npx --no-install tsc --noEmit` ngay sau build sandbox (exit 0).
- BLOCKED `node scripts/test-notebook-api.cjs "http://127.0.0.1:3015"`. Server sandbox gặp cùng lỗi `listen EPERM`.
- Yêu cầu quyền chạy hai server bị hệ thống trả về `approval request failed`. Cả hai tiến trình đã thoát. Các bộ HTTP chưa chạy qua loopback.
- PASS `git diff --check`. Chạy kiểm chứng trực tiếp với `node_modules` có sẵn. Các lệnh cài dependency được bỏ qua theo yêu cầu môi trường offline.

ENVIRONMENT VARIABLES

- `GMAIL_USER` — địa chỉ Gmail dùng để đăng nhập IMAP.
- `GMAIL_APP_PASSWORD` — mật khẩu ứng dụng Gmail 16 ký tự.
- `GMAIL_BANK_SENDERS` — danh sách thay thế người gửi mặc định, theo định dạng `BANK=address` hoặc `BANK=@domain`.
- `CRON_SECRET` — biến đã có, dùng thêm cho lịch Gmail. Khóa dùng cho endpoint Gmail cần ít nhất 32 ký tự.
- `WEBHOOK_API_KEY` — biến đã có, dùng thêm cho Quick Ingest. Khóa cần ít nhất 32 ký tự.

KNOWN_ISSUES / NOTES

- Chưa thử Gmail IMAP với hộp thư thật và chưa live-test Web Push, Back Tap hoặc Shortcut trên iPhone thật. Cũng chưa chạy cron-job.org, MacroDroid hoặc triển khai lên Vercel thật. Bộ Round 4 dùng nội dung thư mẫu, IMAP/Redis/Web Push giả lập và API Next trong môi trường offline.
- Dạng thư và miền gửi thực tế cần đối chiếu khi thiết lập từng ngân hàng. Thư cần xác thực DMARC và có đủ thông tin để ghép duy nhất một ví.
- Mỗi nguồn có khóa chống trùng riêng. Khi một biến động đến qua cả email và thông báo, dùng một kênh nhập cho biến động đó. Lần quét đầu dùng cửa sổ ba ngày và các lần sau quét chồng một ngày.
- Checkout gốc gắn `.git` chỉ đọc. Yêu cầu quyền để ghi index và commit trả về `approval request failed`. Commit duy nhất được tạo trong bản sao cục bộ trên nhánh `codex/round-1`; checkout gốc giữ các tệp thay đổi.
