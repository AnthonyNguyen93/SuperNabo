// Hiển thị nhật ký đồng bộ Gmail gọn và dễ hiểu.
// Mục Cài đặt chỉ giữ 10 log gần nhất; các lỗi lặp (cùng thư lỗi quét lại
// nhiều lần) được gộp thành 1 dòng + số lần, kèm giải thích tiếng Việt dễ hiểu.
// Các bước quét Gmail, khớp với scanStages trong GmailSettings.
export type GmailScanStage = 'connect' | 'search' | 'read' | 'save';

export interface GmailLogEntry {
  at: string;
  status: string;
  bankCode?: string;
  reason?: string;
  reportedBalance?: number;
  balanceAfter?: number;
  scanErrors?: { slot: number; stage: GmailScanStage }[];
}

export interface GroupedGmailLog {
  status: string;
  bankCode?: string;
  reason?: string;
  count: number;
  firstAt: string;
  lastAt: string;
  log: GmailLogEntry;
}

// Chỉ gộp các dòng lỗi lặp. Các dòng thành công/chờ xác nhận giữ nguyên từng
// dòng để không làm mất chi tiết số dư từng giao dịch.
const MERGEABLE = new Set(['unmatched', 'parse_error', 'sync_error']);

export function groupGmailLogs(logs: GmailLogEntry[]): GroupedGmailLog[] {
  const groups: GroupedGmailLog[] = [];
  for (const log of logs) {
    const scanKey = (log.scanErrors || []).map(error => `${error.slot}:${error.stage}`).join(',');
    const existing = MERGEABLE.has(log.status) ? groups.find(group =>
      group.status === log.status && (group.bankCode || '') === (log.bankCode || '') &&
      (group.reason || '') === (log.reason || '') &&
      (group.log.scanErrors || []).map(error => `${error.slot}:${error.stage}`).join(',') === scanKey) : undefined;
    if (existing) {
      existing.count += 1;
      if (log.at < existing.firstAt) existing.firstAt = log.at;
      if (log.at > existing.lastAt) existing.lastAt = log.at;
    } else {
      groups.push({ status: log.status, bankCode: log.bankCode, reason: log.reason,
        count: 1, firstAt: log.at, lastAt: log.at, log });
    }
  }
  return groups;
}

// Ghi một dòng log mới vào đầu danh sách (giữ tối đa 10 dòng). Một lỗi lặp
// (cùng trạng thái, ngân hàng, lý do, bước lỗi) mà dòng mới nhất đã ghi rồi
// thì chỉ cập nhật thời gian của dòng đó, không thêm dòng mới — cron quét mỗi
// phút không còn làm ngập 10 dòng log bằng cùng một lỗi. Chỉ áp dụng cho các
// lỗi lặp được gộp ở giao diện (MERGEABLE); các dòng thành công/chờ xác nhận
// giữ nguyên từng dòng để không mất chi tiết từng giao dịch.
export function appendGmailLog<T extends GmailLogEntry>(logs: T[], log: T): T[] {
  const first = logs[0];
  if (first && MERGEABLE.has(log.status) && sameLogLine(first, log)) return [log, ...logs.slice(1)];
  return [log, ...logs].slice(0, 10);
}

function sameLogLine(a: GmailLogEntry, b: GmailLogEntry): boolean {
  const scanKey = (log: GmailLogEntry) => (log.scanErrors || []).map(error => `${error.slot}:${error.stage}`).join(',');
  return a.status === b.status && (a.bankCode || '') === (b.bankCode || '') &&
    (a.reason || '') === (b.reason || '') && scanKey(a) === scanKey(b);
}

// Giải thích lỗi bằng tiếng Việt dễ hiểu, thay cho nhãn kỹ thuật.
export function explainGmailLogStatus(status: string): string {
  switch (status) {
    case 'success':
      return 'Đã lưu giao dịch mới từ thư ngân hàng.';
    case 'pending':
      return 'Thư đã đọc, đang chờ xác nhận trong Hộp Chờ.';
    case 'duplicate':
      return 'Thư này đã lưu trước đó nên bỏ qua, không tạo giao dịch trùng.';
    case 'scan_complete':
      return 'Đã quét xong.';
    case 'unmatched':
      return 'Thư đọc được nhưng không khớp ví/thẻ nào trong app nên chưa lưu giao dịch. Kiểm tra 4 số cuối tài khoản/thẻ trong thư và ví đã tạo trong app.';
    case 'parse_error':
      return 'Không đọc được số tiền hoặc tài khoản trong thư nên chưa lưu giao dịch.';
    case 'sync_error':
      return 'Lỗi khi quét Gmail (mất mạng hoặc Gmail chưa cho kết nối). Thử quét lại sau.';
    default:
      return 'Chưa rõ kết quả quét thư này.';
  }
}
