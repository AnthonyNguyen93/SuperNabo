import { Wallet, WalletType } from '@/types';

export type BankId =
  | 'MB'
  | 'BIDV'
  | 'VIETINBANK'
  | 'VIETCOMBANK'
  | 'VPBANK'
  | 'TECHCOMBANK'
  | 'ACB'
  | 'TPBANK'
  | 'SACOMBANK'
  | 'VIB'
  | 'HDBANK'
  | 'MSB'
  | 'OCB'
  | 'SHB'
  | 'SEABANK'
  | 'HSBC'
  | 'OTHER';

export interface BankBranding {
  id: BankId;
  name: string;
  wordmark: string;
  aliases: string[];
  background: string;
  border: string;
  shadow: string;
  markClassName: string;
  logoUrl?: string;
  logoDisplay?: 'full' | 'mark';
}

const BANK_LOGOS: Partial<Record<BankId, { url: string; display?: 'full' | 'mark' }>> = {
  MB: { url: 'https://embedded.vnisc.com.vn/Resources/images/logo_banking/MBBank.webp' },
  BIDV: { url: 'https://s-vnba-cdn.aicms.vn/vnba-media/23/8/16/bidv-logo_64dc2f79a6d0c.jpg' },
  VIETINBANK: { url: 'https://logo.clearbit.com/vietinbank.vn?size=128', display: 'mark' },
  VIETCOMBANK: { url: 'https://logo.clearbit.com/vietcombank.com.vn?size=128', display: 'mark' },
  VPBANK: { url: '/banks/vpbank.jpg' },
  TECHCOMBANK: { url: 'https://logo.clearbit.com/techcombank.com?size=128', display: 'mark' },
  ACB: { url: 'https://logo.clearbit.com/acb.com.vn?size=128', display: 'mark' },
  TPBANK: { url: 'https://logo.clearbit.com/tpbank.com.vn?size=128', display: 'mark' },
  SACOMBANK: { url: 'https://logo.clearbit.com/sacombank.com.vn?size=128', display: 'mark' },
  VIB: { url: 'https://logo.clearbit.com/vib.com.vn?size=128', display: 'mark' },
  HDBANK: { url: 'https://logo.clearbit.com/hdbank.com.vn?size=128', display: 'mark' },
  MSB: { url: 'https://logo.clearbit.com/msb.com.vn?size=128', display: 'mark' },
  OCB: { url: 'https://logo.clearbit.com/ocb.com.vn?size=128', display: 'mark' },
  SHB: { url: 'https://logo.clearbit.com/shb.com.vn?size=128', display: 'mark' },
  SEABANK: { url: 'https://logo.clearbit.com/seabank.com.vn?size=128', display: 'mark' },
  HSBC: { url: 'https://www.hsbc.com/-/files/hsbc/header/hsbc-logo-200x25.svg' },
};

const brand = (
  id: BankId,
  name: string,
  wordmark: string,
  aliases: string[],
  background: string,
  border: string,
  shadow: string,
  markClassName: string
): BankBranding => ({
  id,
  name,
  wordmark,
  aliases,
  background,
  border,
  shadow,
  markClassName,
  logoUrl: BANK_LOGOS[id]?.url,
  logoDisplay: BANK_LOGOS[id]?.display || 'full',
});

export const BANK_BRANDINGS: Record<BankId, BankBranding> = {
  MB: brand('MB', 'MB Bank', 'MB', ['mb bank', 'mbbank', 'ngan hang mb', 'ngân hàng mb', 'mb'], 'linear-gradient(135deg, #c8102e 0%, #ef233c 48%, #780018 100%)', 'rgba(255, 210, 216, .42)', '0 20px 40px -10px rgba(200, 16, 46, .42)', 'bg-white text-[#c8102e]'),
  BIDV: brand('BIDV', 'BIDV', 'BIDV', ['bidv', 'dau tu va phat trien', 'đầu tư và phát triển'], 'linear-gradient(135deg, #003f8f 0%, #0759b8 52%, #00275b 100%)', 'rgba(191, 219, 254, .45)', '0 20px 40px -10px rgba(0, 63, 143, .45)', 'bg-white text-[#003f8f]'),
  VIETINBANK: brand('VIETINBANK', 'VietinBank', 'VietinBank', ['vietinbank', 'vietin bank', 'cong thuong', 'công thương'], 'linear-gradient(135deg, #0066b3 0%, #1599d6 52%, #004f92 100%)', 'rgba(186, 230, 253, .5)', '0 20px 40px -10px rgba(0, 102, 179, .42)', 'bg-white text-[#0066b3]'),
  VIETCOMBANK: brand('VIETCOMBANK', 'Vietcombank', 'Vietcombank', ['vietcombank', 'vietcom bank', 'vcb'], 'linear-gradient(135deg, #006b54 0%, #00a884 50%, #004838 100%)', 'rgba(167, 243, 208, .42)', '0 20px 40px -10px rgba(0, 107, 84, .42)', 'bg-white text-[#006b54]'),
  VPBANK: brand('VPBANK', 'VPBank', 'VPBank', ['vpbank', 'vp bank'], 'linear-gradient(135deg, #165d35 0%, #7ab51d 52%, #104827 100%)', 'rgba(217, 249, 157, .45)', '0 20px 40px -10px rgba(22, 93, 53, .4)', 'bg-white text-[#165d35]'),
  TECHCOMBANK: brand('TECHCOMBANK', 'Techcombank', 'Techcombank', ['techcombank', 'techcom bank', 'tcb'], 'linear-gradient(135deg, #b51022 0%, #ed1c24 50%, #750915 100%)', 'rgba(254, 202, 202, .44)', '0 20px 40px -10px rgba(181, 16, 34, .42)', 'bg-white text-[#b51022]'),
  ACB: brand('ACB', 'ACB', 'ACB', ['acb', 'a chau', 'á châu'], 'linear-gradient(135deg, #0066b3 0%, #1683cf 50%, #004b8a 100%)', 'rgba(191, 219, 254, .46)', '0 20px 40px -10px rgba(0, 102, 179, .4)', 'bg-white text-[#0066b3]'),
  TPBANK: brand('TPBANK', 'TPBank', 'TPBank', ['tpbank', 'tp bank', 'tien phong', 'tiên phong'], 'linear-gradient(135deg, #4a197d 0%, #7d2aaf 50%, #301050 100%)', 'rgba(233, 213, 255, .45)', '0 20px 40px -10px rgba(74, 25, 125, .42)', 'bg-white text-[#4a197d]'),
  SACOMBANK: brand('SACOMBANK', 'Sacombank', 'Sacombank', ['sacombank', 'sacom bank'], 'linear-gradient(135deg, #0054a6 0%, #0092d1 50%, #003a76 100%)', 'rgba(186, 230, 253, .46)', '0 20px 40px -10px rgba(0, 84, 166, .42)', 'bg-white text-[#0054a6]'),
  VIB: brand('VIB', 'VIB', 'VIB', ['vib', 'viet nam quoc te', 'việt nam quốc tế'], 'linear-gradient(135deg, #073b87 0%, #155ab8 48%, #06265b 100%)', 'rgba(191, 219, 254, .45)', '0 20px 40px -10px rgba(7, 59, 135, .42)', 'bg-white text-[#073b87]'),
  HDBANK: brand('HDBANK', 'HDBank', 'HDBank', ['hdbank', 'hd bank'], 'linear-gradient(135deg, #c8162f 0%, #ee2435 48%, #8e0d20 100%)', 'rgba(254, 202, 202, .44)', '0 20px 40px -10px rgba(200, 22, 47, .42)', 'bg-white text-[#c8162f]'),
  MSB: brand('MSB', 'MSB', 'MSB', ['msb', 'maritime bank', 'hang hai', 'hàng hải'], 'linear-gradient(135deg, #003d79 0%, #0c70b8 52%, #00264c 100%)', 'rgba(191, 219, 254, .45)', '0 20px 40px -10px rgba(0, 61, 121, .42)', 'bg-white text-[#003d79]'),
  OCB: brand('OCB', 'OCB', 'OCB', ['ocb', 'phuong dong', 'phương đông'], 'linear-gradient(135deg, #008f4f 0%, #1bb46a 50%, #00633a 100%)', 'rgba(167, 243, 208, .45)', '0 20px 40px -10px rgba(0, 143, 79, .4)', 'bg-white text-[#008f4f]'),
  SHB: brand('SHB', 'SHB', 'SHB', ['shb', 'sai gon ha noi', 'sài gòn hà nội'], 'linear-gradient(135deg, #ed6c00 0%, #f7a000 50%, #b34700 100%)', 'rgba(254, 215, 170, .47)', '0 20px 40px -10px rgba(237, 108, 0, .42)', 'bg-white text-[#b34700]'),
  SEABANK: brand('SEABANK', 'SeABank', 'SeABank', ['seabank', 'sea bank', 'dong nam a', 'đông nam á'], 'linear-gradient(135deg, #d2163f 0%, #ea3b61 50%, #8f0926 100%)', 'rgba(254, 205, 211, .46)', '0 20px 40px -10px rgba(210, 22, 63, .4)', 'bg-white text-[#b00d31]'),
  HSBC: brand('HSBC', 'HSBC', 'HSBC', ['hsbc', 'hong kong and shanghai', 'ngan hang hsbc', 'ngân hàng hsbc'], 'linear-gradient(135deg, #db0011 0%, #ef233c 48%, #8b000c 100%)', 'rgba(254, 202, 202, .44)', '0 20px 40px -10px rgba(219, 0, 17, .38)', 'bg-white text-[#db0011]'),
  OTHER: brand('OTHER', 'Ngân hàng khác', 'BANK', [], 'linear-gradient(135deg, #334155 0%, #64748b 50%, #1e293b 100%)', 'rgba(226, 232, 240, .35)', '0 20px 40px -10px rgba(30, 41, 59, .35)', 'bg-white text-slate-700'),
};

export const BANK_OPTIONS = Object.values(BANK_BRANDINGS);

function bankText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();
}

function bankFromName(value?: string) {
  const name = ` ${bankText(value || '')} `;
  return BANK_OPTIONS.filter(brand => brand.id !== 'OTHER')
    .flatMap(brand => brand.aliases.map(alias => ({ brand, alias: bankText(alias) })))
    .sort((a, b) => b.alias.length - a.alias.length)
    .find(({ alias }) => name.includes(` ${alias} `))?.brand;
}

function bankFromId(value?: string) {
  const id = value?.trim().toUpperCase();
  if (id === 'VPB') return BANK_BRANDINGS.VPBANK;
  if (id && Object.hasOwn(BANK_BRANDINGS, id)) return BANK_BRANDINGS[id as BankId];
  return bankFromName(value);
}

export function getBankBranding(bankId?: string, walletName?: string): BankBranding {
  const explicit = bankFromId(bankId);
  const named = bankFromName(walletName);
  // The old VPBank card was stored with a BIDV bank ID. Prefer its real name.
  if (named?.id === 'VPBANK' && explicit?.id === 'BIDV') return named;
  return explicit && explicit.id !== 'OTHER' ? explicit : named || BANK_BRANDINGS.OTHER;
}

export function getWalletBranding(wallet: Wallet): BankBranding | null {
  if (wallet.type === WalletType.CASH || wallet.type === WalletType.SAVINGS) return null;
  if (wallet.type === WalletType.CREDIT) {
    const last4 = wallet.accountNumber?.replace(/\D/g, '').slice(-4);
    const named = bankFromName(wallet.name);
    const explicit = bankFromId(wallet.bankId);
    const legacy2450 = (last4 === '2450' || wallet.id === '2450') &&
      (!explicit || explicit.id === 'OTHER' || explicit.id === 'BIDV') &&
      (!named || wallet.id === 'w-cc-bidv');
    if (wallet.id === 'w-cc-vpbank' || legacy2450) return BANK_BRANDINGS.VPBANK;
  }
  return getBankBranding(wallet.bankId, wallet.name);
}
