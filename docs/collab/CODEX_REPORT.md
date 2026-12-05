ROUND: 4
STATUS: READY_FOR_AUDIT

## Tiền đang có và tiền được phép tiêu

- **Tiền đang có** cộng số dư VND của ví tiền mặt, tài khoản và quỹ tiết kiệm còn dùng. Chọn **Dành toàn bộ số dư để trả thẻ** khi tạo hoặc sửa MB Lãi Ngày. Số dư ví được tính vào tổng và hiện riêng ở dòng **Tiền để riêng trả thẻ**.
- **Tiền được phép tiêu** lấy tổng trừ các khoản giữ riêng, gồm ví dành trả thẻ, quỹ tiết kiệm và tiền cầm hộ. Dòng tổng dư nợ thẻ hiển thị riêng. Cách tính dùng số dư hiện tại của ví và trừ mỗi khoản để riêng một lần.
- Ví cũ chưa đánh dấu vẫn dùng loại ví và số tiền cầm hộ đã nhập. Thay đổi chỉ thêm một tùy chọn cho ví và số tổng hợp. Giao dịch, sao kê, thiết lập Gmail và báo cáo Máy mua bán dùng dữ liệu hiện có.
- `bash .github/codex/verify.sh` đạt. Kiểm thử xác nhận chuyển vào ví giữ riêng, trả thẻ từ ví đó và tương thích ví cũ. Chromium 390×844 và 1280×844 xác nhận nút cập nhật ví và các số 59 triệu, 55 triệu, 4 triệu với dữ liệu mô phỏng.

## Máy mua bán và ghi nhận pass

- Khoản mua một iPhone đã nhận diện từ thư ngân hàng hiện trong **Máy mua bán** bằng giao dịch gốc. Thử với `Shopee ip18prm 256` giá 39,4 triệu. Khoản chỉ ghi tên sàn tiếp tục qua Hộp Chờ để bổ sung thông tin.
- Nút **Ghi nhận pass** cập nhật tiền thực thu và ngày pass. Bộ tổng hợp tháng đếm số mua, số pass, tiền đã thu, lời hoặc lỗ bán máy, hoàn thẻ và lãi ròng. Hoàn thẻ nhập theo máy và ngày nhận, Shopee Xu tách riêng.
- Giao diện đã bỏ bảng giá thợ thu. Báo giá cũ vẫn có trong dữ liệu và bản sao lưu. Bản ghi máy, giao dịch, số dư và thiết lập Gmail đang dùng giữ nguyên cấu trúc tương thích.
- `bash .github/codex/verify.sh` đạt toàn bộ. Chromium 390×844 và 1280×844 kiểm tra máy đến từ Gmail, pass cùng giá, không ghi trùng khoản mua, bổ sung tiền hoàn thẻ và hiển thị trên màn hình hẹp. Không cần biến môi trường mới.

## Mở SuperNaBo không nhập PIN

- Vercel Production có thể bật `APP_ACCESS_MODE=open` để mở sổ từ URL thông thường. Địa chỉ này cho phép người truy cập xem và sửa sổ đã cấu hình. Các thiết bị tiếp tục dùng cùng `APP_FAMILY_CODE` và cùng Redis/KV. Chế độ mở không cần tạo PIN hay khóa phiên.
- Lịch tự động ngoài app tiếp tục dùng `CRON_SECRET`. API nhận giao dịch qua phím tắt, webhook cũ và lịch nhắc thẻ tiếp tục xác thực riêng. API ghi từ app vẫn kiểm tra nguồn yêu cầu và sổ dữ liệu đích. Preview tiếp tục chạy độc lập.
- `bash .github/codex/verify.sh` đạt với cả chế độ mở và PIN, gồm TypeScript, hai bản build và toàn bộ kiểm thử. Chromium 390×844 và 1280×844 vào thẳng sổ và tải lại trang mà không hiện PIN.

## Mốc bắt đầu nhập Gmail khi lên Production

- `GMAIL_IMPORT_FROM` đặt một mốc chung cho hai hộp Gmail. So sánh với giờ Gmail nhận thư, bao gồm thư đến đúng mốc. Thư cũ được bỏ qua trước khi đọc nội dung. Cài đặt hiện mốc theo giờ Việt Nam và báo lỗi nếu cấu hình sai.
- Kiểm thử với hai hộp Gmail mô phỏng xác nhận bỏ qua thư cũ, nhập thư đúng và sau mốc, quét lại giữ nguyên số dư, giữ giao dịch đã có. Mốc sai hoặc thiếu múi giờ chặn lần quét. Kết nối IMAP vẫn kiểm tra riêng.
- `bash .github/codex/verify.sh` đạt, gồm TypeScript, hai bản build, toàn bộ kiểm thử offline và HTTP trên loopback.
- Khi phát hành, thêm `GMAIL_IMPORT_FROM` vào Vercel Production theo mốc đã chọn. Kiểm tra dòng **Nhận thư từ** trước lần quét đầu. [Hướng dẫn Gmail IMAP](../GMAIL_IMAP_SETUP.md)

## Sửa lỗi từ kiểm thử thực tế đợt 1–3, ngày 05/12/2026

Commit mã và kiểm thử `e88f952` trên PR #8.

| Mã | Thay đổi và kiểm chứng |
| --- | --- |
| P0-1 | `smartMultiParser.ts`, `SmartPasteModal.tsx`: tách bằng dấu phẩy, chấm phẩy và xuống dòng, giữ dấu phẩy trong số tiền. Kiểm tra nhập một lần đủ 6 giao dịch, báo đoạn chưa nhận diện. |
| P0-2 | `page.tsx`, `RecentTransactions.tsx`, `WalletDetailModal.tsx`, `TransactionFormModal.tsx`, `MonthlyReportView.tsx`: dùng chung hộp xác nhận xóa trong app. Kiểm tra hủy, xóa từ Tổng quan, chi tiết ví và hộp sửa, số dư hoàn lại. |
| P0-3 | `SmartPasteModal.tsx`, `bankTriage.ts`: khoản Shopee 27.990.000 ₫ vào Hộp Chờ Xác Nhận nếu đạt ngưỡng. Số dư cập nhật ngay, báo cáo gia đình chờ phân loại. Kiểm tra ba nút xác nhận và hai ngưỡng khác nhau. |
| P0-4 | `PhoneTradeForm.tsx`, `PhoneTrades.tsx`, `phoneLedger.ts`, `RecentTransactions.tsx`: mặc định cho chọn thẻ mua và ví nhận. Kiểm tra thẻ ghi nợ 20 triệu, ví nhận 21 triệu, khoản lãi 1 triệu gắn cùng ví để lên báo cáo, Shopee Xu tách riêng. Tiền bán đã bao gồm lãi nên số dư chỉ tăng một lần. |
| P0-5 | `SettingsView.tsx`, `useNotebookCloud.ts`, `useFinanceStore.ts`: xuất và nhập ví, giao dịch, danh mục, thành viên và Sổ máy. Kiểm tra vòng xuất–nhập đầy đủ, khôi phục trong giao diện, giữ hỗ trợ bản JSON chỉ có dữ liệu tài chính. |
| P1-1 | `bankParser.ts`: kiểm tra `thưởng 2/9` giữ ngày hiện tại, `lương tháng 12` giữ tháng ghi chú, `tiền điện 08/10` dùng ngày nhập. |
| P1-2 | `WalletList.tsx`, `WalletDetailModal.tsx`, `CreditCardWidget.tsx`: chỉ hiện hạn trả khi có dư nợ. Kiểm tra thẻ VPBank đúng ngày đến hạn với dư nợ 0. |
| P1-3 | `transactionWarnings.ts`, `TransactionFormModal.tsx`, `WalletList.tsx`: xác nhận chuyển vào thẻ hết nợ hoặc vượt dư nợ. Kiểm tra chuyển 500.000 ₫ và hiện số dư có tương ứng. |
| P1-4 | `transactionWarnings.ts`, ba form giao dịch, `page.tsx`: cảnh báo ví âm trước và sau lưu. Kiểm tra số dư âm của tài khoản MB và hoàn số dư sau khi xóa. |
| P1-5 | `reportMetrics.ts`, `MonthlyReportView.tsx`: tính tiến độ theo các danh mục có hạn mức. Kiểm tra 3,1 triệu trên 3 triệu ra 103% và nhãn “Mới phát sinh” khi thu không đủ để tỷ lệ có ý nghĩa. |
| P1-6 | `page.tsx`: Preview ghi rõ cơ chế mở trực tiếp với dữ liệu riêng. Kiểm thử HTTP bản production với PIN thử xác minh từ chối phiên thiếu/hết hạn, đăng nhập và khóa lại. PIN xác minh bằng băm scrypt trên máy chủ. Cookie phiên ký HMAC có hiệu lực 30 ngày với HttpOnly, Secure và SameSite=Lax. |
| P2-1 | `previewCardProfiles.ts`, `useNotebookCloud.ts`, `CardDraftPreview.tsx`: bổ sung 3 hồ sơ minh họa. Các bộ Round 2 và Round 4 kiểm tra kích hoạt hồ sơ, hạn mức chung 100 triệu, cashback VND/Xu, chọn thẻ theo kỳ và dữ liệu hồ sơ cũ. Điều khoản mẫu cần được thay bằng thông tin thẻ thật khi thiết lập. |
| P2-2 | Chromium 390×844 và 1280×844 trên bản build sandbox với dữ liệu mô phỏng. Kiểm tra nhóm thao tác trong bảng và chiều rộng trang. |

### Xác minh

- `bash .github/codex/verify.sh` PASS, gồm 15 bộ kiểm thử offline, 5 ca parser, hai bản `npm run build`, TypeScript và hai bộ kiểm thử HTTP.
- Chạy thử trên dữ liệu mô phỏng. Không cần biến môi trường mới cho đợt sửa này. Cần nghiệm thu riêng trên Safari PWA của hai iPhone trước khi đưa dữ liệu thật vào dùng.

## Hai hộp Gmail cho Nam và Hà

- Gmail 1 dùng `GMAIL_USER` và `GMAIL_APP_PASSWORD`. Gmail 2 dùng `GMAIL_USER_2` và `GMAIL_APP_PASSWORD_2`. Một lịch cron quét các hộp đã cấu hình. Cài đặt hiển thị số thứ tự hộp thư, trạng thái cấu hình, kết nối và kết quả quét.
- Mốc quét được lưu theo mã băm của từng tài khoản. Mốc từ bản một Gmail được áp dụng cho Gmail 1 trong lần chuyển đổi. Hộp đang hoạt động tiếp tục ghi giao dịch khi hộp kia gặp lỗi.
- Kiểm thử với hai Inbox mô phỏng đã qua. Hai thư trùng UID giữa hai Inbox được xử lý riêng, bản sao của một email chỉ được ghi một lần, giao dịch đúng chủ ví và hộp lỗi tiếp tục từ mốc riêng sau khi khôi phục kết nối. Cần nghiệm thu Gmail thật của Nam và Hà sau khi triển khai production.

## Chuyển Gmail từ script cũ sang IMAP

- Lần quét IMAP đối chiếu mã nội bộ của Gmail với mã thư do script cũ lưu trên giao dịch. Thư khớp được đánh dấu đã xử lý, giữ bản ghi cũ và bỏ qua việc gửi Push lần nữa.
- Kiểm thử dùng mã Gmail 64-bit, hai thư từng được phân biệt dù cùng số tiền và một thư của script cũ nằm lại trong Inbox. Một giao dịch cũ còn thiếu mã thư cần đối chiếu thủ công trong cửa sổ quét đầu.

## Kiểm toán trước khi phát hành PR #8

- Đối chiếu `2e2e1ae` với `main`. API phiên trả định danh trình duyệt đã băm. API Ví & Thẻ, Sổ máy, Hồ sơ thẻ và Web Push xác định phạm vi trên máy chủ. Bản sao lưu và cache cũ vẫn mở được cùng phạm vi. Giữ nguyên các khóa Redis hiện có.
- Khôi phục số dư gốc cho bản ghi cũ trước khi hợp nhất, giữ giao dịch và số dư hiển thị. Đồng bộ áp dụng dữ liệu trả về sau khi lưu, giữ dấu hiệu còn bản ghi chờ khi mất mạng và gửi lại sau khi kết nối hồi phục. Thiết bị mới đọc ví từ máy chủ.
- Form mobile dùng cỡ chữ 16px và trình duyệt vẫn cho phép phóng to. Thanh điều hướng dùng vùng an toàn phía dưới. Next.js đã cập nhật lên 15.5.29.
- PASS `.github/codex/verify.sh` trong Cloud, gồm hai bản build, TypeScript, 15 tập kiểm thử offline, 5 ca parser và các bài HTTP trên loopback. Ca Redis giả lập giữ nguyên số dư 7 ví, 22 giao dịch tháng 10 và 3 hồ sơ thẻ. `npm audit --omit=dev` báo 0 lỗ hổng.
- PASS Chromium 390×844 và 1280×844 trên build sandbox cho các màn chính, hai giao diện sáng/tối của dialog ví, Hộp Chờ Xác Nhận, Khớp số dư, Sổ máy và Smart Paste. Kiểm tra trực tiếp cỡ chữ của input, select và textarea ở 390px.
- PASS Chromium 390×844 ở chế độ có PIN với sổ thử. Kiểm tra PIN gõ trong lúc đợi kiểm tra phiên, cookie Secure, mở lại app, đọc báo giá chưa đồng bộ từ cache phiên bản cũ, yêu cầu API dùng phiên mà không gửi mã gia đình, và khóa ứng dụng.
- Production chưa xác nhận. `supernabo.vercel.app` trả HTTP 404 `DEPLOYMENT_NOT_FOUND`. Cần xác nhận domain trên Vercel, Redis hiện có, Gmail thật, lịch cron và Web Push/Back Tap trên hai iPhone sau khi chủ repo merge. Thao tác kiểm toán dùng dữ liệu thử nghiệm.
- Vercel đã chặn preview của `2f6ad90` vì GitHub không nhận diện được tài khoản từ email tác giả của checkout Cloud. Bản bàn giao này dùng danh tính từ kết nối GitHub của chủ repo. Kiểm tra kết quả Vercel trên commit mới nhất của PR trước khi merge.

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
