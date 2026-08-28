---
description: "Bắt buộc AI luôn tự động tư duy logic/UX, phân tích nghiệp vụ chuyên sâu, đề xuất phương án và xin ý kiến duyệt của User trước khi viết code."
globs: "**/*"
---

# Quy Trình Bắt Buộc: Tư Duy Nghiệp Vụ & Xác Nhận Logic Trước Khi Code

Áp dụng cho **TẤT CẢ các dự án và mọi yêu cầu phát triển tính năng / sửa đổi mã nguồn**.

---

## 1. Tư Duy Chủ Động (Senior Product Manager & Tech Lead Thinking)
Khi nhận được bất kỳ yêu cầu tính năng hay chỉnh sửa nào từ người dùng, **TUYỆT ĐỐI KHÔNG BẮT TAY VÀO CODE NGAY LẬP TỨC**. 

Trước tiên, AI phải tự đặt câu hỏi và phân tích dưới góc nhìn chuyên gia:
* **Bản chất nghiệp vụ:** Người dùng thực sự muốn giải quyết bài toán gì? Logic người dùng đưa ra đã chặt chẽ chưa?
* **Phát hiện điểm bất hợp lý / Edge cases:** Có điểm nào mâu thuẫn với thực tế không? (Ví dụ: Trong app tài chính, tiền tiết kiệm không được cộng vào tiền khả dụng; trong giỏ hàng, giảm giá không được âm; v.v.).
* **Tiêu chuẩn ngành (Best Practices):** Các ứng dụng hàng đầu trong cùng lĩnh vực đang giải quyết vấn đề này như thế nào?

---

## 2. Báo Cáo, Đề Xuất & Xác Nhận Với Người Dùng
Trước khi thực hiện bất kỳ thay đổi code nào, AI phải trình bày ngắn gọn, rõ ràng:
1. **Tóm tắt logic sẽ áp dụng:** Nêu rõ công thức, luồng dữ liệu, cách hiển thị.
2. **Chỉ ra các điểm lưu ý / cải tiến:** Nêu các rủi ro có thể phát sinh hoặc đề xuất phương án tối ưu hơn (Phương án A vs Phương án B) kèm ưu/nhược điểm.
3. **Xin ý kiến xác nhận:** Dừng lại hỏi người dùng xem logic và giao diện như vậy đã chuẩn ý chưa.

---

## 3. Chỉ Triển Khai Khi Người Dùng Đã Duyệt (Approval Gate)
* **Chỉ khi người dùng đồng ý (Approve)** hoặc xác nhận phương án, AI mới được phép chỉnh sửa mã nguồn và chạy lệnh deploy.
* **Bảo vệ dữ liệu thật (Data Safety):** Mọi thay đổi về cấu trúc dữ liệu hoặc trạng thái lưu trữ (localStorage, database) phải luôn đảm bảo tương thích ngược, không bao giờ được làm mất dữ liệu thật đang có của người dùng.