ROUND: 4
STATUS: PROJECT_COMPLETED
AUDITED_ROUND: 4
AUDITED_COMMIT: e5d928a
SCOPE: Hoàn tất toàn bộ 5/5 Phase của docs/collab/MASTER_SPEC.md trên PR #8 (codex/round-1)

## 1. Kết quả Audit Round 4 (Phase 4 · commit `e5d928a`) — ĐẠT (Approved)

- **Kiểm tra tự động (`bash .github/codex/verify.sh`):** PASS toàn bộ (exit 0) với clean `npm ci` (`imapflow@2.12.2`, `mailparser@3.15.2`):
  - Toàn bộ 15/15 test offline `scripts/test-*.cjs`, bao gồm `scripts/test-round4.cjs` (PASS 1/5 → 5/5: 4 parser `MB`/`BIDV`/`VPBank`/`HSBC` plainText+HTML & unique `last4` match; IMAP TLS `PEEK` + DMARC + Redis CAS lock/cooldown + normalized `Message-ID` & Preview isolation; 2-tier `CONFIRMED` vs `PENDING_TRIAGE` + 3 nút triage + `Sổ máy`; `Khớp số dư` dương/âm/khớp + `POST /api/ingest/quick`; `docs/GMAIL_IMAP_SETUP.md` + Zero Data Loss).
  - `node scripts/test-parser.js`: PASS 5/5 fixtures.
  - `DATA_SANDBOX=false npm run build` & `npx --no-install tsc --noEmit` + `scripts/test-round1-auth-http.cjs`: PASS.
  - `DATA_SANDBOX=true npm run build` & `npx --no-install tsc --noEmit` + `scripts/test-notebook-api.cjs`: PASS.
- **Kiểm tra HTTP trực tiếp Round 4 (`127.0.0.1:3016`, env thử nghiệm độc lập, đã dọn sạch):** PASS 9/9 kiểm định (`POST /api/sync/gmail` từ chối `401` khi chưa xác thực & trả `200 unconfigured` với `Bearer CRON_SECRET`; PIN session cookie đọc/cập nhật `triageThreshold` qua `GET`/`PATCH /api/sync/gmail`; `POST /api/ingest/quick` từ chối `401` khi thiếu khóa, reject `422` nếu trùng `last4` mơ hồ, tạo giao dịch `201` với `WEBHOOK_API_KEY`, và trả `200 duplicate` khi gửi lặp).
- **Kiểm tra trình duyệt Mobile (`390x844`) & Desktop (`1280x844`) trên `DATA_SANDBOX=true` (`http://127.0.0.1:3000`):**
  - 0 lỗi console, 0 pageerror, 0 lỗi hydration, 0 tràn ngang (`384 <= 390`, `1274 <= 1280`), 0 `<button>` lồng `<button>`.
  - Header hiển thị `SuperNaBo` + nút `Đồng bộ` có thông báo rõ ràng.
  - Tab `Ví & Thẻ`: nút `⚡ Khớp số dư` chỉ hiện trên Checking/Cash (không hiện ở thẻ tín dụng), mở `WalletDialog` nền đục tách biệt (không kích hoạt `WalletDetailModal`), kiểm chứng đủ `delta = 0`, `delta < 0`, `delta > 0` và lưu `+100.000 ₫` (`💼 Lương`) tăng đúng số dư ví.
  - Tab `Cài đặt`: khối `Tự Động Từ Gmail (IMAP) & Thông Báo` hiển thị sạch ở cả Desktop & Mobile.
  - Tab `Tổng quan`: kiểm chứng `📥 Hộp Chờ Xác Nhận (3)` với cả 3 nút 1 chạm (`🏠 Chi gia đình` tăng đúng `Tổng Chi Tiêu` `+500.000 ₫`, `🔄 Nội bộ / Trả thẻ` giữ nguyên `Tổng Chi Tiêu` và cập nhật tiền khả dụng, `📱 Vốn Sổ máy` mở thẳng `PhoneTradeForm` điền sẵn giá/ngày/thẻ mua và lưu thành công `iPhone 16 Test`).

## 2. Tổng kết hoàn thành 5/5 Phase (`docs/collab/MASTER_SPEC.md`)

| Vòng | Commit | Phạm vi đã nghiệm thu (PASS) |
| --- | --- | --- |
| Round 1 | `c628c66` | **Phase 1 & Phase 2:** Rebrand `SuperNaBo`, khóa PIN `scrypt` + cookie 30 ngày + rate limit + CAS sync, xóa/import có xác nhận + snapshot, Smart Paste & auto-categorize chuẩn tiếng Việt, ngày trả thẻ `Asia/Ho_Chi_Minh`, `cashflowTrend` & ngân sách đầy đủ. |
| Round 2 | `0344de3` | **Phase 1/2 Polish & Phase 3:** `<dialog>` in-app, `Khóa ứng dụng` (`DELETE /api/auth/session`), `bankParser` 4 số cuối + VNĐ integer, chuẩn hóa thẻ & hạn mức chung, tách VND vs Shopee Xu, `Tiền Rảnh Thực Tế`, phân tách dòng tiền `FAMILY` / `RESALE` / `INTERNAL` & liên kết 2 chiều `Sổ máy`. |
| Round 3 | `4db8c5c` | **Phase 5:** Responsive Mobile `390x844` & Desktop `1280x844`, nền đục `WalletDialog`, logo `VPBank`, bỏ lồng `<button>`, dynamic members (3+ thành viên) ở Cài đặt / Web Push / bộ lọc KPI, đồng bộ `Sổ máy`. |
| Round 4 | `e5d928a` | **Phase 4:** Gmail IMAP + App Password (`imapflow` + `mailparser`, chế độ `PEEK`, bỏ GAS), 4 parser ngân hàng server, quy trình 2 tầng + `📥 Hộp Chờ Xác Nhận` + Web Push, `⚡ Khớp số dư`, `POST /api/ingest/quick` & `docs/GMAIL_IMAP_SETUP.md`. |

## 3. Việc chủ dự án cần kiểm tra trên môi trường thật sau khi merge PR #8

1. Cài biến môi trường Production trên Vercel (`GMAIL_USER`, `GMAIL_APP_PASSWORD`, `CRON_SECRET`, tùy chọn `GMAIL_BANK_SENDERS`, `WEBHOOK_API_KEY`, cùng bộ biến PIN/session/VAPID/Redis) và redeploy.
2. Trong tab **Cài đặt → Tự Động Từ Gmail (IMAP) & Thông Báo**, bấm **Kiểm tra kết nối IMAP** và **Quét Gmail ngay** với hộp thư ngân hàng thật (đối chiếu miền gửi / DMARC và 4 số cuối thẻ/STK).
3. Cấu hình lịch trên **cron-job.org** gọi `POST https://supernabo.vercel.app/api/sync/gmail` mỗi 2–5 phút kèm header `Authorization: Bearer <CRON_SECRET>`.
4. Kiểm tra thực tế **Web Push** và **iOS Back-Tap Shortcut** (`POST /api/ingest/quick`) trên iPhone Safari PWA theo [docs/GMAIL_IMAP_SETUP.md](../GMAIL_IMAP_SETUP.md).
5. Lưu ý: API kiểm tra Vercel Preview trên commit `e5d928a` trả HTTP `403` từ token tích hợp GitHub, nên vui lòng xác nhận trạng thái deploy trực tiếp trên dashboard Vercel khi merge PR #8.

## Xác minh bổ sung sau kiểm thử Preview đợt 1–3

- Commit `e88f952` trên PR #8 xử lý các mã P0-1 đến P2-2. Xem bảng kiểm tra từng mã trong [CODEX_REPORT.md](CODEX_REPORT.md).
- Dữ liệu thử Chromium và HTTP tách khỏi dữ liệu gia đình. Chủ repo nghiệm thu Safari PWA trên hai iPhone và quyết định merge PR #8.
