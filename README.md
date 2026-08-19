# FamilyFin PWA - Quản Lý Tài Chính Gia Đình & Thẻ Tín Dụng

Ứng dụng PWA quản lý tài chính thông minh cho 2 vợ chồng, tối ưu giao diện di động trên iPhone và đồng bộ dữ liệu thời gian thực.

---

## 🚀 Hướng Dẫn Triển Khai Lên Vercel (2 Phút)

1. Đẩy thư mục này lên tài khoản **GitHub** của bạn (hoặc kết nối trực tiếp với Vercel).
2. Đăng nhập vào [Vercel.com](https://vercel.com) -> Bấm **Add New Project** -> Chọn repository **FamilyFin**.
3. Bấm **Deploy** (Vercel sẽ tự động nhận diện Next.js và cài đặt dependencies).
4. Nhận đường link chính thức (VD: `https://familyfin.vercel.app`) và chia sẻ cho Vợ cùng dùng!

---

## 📱 Cài Đặt Lên Màn Hình Chính iPhone (Chuẩn PWA)

1. Mở link Vercel bằng trình duyệt **Safari** trên iPhone.
2. Bấm nút **Chia sẻ ⬆️** ở đáy Safari -> Chọn **"Thêm vào Màn hình chính" (Add to Home Screen)**.
3. Mở ứng dụng từ màn hình chính để trải nghiệm giao diện tràn viền chuẩn Native App.

---

## 🛠️ Công Nghệ Sử Dụng

- **Framework**: Next.js 14+ (App Router) + TypeScript + React 18
- **Styling**: Tailwind CSS + Slate Dark/Light Theme + Glassmorphism
- **Biểu đồ**: Recharts (Donut Pie Chart, Bar Chart Thu - Chi)
- **Đồng bộ**: Real-time Bi-directional Cloud Sync (`/api/v1/sync`)
- **Tự động hóa**: Webhook Ingestion API (`/api/v1/webhook/ingest`) + Smart Bank Parser
