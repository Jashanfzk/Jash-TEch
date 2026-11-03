import { Link, useNavigate } from 'react-router-dom';
import { cents, money } from '../../format';
import { useCart } from '../cart';
import { useQuote } from '../useQuote';
import { MAX_QUANTITY } from '../storeInfo';
import OrderSummary from '../components/OrderSummary';
import ProductImage from '../components/ProductImage';
import QuantityPicker from '../components/QuantityPicker';

export default function Cart() {
  const navigate = useNavigate();
  const { items, payload, setQuantity, remove, count } = useCart();
  const { quote, error, problems } = useQuote(payload);

  if (!items.length) {
    return (
      <div className="store-container empty-state section">
        <h1>Your cart is empty</h1>
        <p>Find something you like in the shop.</p>
        <Link to="/shop" className="primary big">Start shopping</Link>
      </div>
    );
  }

  const lineFor = (productId) => quote?.lines.find((l) => l.productId === productId);
  const hasProblems = quote && quote.problems.length > 0;

  return (
    <div className="store-container section">
      <h1>Your cart <span className="store-muted">({count} item{count === 1 ? '' : 's'})</span></h1>
      {error && <div className="error" role="alert">{error}</div>}

      <div className="cart-layout">
        <ul className="cart-lines">
          {items.map((item) => {
            const line = lineFor(item.productId);
            const problem = problems[item.productId];
            const max = Math.min(MAX_QUANTITY, line?.available ?? MAX_QUANTITY) || 1;
            return (
              <li key={item.productId} className={problem ? 'has-problem' : ''}>
                <Link to={`/shop/${item.productId}`}><ProductImage product={{ ...item, name: line?.name ?? item.name }} className="thumb" /></Link>
                <div className="cart-line-info">
                  <Link to={`/shop/${item.productId}`}><strong>{line?.name ?? item.name}</strong></Link>
                  <span className="store-muted">{line ? cents(line.unitPrice) : money(item.price)} each</span>
                  {problem && <span className="line-problem">{problem.message}</span>}
                  <button type="button" className="link-button" onClick={() => remove(item.productId)}>Remove</button>
                </div>
                <QuantityPicker value={item.quantity} max={max} onChange={(q) => setQuantity(item.productId, q)} label={`Quantity of ${item.name}`} />
                <strong className="cart-line-total">{line ? cents(line.lineTotal) : money(item.price * item.quantity)}</strong>
              </li>
            );
          })}
        </ul>

        <aside>
          {quote ? (
            <OrderSummary quote={quote} showShipping={false}>
              <p className="store-muted small">Delivery or free pickup is chosen at checkout.</p>
              {hasProblems && <p className="line-problem">Please fix the items marked above before checking out.</p>}
              <button type="button" className="primary big full" disabled={hasProblems} onClick={() => navigate('/checkout')}>
                Checkout
              </button>
              <Link to="/shop" className="continue-link">← Continue shopping</Link>
            </OrderSummary>
          ) : <p className="store-muted">Calculating totals…</p>}
        </aside>
      </div>
    </div>
  );
}
