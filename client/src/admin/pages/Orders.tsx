import { Fragment, useCallback, useEffect, useState } from 'react';
import { request } from '../../api';
import { cents, formatDateTime } from '../../format';
import { useToast } from '../../components/Toast';
import Pagination from '../../components/Pagination';

export const ORDER_STATUS = {
  paid: { label: 'Paid', tone: 'info' },
  ready: { label: 'Ready', tone: 'warn' },
  completed: { label: 'Completed', tone: 'good' },
  cancelled: { label: 'Cancelled', tone: '' },
};

// Next steps staff can take for an order in each status
const ACTIONS = {
  paid: [['ready', 'Mark ready']],
  ready: [['completed', 'Mark completed']],
};

export default function Orders({ user }: { user: any }) {
  const toast = useToast();
  const [params, setParams] = useState({ page: 1, limit: 15, sort: '-createdAt', q: '', status: '' });
  const [search, setSearch] = useState('');
  const [result, setResult] = useState({ data: [], total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setParams((p) => (p.q === search.trim() ? p : { ...p, q: search.trim(), page: 1 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    const query = new URLSearchParams({ page: String(params.page), limit: String(params.limit), sort: params.sort });
    if (params.q) query.set('q', params.q);
    if (params.status) query.set('status', params.status);
    try {
      setResult(await request(`/orders?${query}`));
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => { load(); }, [load]);

  const changeStatus = async (order, status) => {
    if (status === 'cancelled' && !window.confirm(`Cancel ${order.orderNumber}? The customer is refunded and items go back into stock.`)) return;
    setBusyId(order._id);
    try {
      const updated = await request(`/orders/${order._id}/status`, { method: 'PATCH', body: { status } });
      setResult((r) => ({ ...r, data: r.data.map((o) => (o._id === updated._id ? updated : o)) }));
      toast(`${order.orderNumber} marked ${ORDER_STATUS[status].label.toLowerCase()}`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="manager">
      <div className="section-intro">
        <div><span className="eyebrow">SALES</span><h1>Orders</h1></div>
        <span className="count">{result.total} {params.q || params.status ? 'matching' : 'total'}</span>
      </div>

      <div className="toolbar">
        <input type="search" placeholder="Search by order #, name or email…" aria-label="Search orders" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Status" value={params.status} onChange={(e) => setParams((p) => ({ ...p, status: e.target.value, page: 1 }))}>
          <option value="">All statuses</option>
          {Object.entries(ORDER_STATUS).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select aria-label="Sort by" value={params.sort} onChange={(e) => setParams((p) => ({ ...p, sort: e.target.value, page: 1 }))}>
          <option value="-createdAt">Newest</option>
          <option value="createdAt">Oldest</option>
          <option value="-total">Highest total</option>
          <option value="total">Lowest total</option>
        </select>
      </div>

      {error && <div className="error" role="alert">{error} <button type="button" className="text-button" onClick={load}>Retry</button></div>}

      <div className={`table-card${loading ? ' is-loading' : ''}`} aria-busy={loading}>
        <table>
          <thead>
            <tr><th>Order</th><th>Placed</th><th>Customer</th><th>Fulfillment</th><th>Total</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {result.data.map((order) => (
              <Fragment key={order._id}>
                <tr className={openId === order._id ? 'editing' : ''}>
                  <td>
                    <button type="button" className="text-button order-toggle" aria-expanded={openId === order._id} onClick={() => setOpenId(openId === order._id ? null : order._id)}>
                      {openId === order._id ? '▾' : '▸'} {order.orderNumber}
                    </button>
                  </td>
                  <td>{formatDateTime(order.createdAt)}</td>
                  <td><strong>{order.customer.name}</strong><br /><small>{order.customer.email}</small></td>
                  <td>{order.fulfillment.method === 'delivery' ? 'Delivery' : 'Pickup'}</td>
                  <td><strong>{cents(order.total)}</strong></td>
                  <td><span className={`pill ${ORDER_STATUS[order.status].tone}`}>{ORDER_STATUS[order.status].label}</span></td>
                  <td className="actions">
                    {(ACTIONS[order.status] ?? []).map(([status, label]) => (
                      <button key={status} type="button" className="text-button" disabled={busyId === order._id} onClick={() => changeStatus(order, status)}>{label}</button>
                    ))}
                    {user.role === 'admin' && ['paid', 'ready'].includes(order.status) && (
                      <button type="button" className="text-button danger" disabled={busyId === order._id} onClick={() => changeStatus(order, 'cancelled')}>Cancel</button>
                    )}
                  </td>
                </tr>
                {openId === order._id && (
                  <tr className="order-detail-row">
                    <td colSpan={7}>
                      <div className="order-detail">
                        <div>
                          <h4>Items</h4>
                          <ul>
                            {order.items.map((item) => (
                              <li key={`${item.product}-${item.name}`}>{item.quantity} × {item.name} <span>{cents(item.lineTotal)}</span></li>
                            ))}
                          </ul>
                          <p className="muted-small">
                            Subtotal {cents(order.subtotal)} · Delivery {cents(order.shipping)} · HST {cents(order.tax)} · <strong>Total {cents(order.total)}</strong>
                          </p>
                        </div>
                        <div>
                          <h4>Customer</h4>
                          <p>{order.customer.name}<br />{order.customer.email}{order.customer.phone && <><br />{order.customer.phone}</>}</p>
                          {order.fulfillment.method === 'delivery' && (
                            <p><strong>Deliver to:</strong><br />{order.fulfillment.address.line1}<br />{order.fulfillment.address.city} {order.fulfillment.address.postalCode}</p>
                          )}
                        </div>
                        <div>
                          <h4>Payment</h4>
                          <p>
                            {order.payment.brand?.toUpperCase()} •••• {order.payment.last4}
                            {order.payment.provider === 'mock' && <span className="muted-small"> (demo)</span>}
                            <br />Status: {order.payment.status}
                            <br /><small className="muted-small">Ref {order.payment.reference}</small>
                          </p>
                          <h4>History</h4>
                          <ul>
                            {order.statusHistory.map((h) => <li key={`${h.status}-${h.at}`}>{ORDER_STATUS[h.status].label} <span>{formatDateTime(h.at)}</span></li>)}
                          </ul>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {!loading && !result.data.length && (
          <p className="empty">{params.q || params.status ? 'No orders match.' : 'No orders yet. Place one from the store to see it here.'}</p>
        )}
      </div>

      <Pagination page={params.page} totalPages={result.totalPages} onChange={(page) => setParams((p) => ({ ...p, page }))} />
    </section>
  );
}
