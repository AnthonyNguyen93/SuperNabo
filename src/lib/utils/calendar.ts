const vietnamCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});
const dayMs = 86_400_000;

export function vietnamDate(now = new Date()): string {
  const parts = vietnamCalendar.formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value;
  return `${value('year')}-${value('month')}-${value('day')}`;
}

export function calendarDay(date: string): number {
  const days = Date.parse(date + 'T00:00:00Z') / dayMs;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(days) ||
      new Date(days * dayMs).toISOString().slice(0, 10) !== date) throw Error('Ngày không hợp lệ.');
  return days;
}

export function calendarDate(year: number, month: number, day: number): string {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, last))).toISOString().slice(0, 10);
}

export function dueCountdownLabel(days: number): string {
  if (days === 0) return 'Hôm nay đến hạn!';
  return days > 0 ? `Còn ${days} ngày` : `Quá hạn ${Math.abs(days)} ngày`;
}
