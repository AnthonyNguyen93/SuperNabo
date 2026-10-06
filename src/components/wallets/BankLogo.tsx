import { BankBranding } from '@/lib/constants/bankBranding';

interface BankLogoProps {
  brand: BankBranding;
}

const officialWordmarks: Partial<Record<string, string>> = {
  MB: 'https://embedded.vnisc.com.vn/Resources/images/logo_banking/MBBank.webp',
  BIDV: 'https://s-vnba-cdn.aicms.vn/vnba-media/23/8/16/bidv-logo_64dc2f79a6d0c.jpg',
  VPBANK: 'https://www.vpbank.com.vn/sites/default/files/logo.jpg',
};

export function BankLogo({ brand }: BankLogoProps) {
  const logoUrl = officialWordmarks[brand.id];

  return (
    <div className="flex h-10 w-28 items-center justify-end" title={brand.name}>
      {logoUrl ? (
        <img src={logoUrl} alt={`Logo ${brand.name}`} className="max-h-10 max-w-28 object-contain object-right" />
      ) : (
        <span className="text-xs font-black tracking-tight text-slate-600">{brand.wordmark}</span>
      )}
    </div>
  );
}
