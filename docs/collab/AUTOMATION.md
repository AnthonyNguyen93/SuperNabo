# Antigravity → Codex

Antigravity cập nhật hai dòng đầu của `NEXT_TASK.md` rồi đẩy lên `codex/round-1` của PR #8.

```text
ROUND: 3
STATUS: READY_FOR_CODEX
```

Mỗi lần có vòng mới, workflow **Codex audit handoff** kiểm tra số vòng với `CODEX_REPORT.md`, chạy Codex, rồi chạy các test offline, TypeScript, build thường và build sandbox cùng các kiểm tra HTTP. Khi mọi bước đạt, một job riêng đưa bản thay đổi đã kiểm tra lên nhánh PR. Kiểm tra trạng thái trong tab **Actions** của GitHub. Một run đang làm vòng cũ sẽ bỏ qua việc push nếu nhánh đã tiến lên.

Nếu vòng đã có báo cáo cùng số hoặc cao hơn, hoặc `NEXT_TASK.md` ghi `STATUS: PROJECT_COMPLETED`, workflow dừng trước bước gọi API. Báo cáo do Codex đẩy lên không kích hoạt vòng mới.

Workflow dùng repository secret `OPENAI_API_KEY` trong **Settings → Secrets and variables → Actions**. Việc gọi API cần tài khoản OpenAI API có billing. Antigravity cần push bằng tài khoản hoặc ứng dụng GitHub có quyền phù hợp. GitHub không kích hoạt workflow cho push từ `GITHUB_TOKEN` của một workflow khác.

Nếu job báo lỗi, xem log trong **Actions**. Chỉnh và đẩy lại `NEXT_TASK.md` để thử lại vòng chưa có báo cáo. Job sửa code chạy với sandbox giới hạn và không có quyền push. Job xuất bản không chạy mã của ứng dụng. Nếu vòng cần cài dependency mới mà sandbox không có cache cần thiết, xử lý lockfile trong một phiên Builder rồi thử lại.
