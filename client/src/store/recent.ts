// Remembers the orders and repair bookings made in this browser, so the Track page can list
// them without the customer having to find their number again. Stored only on this device.
const KEY = 'jashtech.recent';
const MAX = 6;

export function loadRecent() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

// entry: { kind: 'order' | 'repair', number, email, label }
export function saveRecent(entry) {
  try {
    const others = loadRecent().filter((r) => r.number !== entry.number);
    localStorage.setItem(KEY, JSON.stringify([{ ...entry, savedAt: new Date().toISOString() }, ...others].slice(0, MAX)));
  } catch {
    // Storage blocked (private mode): tracking still works by typing the number
  }
}

export function forgetRecent(number) {
  try {
    localStorage.setItem(KEY, JSON.stringify(loadRecent().filter((r) => r.number !== number)));
  } catch {
    // ignore
  }
}

// Booking numbers start with RB-, order numbers with JT-
export const kindOf = (number) => (number.trim().toUpperCase().startsWith('RB-') ? 'repair' : 'order');
