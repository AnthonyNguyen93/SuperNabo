import type { Wallet } from '@/types';
import { formatVND } from '@/lib/utils/formatters';

export function NegativeBalanceConfirmation({ wallets, checked, onChange }: {
  wallets: Wallet[];
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  if (!wallets.length) return null;
  return <label className="flex items-start gap-2 rounded-xl bg-amber-100 p-3 text-sm font-semibold text-amber-950 sm:col-span-2">
    <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
    <span>Tôi xác nhận số dư sẽ âm sau khi lưu · {wallets.map(wallet => `${wallet.name} ${formatVND(wallet.balance)}`).join(', ')}</span>
  </label>;
}
