import { formatCompactVND, formatVND } from '@/lib/utils/formatters';

export function CompactVndTick({ x, y, payload }: { x?: number; y?: number; payload?: { value: number } }) {
  if (!payload || !Number.isFinite(payload.value)) return null;
  const amount = payload.value;
  return <text x={x} y={y} dy="0.32em" textAnchor="end" fontSize={10} className="fill-slate-600 dark:fill-slate-300">
    <title>{formatVND(amount)}</title>
    {formatCompactVND(amount)}
  </text>;
}
