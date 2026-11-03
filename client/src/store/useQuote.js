import { useEffect, useState } from 'react';
import { request } from '../api';

// Asks the server to price the cart (real prices, stock, tax, delivery).
// Re-runs whenever the cart or the fulfillment method changes.
export function useQuote(payload, fulfillmentMethod = 'pickup') {
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState('');
  const key = JSON.stringify(payload);

  useEffect(() => {
    if (!payload.length) {
      setQuote(null);
      return undefined;
    }
    let cancelled = false;
    request('/store/quote', { method: 'POST', body: { items: payload, fulfillmentMethod } })
      .then((data) => { if (!cancelled) { setQuote(data); setError(''); } })
      .catch((err) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
    // `key` stands in for `payload`, which is a new array on every render
  }, [key, fulfillmentMethod]);

  const problems = Object.fromEntries((quote?.problems ?? []).map((p) => [p.productId, p]));
  return { quote, error, problems };
}
