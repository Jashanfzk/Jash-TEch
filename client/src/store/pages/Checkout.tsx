import { ReactNode, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { fieldErrors, request } from '../../api';
import { cents } from '../../format';
import { useCart } from '../cart';
import { useQuote } from '../useQuote';
import { saveRecent } from '../recent';
import { DELIVERY_FEE_CENTS, STORE } from '../storeInfo';
import { TEST_CARDS, cardBrand, formatCardNumber, formatExpiry, tokenizeCard, validateCard } from '../payment';
import OrderSummary from '../components/OrderSummary';

const newCheckoutId = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

export default function Checkout() {
  const navigate = useNavigate();
  const { items, payload, clear } = useCart();

  const [contact, setContact] = useState({ name: '', email: '', phone: '' });
  const [method, setMethod] = useState('pickup');
  const [address, setAddress] = useState({ line1: '', city: 'Toronto', postalCode: '' });
  const [card, setCard] = useState({ name: '', number: '', expiry: '', cvc: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [processing, setProcessing] = useState(false);
  // One id per checkout attempt: if "Pay" is clicked twice, the server only creates one order
  const [checkoutId] = useState(newCheckoutId);

  const { quote, error: quoteError } = useQuote(payload, method);

  if (!items.length && !processing) return <Navigate to="/cart" replace />;

  const set = (setter, key) => (e) => setter((current) => ({ ...current, [key]: e.target.value }));

  const placeOrder = async (event) => {
    event.preventDefault();
    setFormError('');

    const cardErrors = validateCard(card);
    setErrors(cardErrors);
    if (Object.keys(cardErrors).length) return;

    const payment = tokenizeCard(card.number);
    if (!payment) {
      setErrors({ cardNumber: `This is a demo store. Use the test card ${TEST_CARDS.success}.` });
      return;
    }

    setProcessing(true);
    try {
      const [order] = await Promise.all([
        request('/store/checkout', {
          method: 'POST',
          body: {
            items: payload,
            customer: contact,
            fulfillment: method === 'delivery' ? { method, address } : { method },
            payment,
            idempotencyKey: checkoutId,
          },
        }),
        wait(1200), // a short "processing" moment, like a real payment
      ]);
      clear();
      saveRecent({ kind: 'order', number: order.orderNumber, email: order.customer.email, label: `${order.items.length} item${order.items.length === 1 ? '' : 's'} · ${cents(order.total)}` });
      navigate(`/order/${order.orderNumber}`, { replace: true, state: { email: order.customer.email, justPlaced: true } });
    } catch (err) {
      setProcessing(false);
      const details = fieldErrors(err);
      // Map nested server field names (customer.email) onto our form fields (email)
      setErrors(Object.fromEntries(Object.entries(details).map(([key, message]) => [key.split('.').pop(), message])));
      if (err.status === 402) setErrors({ cardNumber: err.message });
      else if (err.status === 409) setFormError(`${err.message}. Please review your cart.`);
      else setFormError(err.message);
    }
  };

  const brand = cardBrand(card.number);

  return (
    <div className="store-container section">
      <nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/cart">Cart</Link> / <span>Checkout</span></nav>
      <h1>Checkout</h1>
      {formError && (
        <div className="error" role="alert">{formError} <Link to="/cart">Go to cart</Link></div>
      )}

      <form className="checkout-layout" onSubmit={placeOrder} noValidate>
        <div className="checkout-steps">
          <fieldset className="checkout-step">
            <legend><span>1</span> Contact details</legend>
            <div className="field-grid">
              <Field label="Full name" error={errors.name}>
                <input required autoComplete="name" value={contact.name} onChange={set(setContact, 'name')} />
              </Field>
              <Field label="Email" error={errors.email} hint="Your receipt and order updates go here">
                <input required type="email" autoComplete="email" value={contact.email} onChange={set(setContact, 'email')} />
              </Field>
              <Field label="Phone (optional)" error={errors.phone}>
                <input type="tel" autoComplete="tel" value={contact.phone} onChange={set(setContact, 'phone')} />
              </Field>
            </div>
          </fieldset>

          <fieldset className="checkout-step">
            <legend><span>2</span> Pickup or delivery</legend>
            <div className="choice-cards">
              <label className={method === 'pickup' ? 'selected' : ''}>
                <input type="radio" name="method" value="pickup" checked={method === 'pickup'} onChange={() => setMethod('pickup')} />
                <span><strong>Store pickup</strong><small>{STORE.address}</small></span>
                <b>Free</b>
              </label>
              <label className={method === 'delivery' ? 'selected' : ''}>
                <input type="radio" name="method" value="delivery" checked={method === 'delivery'} onChange={() => setMethod('delivery')} />
                <span><strong>Local delivery</strong><small>Toronto area, 1–2 business days</small></span>
                <b>{cents(DELIVERY_FEE_CENTS)}</b>
              </label>
            </div>
            {method === 'delivery' && (
              <div className="field-grid">
                <Field label="Street address" error={errors.line1} wide>
                  <input required autoComplete="street-address" value={address.line1} onChange={set(setAddress, 'line1')} />
                </Field>
                <Field label="City" error={errors.city}>
                  <input required autoComplete="address-level2" value={address.city} onChange={set(setAddress, 'city')} />
                </Field>
                <Field label="Postal code" error={errors.postalCode}>
                  <input required autoComplete="postal-code" placeholder="M5V 2T6" value={address.postalCode} onChange={set(setAddress, 'postalCode')} />
                </Field>
              </div>
            )}
          </fieldset>

          <fieldset className="checkout-step">
            <legend><span>3</span> Payment</legend>
            <div className="demo-banner" role="note">
              <strong>Demo mode. No real payment is taken.</strong>
              <span>Use <button type="button" className="link-button" onClick={() => setCard((c) => ({ ...c, number: TEST_CARDS.success }))}>{TEST_CARDS.success}</button> to succeed,
                or <button type="button" className="link-button" onClick={() => setCard((c) => ({ ...c, number: TEST_CARDS.decline }))}>{TEST_CARDS.decline}</button> to see a decline.
                Any future expiry and any 3-digit CVC.</span>
            </div>
            <div className="field-grid">
              <Field label="Name on card" error={errors.cardName} wide>
                <input autoComplete="cc-name" value={card.name} onChange={set(setCard, 'name')} />
              </Field>
              <Field label="Card number" error={errors.cardNumber} wide>
                <div className="card-input">
                  <input inputMode="numeric" autoComplete="cc-number" placeholder="1234 1234 1234 1234" value={card.number}
                    onChange={(e) => setCard((c) => ({ ...c, number: formatCardNumber(e.target.value) }))} />
                  {brand !== 'card' && <span className="card-brand">{brand}</span>}
                </div>
              </Field>
              <Field label="Expiry" error={errors.cardExpiry}>
                <input inputMode="numeric" autoComplete="cc-exp" placeholder="MM / YY" value={card.expiry}
                  onChange={(e) => setCard((c) => ({ ...c, expiry: formatExpiry(e.target.value) }))} />
              </Field>
              <Field label="CVC" error={errors.cardCvc}>
                <input inputMode="numeric" autoComplete="cc-csc" placeholder="123" maxLength={4} value={card.cvc}
                  onChange={(e) => setCard((c) => ({ ...c, cvc: e.target.value.replace(/\D/g, '') }))} />
              </Field>
            </div>
          </fieldset>
        </div>

        <aside className="checkout-summary">
          <h2>Order summary</h2>
          <ul className="summary-lines">
            {(quote?.lines ?? []).map((line) => (
              <li key={line.productId}><span>{line.quantity} × {line.name}</span><span>{cents(line.lineTotal)}</span></li>
            ))}
          </ul>
          {quoteError && <div className="error">{quoteError}</div>}
          {quote ? (
            <OrderSummary quote={quote}>
              <button className="primary big full" disabled={processing || quote.problems.length > 0}>
                {processing ? 'Processing payment…' : `Pay ${cents(quote.total)}`}
              </button>
              <p className="store-muted small secure-note">🔒 Card details never leave your browser in this demo.</p>
            </OrderSummary>
          ) : <p className="store-muted">Calculating totals…</p>}
        </aside>
      </form>

      {processing && (
        <div className="processing-overlay" role="alert" aria-live="assertive">
          <div><span className="spinner" /> Processing your payment…</div>
        </div>
      )}
    </div>
  );
}

function Field({ label, error, hint, wide, children }: { label: string; error?: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`field${wide ? ' wide' : ''}${error ? ' invalid' : ''}`}>
      <span>{label}</span>
      {children}
      {error ? <small className="field-error">{error}</small> : hint && <small className="store-muted">{hint}</small>}
    </label>
  );
}
