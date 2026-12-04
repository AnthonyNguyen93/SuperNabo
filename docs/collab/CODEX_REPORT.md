ROUND: 1
STATUS: READY_FOR_AUDIT
SCOPE: Phase 1 (SuperNaBo, PIN, phân quyền API, khôi phục) + Phase 2 (phân loại, Smart Paste, modal giao dịch, hạn trả thẻ, biểu đồ, ngân sách).

CHANGED_FILES

- `README.md`
- `docs/collab/CODEX_REPORT.md`
- `docs/collab/MASTER_SPEC.md`
- `public/manifest.json`
- `public/sw.js`
- `scripts/hash-app-pin.cjs`
- `scripts/prepare-push-rotation.cjs`
- `scripts/test-push-key-rotation.cjs`
- `scripts/test-push-persistence.cjs`
- `scripts/test-round1-auth-http.cjs`
- `scripts/test-round1.cjs`
- `src/app/api/auth/session/route.ts`
- `src/app/api/notebook/[kind]/route.ts`
- `src/app/api/v1/push/route.ts`
- `src/app/api/v1/sync/route.ts`
- `src/app/api/v1/webhook/ingest/route.ts`
- `src/app/layout.tsx`
- `src/app/page.tsx`
- `src/components/dashboard/CashflowTrendChart.tsx`
- `src/components/dashboard/CreditCardWidget.tsx`
- `src/components/dashboard/SummaryCards.tsx`
- `src/components/navigation/Header.tsx`
- `src/components/navigation/PasscodeGate.tsx`
- `src/components/reports/MonthlyReportView.tsx`
- `src/components/settings/SettingsView.tsx`
- `src/components/transactions/SmartPasteModal.tsx`
- `src/components/transactions/TransactionFormModal.tsx`
- `src/components/transactions/WithdrawCashModal.tsx`
- `src/components/wallets/WalletDetailModal.tsx`
- `src/components/wallets/WalletList.tsx`
- `src/lib/constants/seedData.ts`
- `src/lib/parser/bankParser.ts`
- `src/lib/parser/smartMultiParser.ts`
- `src/lib/parser/walletMatching.ts`
- `src/lib/server/cloudDb.ts`
- `src/lib/server/passcode.ts`
- `src/lib/server/pushManager.ts`
- `src/lib/server/session.ts`
- `src/lib/sync/merger.ts`
- `src/lib/utils/autoCategorize.ts`
- `src/lib/utils/calendar.ts`
- `src/lib/utils/cashflowTrend.ts`
- `src/lib/utils/categoryDefaults.ts`
- `src/lib/utils/formatters.ts`
- `src/lib/utils/pushClient.ts`
- `src/middleware.ts`
- `src/store/useFinanceStore.ts`
- `src/types/index.ts`

VERIFICATION

- PASS `npx tsc --noEmit` và `npm run build` với sandbox tắt. Bỏ qua lint theo yêu cầu do repo chưa cài ESLint.
- PASS 11/11 tập lệnh kiểm thử có sẵn. Tập thử parser cũ in kết quả 5/5. Mock của hai tập thử Push được cập nhật theo phạm vi gia đình xác thực, giữ nguyên các kiểm tra đăng ký và lưu bền vững.
- PASS `node scripts/test-round1.cjs`. Kiểm tra từ khóa tiếng Việt, ví/chủ ví/ngày của Smart Paste, lệnh nội bộ, hạn trả quanh nửa đêm Việt Nam và tháng 2, badge xu hướng, đọc dữ liệu cũ, nhập/làm sạch/nạp mẫu/khôi phục, phiên PIN và ghi đồng thời qua Redis giả lập.
- PASS `node scripts/test-notebook-api.cjs http://127.0.0.1:3000` cho hồ sơ thẻ và sổ máy ở sandbox. Bản chụp dữ liệu thử được khôi phục sau kiểm tra.
- PASS `node scripts/test-round1-auth-http.cjs http://127.0.0.1:3015` trên bản build thường chạy với PIN, mã gia đình và khóa webhook thử nghiệm. Xác nhận phiên 30 ngày, cookie Secure/HttpOnly/SameSite=Lax, giới hạn thử PIN, chặn khác origin, chặn gia đình khác và từ chối webhook không có credential hợp lệ.
- PASS tương tác Chromium ở 390×844 và 1280×844. Kiểm tra tên app và icon, nhập giao dịch với/không có máy tính, giữ danh mục đã chọn tay, điều hướng Chuyển/Trả, ngày rút ATM, Smart Paste có sửa ngày, chấm điểm biểu đồ, danh sách ngân sách, ẩn/hiện/sao chép mã, sửa từ khóa và lưu điểm khôi phục. Không gặp lỗi hydration trong những luồng đã chạy.
- So khớp toàn bộ nội dung `MASTER_SPEC.md` với tài liệu đính kèm sau khi chuẩn hóa xuống dòng. Không thấy mã gia đình cũ trong mã chạy hoặc bundle trình duyệt.

ENV_REQUIRED

- `APP_PASSCODE_HASH` và `APP_SESSION_SECRET` là hai giá trị riêng. Cách tạo nằm trong README.
- `APP_FAMILY_CODE` phải trùng chính xác mã gia đình đang dùng để đọc đúng khóa tài chính, notebook, hồ sơ thẻ và push hiện có. Khi mã lưu trên thiết bị khác với mã máy chủ, app dừng mở khóa để tránh đồng bộ nhầm vùng dữ liệu.
- Chạy Vercel với Redis REST qua HTTPS, dùng `UPSTASH_REDIS_REST_URL` và `UPSTASH_REDIS_REST_TOKEN` hoặc alias KV/STORAGE hiện có. Redis cần cho lưu trữ và giới hạn số lần thử PIN giữa các instance.
- Chỉ khi triển khai webhook, đặt `WEBHOOK_API_KEY` mới (tối thiểu 32 ký tự). Client webhook gửi qua header. Giữ nguyên cấu hình Redis/VAPID/cron hiện có nếu tiếp tục dùng thông báo.

KNOWN_ISSUES / NOTES

- Auditor nên kiểm tra phiên PIN khi đóng/mở lại PWA trên iPhone và luồng Chuyển/Trả khi bàn phím iOS đang mở. Kiểm tra Vercel và dữ liệu thật của gia đình nằm ngoài lượt kiểm chứng cục bộ này.
- Khóa PIN xác thực giao diện và API. Dữ liệu lưu trong trình duyệt không được mã hóa bằng PIN. Điểm khôi phục chỉ lưu trên thiết bị tạo bản chụp, giữ tối đa 10 mốc. Đồng bộ thao tác ghi đè gửi dấu xóa cho các bản ghi đã có trên thiết bị. Bản ghi mới chỉ có trên thiết bị khác vẫn được giữ để tránh mất dữ liệu.
- Hạn trả từ sao kê còn phải thanh toán có thể quá hạn. Nếu thẻ chỉ có ngày trả định kỳ, app hiển thị ngày đến hạn kế tiếp vì không có ngày sao kê thực tế để biết kỳ nào còn nợ.
- Từ khóa cũ được bổ sung qua migration một lần. Hai nhóm từ khóa mặc định đặt sai được chuyển sang danh mục phù hợp. Từ khóa đã sửa qua giao diện mới được giữ qua các lần nạp lại và đồng bộ.
- Sandbox được tách khỏi dữ liệu thật. Ở Vercel Preview, hành vi sandbox vẫn áp dụng. Phase 3–5 chưa thực hiện.
