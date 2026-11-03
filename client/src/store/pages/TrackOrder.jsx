import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { request } from '../../api';
import { formatDate } from '../../format';
import { forgetRecent, kindOf, loadRecent } from '../recent';
import OrderDetails from '../components/OrderDetails';
import RepairDetails from '../components/RepairDetails';

// Track an online order (JT-...) or a repair booking (RB-...) with its number + email.
// Orders and bookings made in this browser are listed so they can be opened in one click.
export default function TrackOrder() {
  const [params] = useSearchParams();
  const [recent, setRecent] = useState(loadRecent);
  const prefilled = params.get('number') ?? params.get('order') ?? '';
  const [form, setForm] = useState({ number: prefilled, email: recent.find((r) => r.number === prefilled)?.email ?? '' });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const lookup = useCallback(async (number, email) => {
    setError('');
    setResult(null);
    setLoading(true);
    const clean = number.trim().toUpperCase();
    const kind = kindOf(clean);
    try {
      const path = kind === 'repair' ? 'repairs' : 'orders';
      const data = await request(`/store/${path}/${encodeURIComponent(clean)}?email=${encodeURIComponent(email.trim())}`);
      setResult({ kind, data });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Arriving with a number we already know (e.g. from a confirmation link): look it up straight away
  useEffect(() => {
    if (form.number && form.email) lookup(form.number, form.email);
    // Only on first load, not every time the form changes
  }, []);

  const open = (entry) => {
    setForm({ number: entry.number, email: entry.email });
    lookup(entry.number, entry.email);
  };

  const remove = (number) => {
    forgetRecent(number);
    setRecent(loadRecent());
  };

  return (
    <div className="store-container section">
      <div className="page-intro">
        <h1>Track an order or repair</h1>
        <p className="store-muted">Enter your order number (starts with <b>JT-</b>) or repair booking number (starts with <b>RB-</b>) and the email you used.</p>
      </div>

      {recent.length > 0 && (
        <section className="recent-box">
          <h2>On this device</h2>
          <ul>
            {recent.map((r) => (
              <li key={r.number}>
                <button type="button" className="recent-item" onClick={() => open(r)}>
                  <span className={`kind-tag ${r.kind}`}>{r.kind === 'repair' ? 'Repair' : 'Order'}</span>
                  <span><strong>{r.number}</strong><small>{r.label ?? ''}{r.savedAt && ` · ${formatDate(r.savedAt)}`}</small></span>
                  <span className="recent-open">View →</span>
                </button>
                <button type="button" className="link-button recent-forget" aria-label={`Forget ${r.number}`} onClick={() => remove(r.number)}>Forget</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <form className="track-form" onSubmit={(e) => { e.preventDefault(); lookup(form.number, form.email); }}>
        <label className="field"><span>Order or booking number</span>
          <input required placeholder="JT-20261030-123456 or RB-…" value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} />
        </label>
        <label className="field"><span>Email</span>
          <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </label>
        <button className="primary big" disabled={loading}>{loading ? 'Looking…' : 'Track'}</button>
      </form>

      {error && <div className="error" role="alert">{error}</div>}

      {result?.kind === 'order' && (
        <div className="tracked-order">
          <h2>Order {result.data.orderNumber}</h2>
          <OrderDetails order={result.data} />
        </div>
      )}
      {result?.kind === 'repair' && (
        <div className="tracked-order">
          <h2>Repair booking {result.data.bookingNumber}</h2>
          <RepairDetails booking={result.data} />
        </div>
      )}

      {!result && !recent.length && (
        <div className="info-banner">
          Don't have a number yet? <Link to="/shop">Shop online</Link> or <Link to="/repairs/book">book a repair</Link>. Your number appears on the confirmation page and is saved here automatically.
        </div>
      )}
    </div>
  );
}
