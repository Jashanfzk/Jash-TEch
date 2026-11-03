// Date helpers that work in the shop's local time.
// Appointment days are plain 'YYYY-MM-DD' strings and times are 'HH:MM', so no time-zone
// conversion can shift a booking to the wrong day.
const { TIMEZONE } = require('../config/store');

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

// Today's date and the minutes since midnight, in the shop's time zone
function storeNow(now = new Date()) {
  const p = Object.fromEntries(formatter.formatToParts(now).map((part) => [part.type, part.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

// Noon UTC keeps date-only arithmetic away from midnight edge cases
const asDate = (date) => new Date(`${date}T12:00:00Z`);

function addDays(date, days) {
  const d = asDate(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const weekday = (date) => asDate(date).getUTCDay();
const toMinutes = (time) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};
const toTime = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

module.exports = { storeNow, addDays, weekday, toMinutes, toTime };
