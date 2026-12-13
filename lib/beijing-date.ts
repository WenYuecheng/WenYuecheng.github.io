import type { Locale } from '../data/site';

// Static HTML and hydration must use the same spelling, including Sep vs Sept.
// Extract numeric Beijing calendar fields without assuming an ICU date separator.
const calendar = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: 'numeric',
});
const months = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function beijingParts(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = Object.fromEntries(calendar.formatToParts(date).map(p => [p.type, p.value]));
  const month = Number(parts.month);
  return { year: parts.year, month, name: months[month - 1], day: Number(parts.day) };
}

export function formatBeijingDate(value: string, locale: Locale) {
  const date = beijingParts(value);
  if (!date) return '';
  const { year, month, name, day } = date;
  return locale === 'zh' ? `${year}年${month}月${day}日` : `${day} ${name.slice(0, 3)} ${year}`;
}

export function formatMonthStamp(value: string, locale: Locale) {
  const date = beijingParts(value);
  if (!date) return { key: 'undated', label: locale === 'zh' ? '未注明日期' : 'Undated' };
  const { year, month, name } = date;
  return {
    key: `${year}-${String(month).padStart(2, '0')}`,
    label: locale === 'zh' ? `${year} 年 ${month} 月` : `${name} ${year}`,
  };
}
