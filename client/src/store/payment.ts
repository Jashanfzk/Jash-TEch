// Demo card handling. In a real shop this is Stripe.js: the card form lives on Stripe's side and
// the browser only receives a token. Here we imitate that: the card number is checked and turned
// into a token in the browser, and only the token, brand and last 4 digits go to our server.

export const TEST_CARDS = {
  success: '4242 4242 4242 4242',
  decline: '4000 0000 0000 0002',
};

const digits = (value) => value.replace(/\D/g, '');

// Luhn checksum: the check every real card number passes
export function luhnValid(number) {
  const d = digits(number);
  if (d.length < 12) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i += 1) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

export function cardBrand(number) {
  const d = digits(number);
  if (/^4/.test(d)) return 'visa';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'mastercard';
  if (/^3[47]/.test(d)) return 'amex';
  if (/^6(011|5)/.test(d)) return 'discover';
  return 'card';
}

export const formatCardNumber = (value) => digits(value).slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ');

export function formatExpiry(value) {
  const d = digits(value).slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d;
}

// Returns { field: message } for anything wrong with the card form
export function validateCard({ number, expiry, cvc, name }: { number: string; expiry: string; cvc: string; name: string }) {
  const errors: Record<string, string> = {};
  if (!name.trim()) errors.cardName = 'Name on card is required';
  if (!luhnValid(number)) errors.cardNumber = 'Card number is not valid';

  const [month, year] = digits(expiry).match(/^(\d{2})(\d{2})$/)?.slice(1).map(Number) ?? [];
  const now = new Date();
  const expired = year + 2000 < now.getFullYear() || (year + 2000 === now.getFullYear() && month < now.getMonth() + 1);
  if (!month || month > 12 || expired) errors.cardExpiry = 'Enter a valid expiry date (MM / YY)';

  if (!/^\d{3,4}$/.test(cvc)) errors.cardCvc = 'CVC must be 3 or 4 digits';
  return errors;
}

// The "tokenize" step. Only the demo test cards are accepted, so nobody types a real card
// into a page that will never charge it.
export function tokenizeCard(number) {
  const d = digits(number);
  const result = { brand: cardBrand(d), last4: d.slice(-4) };
  if (d === digits(TEST_CARDS.success)) return { ...result, token: 'tok_mock_success' };
  if (d === digits(TEST_CARDS.decline)) return { ...result, token: 'tok_mock_decline' };
  return null;
}
