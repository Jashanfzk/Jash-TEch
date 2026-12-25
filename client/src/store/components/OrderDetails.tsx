import { cents, formatDateTime } from '../../format';
import { STORE } from '../storeInfo';
import OrderSummary from './OrderSummary';

const STEPS = [
  ['paid', 'Order placed'],
  ['ready', 'Ready'],
  ['completed', 'Completed'],
];

// The customer's view of one order: progress, items, totals, where/how they get it
export default function OrderDetails({ order }: { order: any }) {
  const pickup = order.fulfillment.method === 'pickup';
  const reached = new Map(order.statusHistory.map((h) => [h.status, h.at]));
  const readyLabel = pickup ? 'Ready for pickup' : 'Out for delivery';

  return (
    <div className="order-details">
      {order.status === 'cancelled' ? (
        <div className="error">This order was cancelled and your payment was refunded.</div>
      ) : (
        <ol className="progress">
          {STEPS.map(([status, label]) => (
            <li key={status} className={reached.has(status) ? 'done' : ''}>
              <b>{status === 'ready' ? readyLabel : label}</b>
              {reached.has(status) && <small>{formatDateTime(reached.get(status))}</small>}
            </li>
          ))}
        </ol>
      )}

      <div className="order-grid">
        <section>
          <h3>Items</h3>
          <ul className="summary-lines">
            {order.items.map((item) => (
              <li key={`${item.productId}-${item.name}`}><span>{item.quantity} × {item.name}</span><span>{cents(item.lineTotal)}</span></li>
            ))}
          </ul>
          <OrderSummary quote={order} />
        </section>
        <section>
          <h3>{pickup ? 'Pickup' : 'Delivery'}</h3>
          {pickup ? (
            <p>{STORE.address}<br /><span className="store-muted">We'll email {order.customer.email} when it's ready.</span></p>
          ) : (
            <p>{order.fulfillment.address.line1}<br />{order.fulfillment.address.city} {order.fulfillment.address.postalCode}</p>
          )}
          <h3>Payment</h3>
          <p>
            <span className="card-brand inline">{order.payment.brand}</span> •••• {order.payment.last4}
            <br /><span className="store-muted">{order.payment.status === 'refunded' ? 'Refunded' : 'Paid'}{order.payment.demo && ' (demo, no real charge)'}</span>
          </p>
          <h3>Contact</h3>
          <p>{order.customer.name}<br />{order.customer.email}{order.customer.phone && <><br />{order.customer.phone}</>}</p>
        </section>
      </div>
    </div>
  );
}
