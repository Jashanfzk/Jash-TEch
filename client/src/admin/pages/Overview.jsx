import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { request } from '../../api';
import { cents, formatDate, money } from '../../format';
import { ORDER_STATUS } from './Orders';

export default function Overview() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    request('/stats').then(setStats).catch((err) => setError(err.message));
  }, []);

  useEffect(() => { load(); }, [load]);

  const topCount = stats?.topCategories[0]?.count ?? 1;

  return (
    <section>
      {error && <div className="error" role="alert">Could not load the overview: {error} <button type="button" className="text-button" onClick={load}>Retry</button></div>}
      {!stats && !error && <p className="empty">Loading overview…</p>}

      {stats && (
        <>
          <div className="stats">
            <div>
              <span>REVENUE TODAY</span>
              <strong>{cents(stats.orders.revenueToday)}</strong>
              <p className="stat-detail">{stats.orders.today} orders today · {cents(stats.orders.revenue)} all time</p>
              <Link to="/admin/orders">View orders →</Link>
            </div>
            <div>
              <span>REPAIRS TODAY</span>
              <strong>{stats.repairs.today}</strong>
              <p className="stat-detail">{stats.repairs.upcoming} upcoming · {stats.orders.open} open orders</p>
              <Link to="/admin/repairs">View repairs →</Link>
            </div>
            <div>
              <span>PRODUCTS</span>
              <strong>{stats.products.total}</strong>
              <p className="stat-detail">{stats.products.lowStock} low · {stats.products.outOfStock} out of stock</p>
              <Link to="/admin/products">Manage products →</Link>
            </div>
            <div>
              <span>INVENTORY VALUE</span>
              <strong>{money(stats.products.inventoryValue)}</strong>
              <p className="stat-detail">{stats.products.units} units · {stats.services.active} active services</p>
              <Link to="/admin/services">Manage services →</Link>
            </div>
          </div>

          <div className="overview-grid">
            <div className="panel">
              <h3>Recent orders</h3>
              {stats.recentOrders.length ? (
                <ul className="recent">
                  {stats.recentOrders.map((o) => (
                    <li key={o._id}>
                      <span><strong>{o.orderNumber}</strong><small className="muted-small"> · {o.customer.name} · {formatDate(o.createdAt)}</small></span>
                      <span className={`pill ${ORDER_STATUS[o.status].tone}`}>{ORDER_STATUS[o.status].label}</span>
                      <b>{cents(o.total)}</b>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted-small">No orders yet. They appear here when customers check out in the store.</p>}
            </div>
            <div className="panel">
              <h3>Needs restocking</h3>
              {stats.lowStock.length ? (
                <ul className="recent">
                  {stats.lowStock.map((p) => (
                    <li key={p._id}>
                      <span>{p.name}</span>
                      <span className={`pill ${p.stock > 0 ? 'warn' : ''}`}>{p.stock > 0 ? 'Low' : 'Out'}</span>
                      <b>{p.stock} left</b>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted-small">Everything is well stocked.</p>}
            </div>
            <div className="panel">
              <h3>Top categories</h3>
              {stats.topCategories.length ? (
                <ul className="bars">
                  {stats.topCategories.map((c) => (
                    <li key={c.category}>
                      <span>{c.category}</span>
                      <div className="bar"><i style={{ width: `${(c.count / topCount) * 100}%` }} /></div>
                      <b>{c.count}</b>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted-small">No products yet.</p>}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
