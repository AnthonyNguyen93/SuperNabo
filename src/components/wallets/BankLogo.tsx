import { BankBranding } from '@/lib/constants/bankBranding';

interface BankLogoProps {
  brand: BankBranding;
}

export function BankLogo({ brand }: BankLogoProps) {
  return (
    <div className="flex items-center gap-2" aria-label={brand.name}>
      <span
        aria-hidden="true"
        className={`flex h-8 w-8 items-center justify-center rounded-xl text-[10px] font-black tracking-tighter text-slate-800 shadow-sm ${brand.markClassName}`}
      >
        {brand.wordmark.slice(0, 2).toUpperCase()}
      </span>
      <span className="text-sm font-black tracking-tight text-white drop-shadow-sm">{brand.wordmark}</span>
    </div>
  );
}
