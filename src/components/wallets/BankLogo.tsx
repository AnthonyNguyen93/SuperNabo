import { useState } from 'react';
import { BankBranding } from '@/lib/constants/bankBranding';

interface BankLogoProps {
  brand: BankBranding;
}

export function BankLogo({ brand }: BankLogoProps) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const showImage = Boolean(brand.logoUrl) && failedUrl !== brand.logoUrl;
  const showWordmark = !showImage || brand.logoDisplay === 'mark';

  return (
    <div className="flex h-10 max-w-32 items-center justify-end gap-1.5" title={brand.name}>
      {showImage && (
        <img
          src={brand.logoUrl}
          alt={brand.logoDisplay === 'mark' ? `Biểu tượng ${brand.name}` : `Logo ${brand.name}`}
          className={brand.logoDisplay === 'mark' ? 'h-8 w-8 shrink-0 rounded object-contain' : 'max-h-10 max-w-28 object-contain object-right'}
          onError={() => setFailedUrl(brand.logoUrl)}
        />
      )}
      {showWordmark && (
        <span role={showImage ? undefined : "img"} aria-label={showImage ? undefined : `Logo ${brand.name}`} className={`rounded-lg px-2.5 py-1 text-base font-black tracking-tight ${brand.markClassName}`}>{brand.wordmark}</span>
      )}
    </div>
  );
}
