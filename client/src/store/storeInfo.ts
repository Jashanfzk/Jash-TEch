// Shop details shown to customers (pickup address, hours, contact)
export const STORE = {
  name: 'JashTech',
  tagline: 'Gadgets, accessories & expert repairs',
  address: '123 Example Ave, Toronto, ON',
  phone: '(416) 555-0142',
  email: 'hello@jashtech.example',
  // Opening hours by day of the week (0 = Sunday), in 24-hour time
  schedule: {
    0: [12, 17],
    1: [10, 20],
    2: [10, 20],
    3: [10, 20],
    4: [10, 20],
    5: [10, 20],
    6: [10, 18],
  },
  // How the hours are grouped in the footer
  hourGroups: [['Mon–Fri', 1], ['Saturday', 6], ['Sunday', 0]],
};

const hour12 = (h) => `${((h + 11) % 12) + 1}${h < 12 ? 'am' : 'pm'}`;
export const formatHours = ([open, close]) => `${hour12(open)} – ${hour12(close)}`;

// Today's hours and whether the shop is open right now (uses the visitor's clock)
export function todayStatus(now = new Date()) {
  const hours = STORE.schedule[now.getDay()];
  const time = now.getHours() + now.getMinutes() / 60;
  return { hours, label: formatHours(hours), open: time >= hours[0] && time < hours[1] };
}

// Mirrors the server's rules (src/config/store.js). The server's numbers are always the ones charged.
export const MAX_QUANTITY = 10;
export const DELIVERY_FEE_CENTS = 999;
