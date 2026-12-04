import { Category, Member, MemberProfile, Transaction, TransactionType, Wallet, WalletType } from '@/types';

// Danh sách thành viên mặc định
export const DEFAULT_MEMBERS: MemberProfile[] = [
  {
    id: 'HUSBAND',
    name: 'NGUYỄN THÀNH NAM',
    avatar: '👨',
    color: '#3b82f6',
    isDefault: false,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z',
  },
  {
    id: 'WIFE',
    name: 'NGUYỄN NHẬT HÀ',
    avatar: '👩',
    color: '#ec4899',
    isDefault: false,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z',
  },
  {
    id: 'FAMILY',
    name: 'Cả nhà (Chung)',
    avatar: '👨‍👩‍👧',
    color: '#10b981',
    isDefault: true,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z',
  },
];

// Các Ví mặc định ban đầu với số dư 0đ chuẩn theo yêu cầu thực tế
export const DEFAULT_CLEAN_WALLETS: Wallet[] = [
  {
    id: 'w-mb-chong',
    name: 'Tài khoản MB',
    type: WalletType.CHECKING,
    owner: Member.HUSBAND,
    balance: 0,
    currency: 'VND',
    color: '#3b82f6', // blue-500
    icon: 'Landmark',
    accountNumber: '2668',
    cardHolder: 'NGUYỄN THÀNH NAM',
    isArchived: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'w-bidv-vo',
    name: 'Tài khoản BIDV',
    type: WalletType.CHECKING,
    owner: Member.WIFE,
    balance: 0,
    currency: 'VND',
    color: '#10b981', // emerald-500
    icon: 'Building2',
    accountNumber: '7213',
    cardHolder: 'NGUYỄN NHẬT HÀ',
    isArchived: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'w-cc-mb',
    name: 'Thẻ Tín Dụng MB',
    type: WalletType.CREDIT,
    owner: Member.HUSBAND,
    balance: 0, // Dư nợ ban đầu: 0đ
    creditLimit: 50000000,
    statementDay: 10,
    dueDay: 25,
    gracePeriodDays: 45,
    currency: 'VND',
    color: '#6366f1', // indigo-500
    icon: 'CreditCard',
    accountNumber: '2831',
    cardHolder: 'NGUYỄN THÀNH NAM',
    isArchived: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'w-cc-vpbank',
    name: 'Thẻ Tín Dụng VPBank',
    type: WalletType.CREDIT,
    owner: Member.WIFE,
    balance: 0, // Dư nợ ban đầu: 0đ
    creditLimit: 30000000,
    statementDay: 20,
    dueDay: 5,
    gracePeriodDays: 45,
    currency: 'VND',
    color: '#06b6d4', // VPBank cyan
    icon: 'CreditCard',
    accountNumber: '2450',
    cardHolder: 'NGUYỄN NHẬT HÀ',
    isArchived: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'w-cash',
    name: 'Ví Tiền Mặt',
    type: WalletType.CASH,
    owner: Member.FAMILY,
    balance: 0,
    currency: 'VND',
    color: '#f59e0b', // amber-500
    icon: 'Banknote',
    cardHolder: 'Tiền mặt chi tiêu',
    isArchived: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'w-saving',
    name: 'Quỹ Tiết Kiệm Chung',
    type: WalletType.SAVINGS,
    owner: Member.FAMILY,
    balance: 0,
    currency: 'VND',
    color: '#14b8a6', // teal-500
    icon: 'PiggyBank',
    cardHolder: 'Tích lũy gia đình',
    isArchived: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

export const DEFAULT_WALLETS = DEFAULT_CLEAN_WALLETS;

// Danh mục mặc định
export const DEFAULT_CATEGORIES: Category[] = [
  // CHI TIÊU
  {
    id: 'cat-food',
    name: 'Ăn uống & Cà phê',
    icon: 'Utensils',
    color: '#ef4444', // red-500
    type: 'EXPENSE',
    isDefault: true,
    keywords: ['highlands', 'phuc long', 'coffee', 'cafe', 'ca phe', 'uong nuoc', 'com', 'pho', 'bun', 'starbucks', 'kfc', 'lotteria', 'pizza', 'haidilao', 'tea', 'tra sua', 'an sang', 'an trua', 'an toi'],
  },
  {
    id: 'cat-market',
    name: 'Đi chợ & Siêu thị',
    icon: 'ShoppingCart',
    color: '#f97316', // orange-500
    type: 'EXPENSE',
    isDefault: true,
    keywords: ['winmart', 'coopmart', 'bachhoaxanh', 'big c', 'tops market', 'lotte mart', 'aeon', 'mega market', 'cho', 'di cho', 'sieu thi', 'thit', 'rau'],
  },
  {
    id: 'cat-transport',
    name: 'Di chuyển & Xăng xe',
    icon: 'Car',
    color: '#eab308', // yellow-500
    type: 'EXPENSE',
    isDefault: true,
    keywords: ['grab', 'be', 'xanh sm', 'petrolimex', 'pv oil', 'xang', 'gui xe', 'do xang', 've cau duong', 'toll', 'taxi'],
  },
  {
    id: 'cat-bills',
    name: 'Hóa đơn & Điện nước',
    icon: 'Zap',
    color: '#3b82f6', // blue-500
    type: 'EXPENSE',
    isDefault: true,
    keywords: ['evn', 'dien luc', 'cap nuoc', 'viettel', 'vnpt', 'fpt', 'internet', 'truyen hinh', 'tien dien', 'tien nuoc', 'tien mang', 'hoa don', 'wifi', 've sinh'],
  },
  {
    id: 'cat-shopping',
    name: 'Mua sắm & Gia dụng',
    icon: 'ShoppingBag',
    color: '#8b5cf6', // violet-500
    type: 'EXPENSE',
    isDefault: true,
    keywords: ['shopee', 'lazada', 'tiki', 'tiktok shop', 'uniqlo', 'zara', 'h&m', 'decathlon', 'dien may xanh', 'cellphones', 'fpt shop', 'the gioi di dong', 'paylater', 'mua ao', 'quan ao', 'giay dep'],
  },
  {
    id: 'cat-health',
    name: 'Y tế & Sức khỏe',
    icon: 'HeartPulse',
    color: '#ec4899', // pink-500
    type: 'EXPENSE',
    isDefault: true,
    keywords: ['pharmacity', 'long chau', 'an khang', 'benh vien', 'phong kham', 'thuoc', 'kham benh', 'nha khoa', 'tiem chung'],
  },
  {
    id: 'cat-education',
    name: 'Học tập & Con cái',
    icon: 'GraduationCap',
    color: '#06b6d4', // cyan-500
    type: 'EXPENSE',
    isDefault: true,
    keywords: ['hoc phi', 'truong hoc', 'mam non', 'tieu hoc', 'tieng anh', 'sach vo', 'ta sua', 'bim sua', 'do choi'],
  },
  {
    id: 'cat-entertainment',
    name: 'Giải trí & Du lịch',
    icon: 'Film',
    color: '#14b8a6', // teal-500
    type: 'EXPENSE',
    isDefault: true,
    keywords: ['cgv', 'lotte cinema', 'bhd', 'netflix', 'spotify', 'youtube', 've may bay', 'khach san', 'resort', 'tour', 'xem phim'],
  },
  {
    id: 'cat-housing',
    name: 'Nhà ở & Tiền thuê',
    icon: 'Home',
    color: '#0e7490',
    type: 'EXPENSE',
    isDefault: true,
    keywords: ['tien nha', 'thue nha', 'phi dich vu', 'chung cu'],
  },
  {
    id: 'cat-other-exp',
    name: 'Chi tiêu khác',
    icon: 'MoreHorizontal',
    color: '#64748b', // slate-500
    type: 'EXPENSE',
    isDefault: true,
    keywords: [],
  },

  // THU NHẬP
  {
    id: 'cat-sal-hus',
    name: 'Lương Chồng',
    icon: 'Briefcase',
    color: '#10b981', // emerald-500
    type: 'INCOME',
    isDefault: true,
    keywords: ['luong thang', 'salary', 'luong', 'luong chong', 'chuyen luong', 'cty tra luong', 'cong ty cp', 'cong ty tnhh'],
  },
  {
    id: 'cat-sal-wife',
    name: 'Lương Vợ Yêu',
    icon: 'Briefcase',
    color: '#059669', // emerald-600
    type: 'INCOME',
    isDefault: true,
    keywords: ['luong vo', 'luong vo yeu', 'luong', 'luong thang', 'salary', 'chuyen luong', 'cty tra luong', 'giao duc', 'truong', 'phu cap'],
  },
  {
    id: 'cat-bonus',
    name: 'Thưởng & Làm thêm',
    icon: 'Gift',
    color: '#6366f1', // indigo-500
    type: 'INCOME',
    isDefault: true,
    keywords: ['thuong', 'tien thuong', 'lam them', 'thuong kpi', 'thuong tet', 'thuong quy', 'freelance', 'du an ngoai'],
  },
  {
    id: 'cat-invest',
    name: 'Đầu tư & Lãi suất',
    icon: 'TrendingUp',
    color: '#0284c7', // sky-600
    type: 'INCOME',
    isDefault: true,
    keywords: ['tien lai', 'lai tiet kiem', 'co tuc', 'chung khoan', 'bat dong san', 'cho thue nha'],
  },
  {
    id: 'cat-other-inc',
    name: 'Thu nhập khác',
    icon: 'Coins',
    color: '#64748b', // slate-500
    type: 'INCOME',
    isDefault: true,
    keywords: [],
  },
];

// Dữ liệu mẫu (Sample Demo Dataset)
export const DEMO_SAMPLE_TRANSACTIONS: Transaction[] = [
  {
    id: 'tx-demo-1',
    type: TransactionType.INCOME,
    amount: 32000000,
    walletId: 'w-mb-chong',
    categoryId: 'cat-sal-hus',
    member: Member.HUSBAND,
    date: '2026-08-05T09:00:00.000Z',
    note: 'Công ty ABC thanh toán lương T8',
    source: 'WEBHOOK',
    isAutoCategorized: true,
    createdAt: '2026-08-05T09:00:00.000Z',
    updatedAt: '2026-08-05T09:00:00.000Z',
  },
  {
    id: 'tx-demo-2',
    type: TransactionType.INCOME,
    amount: 26000000,
    walletId: 'w-bidv-vo',
    categoryId: 'cat-sal-wife',
    member: Member.WIFE,
    date: '2026-08-06T14:30:00.000Z',
    note: 'Tập đoàn Giáo dục chuyển lương Vợ Yêu',
    source: 'WEBHOOK',
    isAutoCategorized: true,
    createdAt: '2026-08-06T14:30:00.000Z',
    updatedAt: '2026-08-06T14:30:00.000Z',
  },
  {
    id: 'tx-demo-3',
    type: TransactionType.EXPENSE,
    amount: 1450000,
    walletId: 'w-cc-mb',
    categoryId: 'cat-shopping',
    member: Member.HUSBAND,
    date: '2026-08-08T19:20:00.000Z',
    note: 'Thanh toán tại UNIQLO VINCOM',
    source: 'WEBHOOK',
    isAutoCategorized: true,
    createdAt: '2026-08-08T19:20:00.000Z',
    updatedAt: '2026-08-08T19:20:00.000Z',
  },
  {
    id: 'tx-demo-4',
    type: TransactionType.EXPENSE,
    amount: 850000,
    walletId: 'w-cc-vpbank',
    categoryId: 'cat-market',
    member: Member.WIFE,
    date: '2026-08-10T10:15:00.000Z',
    note: 'Đi siêu thị WinMart cuối tuần',
    source: 'WEBHOOK',
    isAutoCategorized: true,
    createdAt: '2026-08-10T10:15:00.000Z',
    updatedAt: '2026-08-10T10:15:00.000Z',
  },
  {
    id: 'tx-demo-5',
    type: TransactionType.EXPENSE,
    amount: 650000,
    walletId: 'w-sp-chong',
    categoryId: 'cat-shopping',
    member: Member.HUSBAND,
    date: '2026-08-12T11:00:00.000Z',
    note: 'Mua đồ gia dụng Shopee Paylater',
    source: 'MANUAL',
    isAutoCategorized: true,
    createdAt: '2026-08-12T11:00:00.000Z',
    updatedAt: '2026-08-12T11:00:00.000Z',
  },
  {
    id: 'tx-demo-6',
    type: TransactionType.EXPENSE,
    amount: 420000,
    walletId: 'w-sp-vo',
    categoryId: 'cat-shopping',
    member: Member.WIFE,
    date: '2026-08-14T15:20:00.000Z',
    note: 'Shopee Paylater Vợ Yêu mua mỹ phẩm',
    source: 'MANUAL',
    isAutoCategorized: true,
    createdAt: '2026-08-14T15:20:00.000Z',
    updatedAt: '2026-08-14T15:20:00.000Z',
  },
  {
    id: 'tx-demo-7',
    type: TransactionType.EXPENSE,
    amount: 320000,
    walletId: 'w-cash',
    categoryId: 'cat-food',
    member: Member.FAMILY,
    date: '2026-08-15T12:00:00.000Z',
    note: 'Cả nhà ăn trưa bún chả',
    source: 'MANUAL',
    isAutoCategorized: false,
    createdAt: '2026-08-15T12:00:00.000Z',
    updatedAt: '2026-08-15T12:00:00.000Z',
  },
];
