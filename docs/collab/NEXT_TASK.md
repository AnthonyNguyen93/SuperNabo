ROUND: 4
STATUS: READY_FOR_CODEX
AUDITED_ROUND: 3
AUDITED_COMMIT: 4db8c5c
SCOPE: Toàn bộ Phase 4 — Tự động cập nhật từ Gmail IMAP + App Password, Hộp Chờ Xác Nhận 1 chạm, Web Push, Khớp số dư, Quick Ingest & docs/GMAIL_IMAP_SETUP.md (MASTER_SPEC.md Mục 5)

## 1. Kết quả Audit Round 3 (Phase 5 · commit `4db8c5c`) — ĐẠT (Approved)

- Đã xác minh độc lập trên commit `4db8c5c`: `bash .github/codex/verify.sh` (toàn bộ 15 test offline, `test-parser.js` 5/5, `npm run build` bản thường & sandbox, `npx tsc --noEmit`, `test-round1-auth-http.cjs`, `test-notebook-api.cjs`) và `node scripts/test-round3.cjs 5e84b66` đều PASS.
- Đã kiểm tra trình duyệt Mobile (`390x844`) và Desktop (`1280x844`) trên bản sandbox cục bộ (0 lỗi console/page/hydration, 0 tràn ngang): Header hiện `SuperNaBo` + `Đồng bộ` có phản hồi; logo `VPBank` hiển thị đúng `/banks/vpbank.jpg`; 0 `<button>` lồng nhau; `Trả nợ thẻ` mở đúng modal; `WalletDialog` nền đục sáng/tối; thành viên động (3+ thành viên) hoạt động trên `Cài đặt`, Web Push và `Tổng theo bộ lọc`; `Sổ máy` thống nhất nút `Hủy`; không còn copy cứng `"2 vợ chồng"` / `"vợ/chồng"`.
- Ghi chú môi trường: Vercel Preview cho `4db8c5c` bị lỗi author email chưa verify nên vòng này kiểm chứng trên bản local build đúng commit `4db8c5c` với dữ liệu thử; sẽ ghi rõ phần chờ xác minh trên Vercel / iPhone thật.

## 2. Scope chính Round 4 — Toàn bộ Phase 4 (theo `docs/collab/MASTER_SPEC.md` Mục 5)

### 2.1. Đọc Gmail trực tiếp qua IMAP + App Password (`POST /api/sync/gmail` & tùy chọn `GET`) — KHÔNG dùng Google Apps Script
- Cài đặt và dùng **`imapflow` + `mailparser`** (nếu sandbox không có mạng để cài npm dependency, DỪNG và báo `STATUS: BLOCKED` kèm nguyên nhân rõ ràng trong `CODEX_REPORT.md` — tuyệt đối không bỏ qua kiểm chứng hoặc giả lập đã cài).
- Nếu còn tài liệu/script Google Apps Script cũ trong repo, dọn gọn hoặc đánh dấu deprecated rõ ràng.
- Route `/api/sync/gmail` (`export const runtime = 'nodejs'`, `export const dynamic = 'force-dynamic'`, đặt `maxDuration` phù hợp):
  - Kết nối TLS tới `imap.gmail.com:993` bằng biến môi trường Vercel **`GMAIL_USER`** và **`GMAIL_APP_PASSWORD`** (tuyệt đối không lộ xuống client).
  - Chế độ đọc **`PEEK`** (không đánh dấu đã đọc hay xóa email trong Gmail).
  - Theo dõi email đã xử lý bền vững bằng `processedMessageIds` (`Message-ID` chuẩn hóa + `uidValidity:uid`) trong DB; idempotency tuyệt đối theo `externalId` để không bao giờ ghi/trừ tiền 2 lần.
  - Quét nhẹ theo cửa sổ thời gian từ `lastSyncedAt - 1 ngày` (hoặc vài ngày gần nhất khi chạy lần đầu), lọc theo danh sách sender ngân hàng cấu hình được qua `GMAIL_BANK_SENDERS` (mặc định hỗ trợ `MB`, `BIDV`, `VPBank`, `HSBC`).
  - Bảo mật & chống race condition:
    - Cập nhật `src/middleware.ts` để `/api/sync/gmail` chấp nhận **1 trong 2** cách xác thực: (a) `Authorization: Bearer <CRON_SECRET>` cho cron ngoài (`cron-job.org` mỗi 2–5 phút), hoặc (b) phiên PIN cookie hợp lệ (`validSession`) + kiểm tra `isSameSiteWrite` cho thao tác từ nút `Đồng bộ` / `Quét Gmail ngay` trong app.
    - Có **sync lock / cooldown ~15–30 giây** (lưu bền vững qua Redis/storage tương ứng) để 2 request sát nhau không xử lý trùng cùng 1 email.
    - Chế độ `DATA_SANDBOX=true` / Vercel Preview không được kết nối Gmail thật hoặc ghi dữ liệu tài chính thật.

### 2.2. Parser email ngân hàng phía server (`src/lib/email-parsers/`)
- Kiến trúc plugin mở rộng được theo từng ngân hàng: **MB Bank**, **BIDV**, **VPBank**, **HSBC**, hỗ trợ cả `subject` + `plainText`/`HTML`.
- Trích xuất: `bankCode`, `last4` (4 số cuối thẻ/STK), `direction` (`DEBIT` | `CREDIT`), `amount`, `currency`, `merchantOrNote`, `occurredAt`, `reportedBalance` (nếu email có số dư sau GD → lưu đối chiếu).
- Map chính xác `bankCode + last4` → đúng `Wallet` trong DB (không ghi nhầm ví khi không khớp).

### 2.3. Quy trình xử lý 2 tầng + `📥 Hộp Chờ Xác Nhận (N)` + Web Push tức thì
1. **Tầng 1 (Tự động số dư ngay lập tức):** Cập nhật ngay số dư `TK Ngân hàng` hoặc dư nợ `Thẻ tín dụng` tương ứng và lưu log `ingestEvent` để đối soát/hoàn tác.
2. **Tầng 2 (Phân loại thông minh & Hộp Chờ 1 chạm):**
   - Giao dịch sinh hoạt nhỏ rõ ràng (khớp từ khóa mạnh, dưới ngưỡng VD `< 2.000.000đ` và không phải sàn TMĐT lớn): tự gắn `flowType = 'FAMILY'`, tự phân loại danh mục, `triageStatus = 'CONFIRMED'`.
   - Giao dịch **sàn TMĐT lớn** (Shopee / TikTok Shop / Lazada / Tiki ≥ ngưỡng cấu hình, mặc định `3.000.000đ`), chuyển khoản lớn không rõ nội dung, hoặc nghi ngờ trả thẻ/nội bộ: tạo ở trạng thái **`PENDING_TRIAGE`** (số dư ví/thẻ đã cập nhật ngay nhưng **chưa** tính vào chi tiêu sinh hoạt gia đình cho tới khi xác nhận).
   - Hiển thị nổi bật **`📥 Hộp Chờ Xác Nhận (N)`** ngay đầu trang `Tổng quan` với **3 nút 1 chạm**:
     - **`🏠 Chi gia đình`**: chọn nhanh danh mục → `flowType = 'FAMILY'`, `CONFIRMED`.
     - **`📱 Vốn Sổ máy`**: chuyển sang `flowType = 'RESALE'`, `CONFIRMED` & mở nhanh form gắn/tạo máy trong `Sổ máy` điền sẵn giá mua, ngày mua, thẻ/ví mua.
     - **`🔄 Nội bộ / Trả thẻ`**: chuyển sang `flowType = 'INTERNAL'`, `CONFIRMED` & chọn ví đối ứng (tính lại số dư chuẩn).
3. **Bắn Web Push tức thì về iPhone:** Ngay khi `/api/sync/gmail` lưu giao dịch mới, gọi `PushNotificationManager.sendFamilyPush` (VD: `💳 MB JCB (••••9009) -27.990.000đ tại SHOPEE` — mở thẳng `/` với Hộp Chờ Xác Nhận).

### 2.4. Giao diện quản lý Gmail IMAP, nút `Đồng bộ` Header & `docs/GMAIL_IMAP_SETUP.md`
- **Nút `Đồng bộ` trên Header (Desktop + Mobile):** Khi bấm, vừa đồng bộ dữ liệu cloud vừa gọi `/api/sync/gmail` (nếu đã cấu hình IMAP và không ở sandbox) và hiện toast phản hồi rõ (VD: `"Đã đồng bộ • +2 giao dịch mới từ Gmail"` hoặc `"Đã đồng bộ mới nhất"`).
- **Mục `Tự Động Từ Gmail (IMAP) & Thông Báo` trong `Cài đặt`:**
  - Hiển thị trạng thái cấu hình (`Đã kết nối IMAP` / `Chưa cấu hình biến môi trường`), thời điểm quét gần nhất, nút **`Quét Gmail ngay`**, nút **`Kiểm tra kết nối IMAP`** (route/action riêng kiểm tra login IMAP read-only an toàn).
  - Ô cấu hình **ngưỡng số tiền đưa vào `Hộp Chờ Xác Nhận`** (mặc định `3.000.000 ₫`) và hiển thị **10 log đồng bộ gần nhất** (thành công / bỏ qua do trùng / chờ xác nhận / lỗi parse).
- **Tài liệu `docs/GMAIL_IMAP_SETUP.md`:** Hướng dẫn tiếng Việt ngắn gọn, rõ từng bước:
  1. Bật 2FA Gmail & tạo **App Password (16 ký tự)**.
  2. Thêm biến môi trường Vercel (`GMAIL_USER`, `GMAIL_APP_PASSWORD`, `CRON_SECRET`, tùy chọn `GMAIL_BANK_SENDERS`, `WEBHOOK_API_KEY`).
  3. Cấu hình **cron-job.org (miễn phí)** gọi `https://supernabo.vercel.app/api/sync/gmail` mỗi 2–5 phút kèm header `Authorization: Bearer <CRON_SECRET>`.
  4. Hướng dẫn cài **iOS Shortcut (Chạm 2 lần mặt lưng iPhone / Back-Tap)** gọi `POST /api/ingest/quick`.

### 2.5. Giải quyết bài toán "Dòng tiền VÀO không có email" (`MASTER_SPEC.md` §5.3)
1. **Nút `⚡ Khớp số dư` ngay trên từng card TK Ngân hàng / Ví Tiền Mặt trong `Ví & Thẻ`:**
   - Nhập số dư thực tế đang thấy trên app ngân hàng → tính `delta = actualBalance - currentAppBalance`:
     - Nếu `delta > 0`: gợi ý tạo nhanh 1 chạm giao dịch tiền vào (`💼 Lương`, `📱 Tiền bán máy`, `🎁 Cashback/Thưởng`, `🔄 Chuyển từ ví khác`).
     - Nếu `delta < 0`: gợi ý ghi bù chi tiêu hoặc chuyển khoản thiếu.
   - Đảm bảo nút dùng `relative z-20`, không lồng `<button>`, dialog nền đục, gọn trên Mobile `390x844`.
2. **Endpoint `POST /api/ingest/quick` cho iOS Shortcuts / Android MacroDroid:**
   - Xác thực bằng header bí mật (`Authorization: Bearer <WEBHOOK_API_KEY>` hoặc `x-api-key`) hoặc phiên PIN hợp lệ + `isSameSiteWrite`; cập nhật `src/middleware.ts` tương ứng.
   - Nhận text thông báo biến động số dư, dùng chung parser thông minh để ghi nhận đúng tài khoản/loại giao dịch, chống trùng, cập nhật số dư và bắn Web Push xác nhận.

## 3. Yêu cầu kiểm chứng bắt buộc trước khi nộp Round 4

- PASS `npx tsc --noEmit`, `npm run build` (cả `DATA_SANDBOX=false` và `DATA_SANDBOX=true`) và `bash .github/codex/verify.sh`.
- Bổ sung `scripts/test-round4.cjs` kiểm tra đầy đủ:
  1. Unit test fixture cho 4 bộ parser email ngân hàng (`MB`, `BIDV`, `VPBank`, `HSBC` — cả plainText & HTML, trích xuất `bankCode`, `last4`, `direction`, `amount`, `merchantOrNote`, `reportedBalance`, map đúng ví).
  2. Chống trùng theo `Message-ID` (`externalId`), chế độ `PEEK`, sync lock / cooldown, bảo vệ auth (`CRON_SECRET` vs PIN session vs từ chối 401/403).
  3. Luồng 2 tầng (`CONFIRMED` vs `PENDING_TRIAGE` không cộng vào chi tiêu gia đình cho đến khi triage) và 3 thao tác 1 chạm (`FAMILY`, `RESALE` gắn `Sổ máy`, `INTERNAL`).
  4. Logic `Khớp số dư` (`delta > 0`, `delta < 0`, `delta === 0`) và `POST /api/ingest/quick` (auth, parse tiền vào/ra, chống trùng).
  5. Tồn tại `docs/GMAIL_IMAP_SETUP.md` đủ 4 mục (App Password, Vercel Env, cron-job.org, iOS Shortcut) và tương thích ngược 100% với dữ liệu cũ (Zero Data Loss).
- Cập nhật `docs/collab/CODEX_REPORT.md` với `ROUND: 4`, `STATUS: READY_FOR_AUDIT`, danh sách file thay đổi, kết quả kiểm tra thực tế, biến môi trường mới và giới hạn chưa test với Gmail/iPhone thật.
