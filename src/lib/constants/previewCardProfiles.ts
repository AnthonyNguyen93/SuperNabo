import type { CardDraft } from '@/lib/utils/cardIntake';

// Synthetic sample cards for the isolated preview. Limits and terms are illustrative.
export const previewCardProfiles: CardDraft[] = [
  { name: 'MB JCB Platinum · Mẫu', bankId: 'MB', last4: '1001', holder: 'Hồ sơ minh họa',
    limit: 100_000_000, limitNote: 'Mẫu hạn mức chung MB. Đặt cùng nhóm với thẻ Priority Visa sau khi kích hoạt.',
    statementDay: 20, dueDay: 5, cashback: 'Có thể cấu hình quy tắc VND theo kỳ trong chi tiết thẻ.',
    autopay: 'Minh họa', annualFee: 'Minh họa' },
  { name: 'MB Priority Visa Signature · Mẫu', bankId: 'MB', last4: '1002', holder: 'Hồ sơ minh họa',
    limit: 100_000_000, limitNote: 'Mẫu hạn mức chung MB. Đặt cùng nhóm với thẻ JCB sau khi kích hoạt.',
    statementDay: 25, dueDay: 10, cashback: 'Có thể cấu hình doanh số và trần hoàn tiền trong chi tiết thẻ.',
    autopay: 'Minh họa', annualFee: 'Minh họa' },
  { name: 'VPBank S Rewards · Mẫu', bankId: 'VPBANK', last4: '1003', holder: 'Hồ sơ minh họa',
    limit: 50_000_000, limitNote: 'Hạn mức riêng minh họa.',
    statementDay: 15, dueDay: 5, cashback: 'Có thể cấu hình Shopee Xu tách riêng khỏi VND.',
    autopay: 'Minh họa', annualFee: 'Minh họa' },
];
