# SuperNaBo

PWA quản lý tài chính gia đình, dùng Next.js và TypeScript. Có thể thêm vào Màn hình chính từ menu Chia sẻ trong Safari trên iPhone.

## Phát triển

```sh
npm ci --ignore-scripts
DATA_SANDBOX=true NEXT_TELEMETRY_DISABLED=1 npm run dev -- --port 3000
```

Sandbox dùng khóa lưu riêng trên thiết bị, chặn API tài chính, push, webhook và cron. API hồ sơ thẻ và sổ máy chỉ nhận mã `PREVIEW-NOTEBOOK` và dùng dữ liệu thử nghiệm trong bộ nhớ.

## Thiết lập trên Vercel

- Để mở SuperNaBo trực tiếp, thêm `APP_ACCESS_MODE=open` cho Production. Bất kỳ ai truy cập được tên miền đều có thể xem và sửa sổ đã cấu hình. Trong chế độ này, giữ `APP_FAMILY_CODE` và Redis/KV hiện tại để đồng bộ sổ. Hai biến PIN bên dưới có thể để trống.
- `APP_PASSCODE_HASH` là hash scrypt của PIN 4–6 chữ số. Để tạo hash mà PIN không hiện trên màn hình hoặc nằm trong lịch sử lệnh, chạy trong Bash rồi dán giá trị **hash** vào Vercel.
  ```bash
  read -rsp 'PIN SuperNaBo: ' supernabo_pin
  printf '\n'
  printf '%s' "$supernabo_pin" | node scripts/hash-app-pin.cjs
  unset supernabo_pin
  ```
- `APP_SESSION_SECRET` là khóa ngẫu nhiên tối thiểu 32 ký tự. Tạo bằng `openssl rand -hex 32`. Đổi khóa hoặc hash PIN sẽ hết hạn các phiên hiện tại.
- `APP_FAMILY_CODE` phải trùng chính xác với mã đồng bộ đang dùng. Mã này định vị các bản ghi tài chính, hồ sơ thẻ, sổ máy và Web Push đã có. Đổi trực tiếp sang mã mới sẽ trỏ sang vùng lưu trữ khác.
- Tiếp tục dùng `UPSTASH_REDIS_REST_URL` (HTTPS) và `UPSTASH_REDIS_REST_TOKEN`, hoặc các biến KV/STORAGE tương đương đã cấu hình. Redis lưu dữ liệu và giới hạn thử PIN giữa các máy chủ. Nếu Redis gặp sự cố, đăng nhập mới sẽ tạm dừng.
- Nếu dùng webhook hiện có, đặt `WEBHOOK_API_KEY` mới có ít nhất 32 ký tự. Gửi qua `Authorization: Bearer …` hoặc `x-api-key`. Giữ cấu hình VAPID và cron hiện tại nếu đang dùng thông báo.

Khi dùng chế độ PIN, phiên có thời hạn 30 ngày. Dữ liệu đã lưu trên thiết bị dùng cơ chế lưu cục bộ của trình duyệt. Điểm khôi phục thuộc thiết bị tạo bản chụp. Xuất JSON để có thêm bản sao lưu trên thiết bị khác.

Xem checklist kiểm tra và bàn giao ở [docs/collab/CODEX_REPORT.md](docs/collab/CODEX_REPORT.md).
