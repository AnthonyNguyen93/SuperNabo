import { useState } from 'react';
import { BankBranding } from '@/lib/constants/bankBranding';

interface BankLogoProps {
  brand: BankBranding;
}

export function BankLogo({ brand }: BankLogoProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(brand.logoUrl) && !imageFailed;
  const showWordmark = !showImage || brand.logoDisplay === 'mark';

  return (
    <div className="flex h-10 max-w-32 items-center justify-end gap-1.5" title={brand.name}>
      {showImage && (
        <img
          src={brand.logoUrl}
          alt={brand.logoDisplay === 'mark' ? `Biểu tượng ${brand.name}` : `Logo ${brand.name}`}
          className={brand.logoDisplay === 'mark' ? 'h-8 w-8 shrink-0 rounded object-contain' : 'max-h-10 max-w-28 object-contain object-right'}
          onError={() => setImageFailed(true)}
        />
      )}
      {showWordmark && (
        <span className="text-xs font-black tracking-tight text-slate-600">{brand.wordmark}</span>
      )}
    </div>
  );
}
