export enum WalletType {
  CHECKING = 'CHECKING',       // Tài khoản thanh toán (MB, BIDV)
  CREDIT = 'CREDIT',           // Thẻ tín dụng (MB, BIDV Credit)
  CASH = 'CASH',               // Tiền mặt
  SAVINGS = 'SAVINGS'          // Quỹ tiết kiệm
}

export enum TransactionType {
  EXPENSE = 'EXPENSE',         // Chi tiêu
  INCOME = 'INCOME',           // Thu nhập
  TRANSFER = 'TRANSFER'        // Chuyển khoản / Trả nợ thẻ tín dụng
}

export enum Member {
  HUSBAND = 'HUSBAND',         // Chồng
  WIFE = 'WIFE',               // Vợ
  FAMILY = 'FAMILY'            // Cả hai / Gia đình / Nhóm
}

export interface MemberProfile {
  id: string;
  name: string;
  avatar: string;              // Emoji hoặc Icon (VD: '👨', '👩', '🧑', '👨‍👩‍👧', '💼')
  color: string;               // Mã màu Hex (VD: '#3b82f6')
  isDefault?: boolean;         // Thành viên mặc định cho giao dịch chung
  createdAt?: string;
  updatedAt?: string;
}

export type FlowType = 'FAMILY' | 'RESALE' | 'INTERNAL';
export type CashbackTag = 'shopee' | 'tiktok' | 'dining' | 'supermarket' | 'online' | 'all';
export type AutoDebitMode = 'NONE' | 'MINIMUM' | 'FULL';
export interface CashbackRule {
  rewardUnit: 'VND' | 'SHOPEE_XU';
  minCycleSpend: number;
  ratePercent: number;
  capAmount: number;
  capPeriod: 'STATEMENT_CYCLE' | 'CALENDAR_MONTH';
  applicableTags: CashbackTag[];
}

export interface Wallet {
  id: string;
  name: string;
  type: WalletType;
  owner?: string | Member;     // ID của Thành viên sở hữu ví
  balance: number;             // Số dư hiện tại (Với thẻ tín dụng là số âm hoặc 0)
  initialBalance?: number;      // Số dư ban đầu (Dùng để tính toán đồng bộ nhất quán 100%)
  currency: string;            // Default: 'VND'
  color: string;
  icon: string;
  // Metadata hiển thị tuỳ chọn. Không tham gia vào tính số dư hoặc giao dịch.
  bankId?: string;
  accountNumber?: string;      // Số tài khoản hoặc 4 số cuối thẻ
  cardHolder?: string;         // Họ tên chủ tài khoản / chủ thẻ (VD: NGUYỄN THÀNH NAM)
  
  // Thuộc tính riêng cho Thẻ tín dụng
  creditLimit?: number;        // Hạn mức thẻ (VD: 50.000.000đ)
  statementDay?: number;       // Ngày chốt sao kê (1 - 31)
  dueDay?: number;             // Ngày đến hạn trả nợ (1 - 31)
  gracePeriodDays?: number;    // Thời gian miễn lãi (45 hoặc 55 ngày)
  creditDetails?: {
    profileId?: string;
    sharedLimitGroupId?: string;
    sharedLimitAmount?: number;
    autoDebitMode?: AutoDebitMode;
    annualFeeWaiverTarget?: number;
    annualFeeMilestoneDate?: string;
    annualFeeNote?: string;
    cashbackRules?: CashbackRule[];
    statementBalance?: number;
    unbilledBalance?: number;
    remindersEnabled?: boolean;
    reviewScheduleEnabled?: boolean;
    statement?: {
      period: string;
      dueDate: string;
      amount: number;
      paid: number;
      // Only payments linked to this statement. Earlier manual payments stay in openingPaid.
      paymentLog?: { period: string; openingPaid: number; payments: { txId: string; amount: number }[] };
    };
    cashbackTerms?: string;
    sharedLimitNote?: string;
    autopayNote?: string;
  }; // Metadata nhập tay; không tham gia tính số dư hoặc tạo giao dịch.
  
  // Portion already included in a cash/bank balance and earmarked for someone else's card.
  cardPaymentReserve?: number;
  // When enabled, the entire positive balance is held for the household's card payments.
  reserveForCardPayments?: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  type: 'EXPENSE' | 'INCOME';
  color: string;
  isDefault: boolean;
  monthlyBudget?: number;      // Hạn mức ngân sách hàng tháng (VND)
  updatedAt?: string;
  keywordVersion?: number;
  keywords?: string[];         // Dùng cho Engine tự động phân loại
}

export interface Transaction {
  id: string;
  type: TransactionType;
  flowType?: FlowType;
  triageStatus?: 'CONFIRMED' | 'PENDING_TRIAGE';
  externalId?: string;
  cashbackTags?: CashbackTag[];
  phoneTradeId?: string;
  phoneTradeRole?: 'purchase' | 'sale' | 'profit';
  amount: number;
  walletId?: string;           // Ví nguồn / Ví phát sinh (tuỳ chọn nếu là giao dịch thường / tiền mặt)
  toWalletId?: string;         // Ví đích (chỉ dùng cho TRANSFER / Trả nợ thẻ)
  categoryId?: string;         // Danh mục (Bắt buộc cho EXPENSE, INCOME)
  member?: string | Member;    // ID người phát sinh (Chồng / Vợ / Bạn bè / Gia đình)
  date: string;                // ISO 8601 (YYYY-MM-DDTHH:mm:ss)
  note?: string;               // Ghi chú chi tiết
  
  // Mở rộng tự động hóa
  source: 'MANUAL' | 'WEBHOOK' | 'PARSER_EMAIL' | 'PARSER_SMS' | 'PARSER_MULTI';
  rawMessage?: string;         // Lưu lại nội dung SMS / email gốc
  isAutoCategorized?: boolean; // Đánh dấu nếu được parser tự động gán

  // Quỹ tiết kiệm chung (tiền khái niệm, nằm lẫn trong VIB / Siêu lãi MB):
  // - fundFlow 'IN': tiền vào quỹ (thu nhập gắn "Cho vào Quỹ", hoặc giao dịch
  //   "Nạp vào Quỹ tiết kiệm chung"). fundFlow 'OUT': tiền ra khỏi quỹ (chi
  //   tiêu gắn "Rút từ Quỹ", hoặc giao dịch "Rút từ Quỹ tiết kiệm chung").
  //   Số quỹ = 5.000.000đ ban đầu + tổng IN − tổng OUT (xem commonSavingsFund).
  // - fundOnly: giao dịch chỉ đổi số quỹ, không chạm số dư ví (nạp/rút quỹ
  //   thuần túy — tiền đã nằm trong tài khoản, chỉ đổi cách phân bổ). Bắt buộc
  //   kèm fundFlow; recalculateWalletBalances bỏ qua các giao dịch này.
  fundFlow?: 'IN' | 'OUT';
  fundOnly?: boolean;

  createdAt: string;
  updatedAt: string;
}

export interface MonthlyFinancialSummary {
  year: number;
  month: number;               // 1 - 12
  totalIncome: number;         // Tổng thu nhập
  totalExpense: number;        // Tổng chi tiêu thực tế (Không tính trả nợ thẻ)
  savingsContributions?: number;
  netSavings: number;          // Tiết kiệm ròng = Thu nhập - Chi tiêu
  savingsRate: number;         // Tỷ lệ tiết kiệm (%)
  creditCardDebt: number;      // Tổng dư nợ thẻ tín dụng hiện tại
  cashExpense?: number;        // Chi tiêu tiền túi thực tế (Tiền mặt & TK)
  creditExpense?: number;      // Chi tiêu thẻ tín dụng (Dư nợ chờ trả kỳ sau)
  cashFlowNet?: number;        // Dòng tiền thực = Thu nhập - Chi tiêu tiền túi
  memberExpenses: Record<string, number>; // memberId -> tổng chi tiêu trong tháng
  memberIncomes: Record<string, number>;  // memberId -> tổng thu nhập trong tháng
  
  // Hỗ trợ tương thích ngược
  husbandIncome?: number;
  wifeIncome?: number;
  otherIncome?: number;
  husbandExpense?: number;
  wifeExpense?: number;
  familyExpense?: number;
}

export interface ParsedBankResult {
  bank: 'MB' | 'BIDV' | 'VPBANK' | 'SHOPEE' | 'UNKNOWN';
  type: TransactionType;
  amount: number;
  walletId?: string;
  toWalletId?: string;
  categoryId?: string;
  categoryName?: string;
  member?: string | Member;
  date?: string;
  note?: string;
  merchant?: string;
  accountOrCard?: string;
  confidence: number;          // 0.0 -> 1.0
  raw: string;
}

export interface CreditCardStatementInfo {
  walletId: string;
  walletName: string;
  owner?: string | Member;
  creditLimit: number;
  currentDebt: number;         // Số dương biểu thị số nợ cần trả
  statementRemaining: number;  // Còn phải trả theo sao kê, 0 nếu không có/không còn
  hasAmountOwed: boolean;      // Còn khoản phải trả (dư nợ app hoặc sao kê), dùng để quyết định có báo hạn trả hay không
  availableLimit: number;      // Hạn mức còn lại
  statementDay: number;
  dueDay: number;
  daysUntilDue: number;        // Số ngày còn lại đến hạn thanh toán
  daysUntilStatement: number;  // Số ngày còn lại đến ngày chốt sao kê
  isUrgent: boolean;           // Cảnh báo nếu <= 3 ngày đến hạn
  dueDateFormatted: string;    // Ngày đến hạn hiển thị
  statementDateFormatted: string;
}

