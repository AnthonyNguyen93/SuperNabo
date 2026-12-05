export function cashflowTrend(current: number, previous: number) {
  const difference = current - previous;
  const direction = difference > 0 ? 'up' : difference < 0 ? 'down' : 'flat';
  if (previous === 0 && difference !== 0) return { difference, direction, label: 'Mới phát sinh' };
  const change = previous === 0 ? 0 : (difference / Math.abs(previous)) * 100;
  const percentage = Math.abs(change) < 0.05 ? 0 : Number(change.toFixed(1));
  if (percentage === 0) return { difference, direction: 'flat' as const, label: '0% (Đi ngang)' };
  return { difference, direction, label: `${percentage > 0 ? '+' : ''}${percentage}% (${percentage > 0 ? 'Đi lên' : 'Đi xuống'})` };
}
