import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { request } from '../../api';
import { formatDateTime } from '../../format';
import OrderDetails from '../components/OrderDetails';

export default function OrderConfirmation() {
  const { orderNumber } = useParams();
  const { state } = useLocation();
  const email = state?.email;
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!email) return;
    request(`/store/orders/${orderNumber}?email=${encodeURIComponent(email)}`).then(setOrder).catch((err) => setError(err.message));
  }, [orderNumber, email]);

  // Opened without the email (e.g. a pasted link): ask for it on the tracking page instead
  if (!email) return <Navigate to={`/track?number=${orderNumber}`} replace />;
  if (error) return <div className="store-container section"><div className="error">{error}</div></div>;
  if (!order) return <p className="store-container section store-muted">Loading your order…</p>;

  return (
    <div className="store-container section confirmation">
      <div className="confirmation-head">
        <div className="check-circle" aria-hidden="true">✓</div>
        <div>
          <h1>{state?.justPlaced ? `Thank you, ${order.customer.name.split(' ')[0]}!` : 'Your order'}</h1>
          <p>Order <strong>{order.orderNumber}</strong> · placed {formatDateTime(order.createdAt)}</p>
          {state?.justPlaced && <p className="store-muted">A confirmation would be sent to {order.customer.email}. Your order is also saved under Track on this device.</p>}
        </div>
      </div>
      <OrderDetails order={order} />
      <div className="confirmation-actions">
        <Link to="/shop" className="primary big">Continue shopping</Link>
        <Link to={`/track?number=${order.orderNumber}`} className="secondary big">Track this order</Link>
      </div>
    </div>
  );
}
