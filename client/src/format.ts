const currency = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });

// Products store dollars (89.99); orders and quotes use integer cents (8999)
export const money = (dollars) => currency.format(Number(dollars ?? 0));
export const cents = (amount) => currency.format((amount ?? 0) / 100);

export const formatDate = (value) => new Date(value).toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' });
export const formatDateTime = (value) => new Date(value).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' });

// Repair appointments use shop-local 'YYYY-MM-DD' + 'HH:MM' strings; format them without time-zone shifts
const asDay = (date) => new Date(`${date}T12:00:00Z`);
export const formatDay = (date: string, options: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  asDay(date).toLocaleDateString('en-CA', { ...options, timeZone: 'UTC' });
export function formatTime(time) {
  const [h, m] = time.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}
export const formatSlot = ({ date, time }) => `${formatDay(date, { weekday: 'long', month: 'long', day: 'numeric' })} at ${formatTime(time)}`;
