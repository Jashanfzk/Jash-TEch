import { Fragment, useCallback, useEffect, useState } from 'react';
import { request } from '../../api';
import { formatDateTime, formatDay, formatTime, money } from '../../format';
import { useToast } from '../../components/Toast';
import Pagination from '../../components/Pagination';

export const REPAIR_STATUS = {
  booked: { label: 'Booked', tone: 'info' },
  checked_in: { label: 'Checked in', tone: 'warn' },
  in_repair: { label: 'Repairing', tone: 'warn' },
  ready: { label: 'Ready', tone: 'good' },
  collected: { label: 'Collected', tone: 'good' },
  cancelled: { label: 'Cancelled', tone: '' },
};

// The next step staff can take for a booking in each status
const NEXT = {
  booked: ['checked_in', 'Check in'],
  checked_in: ['in_repair', 'Start repair'],
  in_repair: ['ready', 'Mark ready'],
  ready: ['collected', 'Mark collected'],
};

const VIEWS = [['upcoming', 'Upcoming'], ['today', 'Today'], ['all', 'All bookings']];

export default function Repairs() {
  const toast = useToast();
  const [params, setParams] = useState({ page: 1, when: 'upcoming', status: '', q: '' });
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
    const query = new URLSearchParams({ page: String(params.page), when: params.when });
    if (params.status) query.set('status', params.status);
    if (params.q) query.set('q', params.q);
    try {
      setResult(await request(`/repairs?${query}`));
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => { load(); }, [load]);

  const changeStatus = async (booking, status) => {
    if (status === 'cancelled' && !window.confirm(`Cancel ${booking.bookingNumber}? The time slot becomes free for other customers.`)) return;
    setBusyId(booking._id);
    try {
      const updated = await request(`/repairs/${booking._id}/status`, { method: 'PATCH', body: { status } });
      setResult((r) => ({ ...r, data: r.data.map((b) => (b._id === updated._id ? updated : b)) }));
      toast(`${booking.bookingNumber}: ${REPAIR_STATUS[status].label.toLowerCase()}`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="manager">
      <div className="section-intro">
        <div><span className="eyebrow">WORKSHOP</span><h1>Repair bookings</h1></div>
        <span className="count">{result.total} {VIEWS.find(([v]) => v === params.when)[1].toLowerCase()}</span>
      </div>

      <div className="toolbar">
        <div className="view-tabs" role="tablist">
          {VIEWS.map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={params.when === value} className={params.when === value ? 'active' : ''} onClick={() => setParams((p) => ({ ...p, when: value, page: 1 }))}>{label}</button>
          ))}
        </div>
        <input type="search" placeholder="Search booking #, customer or device…" aria-label="Search bookings" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Status" value={params.status} onChange={(e) => setParams((p) => ({ ...p, status: e.target.value, page: 1 }))}>
          <option value="">Any status</option>
          {Object.entries(REPAIR_STATUS).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      {error && <div className="error" role="alert">{error} <button type="button" className="text-button" onClick={load}>Retry</button></div>}

      <div className={`table-card${loading ? ' is-loading' : ''}`} aria-busy={loading}>
        <table>
          <thead>
            <tr><th>When</th><th>Booking</th><th>Repair</th><th>Device</th><th>Customer</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody>
            {result.data.map((b) => (
              <Fragment key={b._id}>
                <tr className={openId === b._id ? 'editing' : ''}>
                  <td><strong>{formatDay(b.slot.date)}</strong><br />{formatTime(b.slot.time)}</td>
                  <td>
                    <button type="button" className="text-button order-toggle" aria-expanded={openId === b._id} onClick={() => setOpenId(openId === b._id ? null : b._id)}>
                      {openId === b._id ? '▾' : '▸'} {b.bookingNumber}
                    </button>
                  </td>
                  <td>{b.serviceSnapshot.title}<br /><small>{b.serviceSnapshot.duration} min · {money(b.serviceSnapshot.price)}</small></td>
                  <td>{b.device.model}<br /><small>{b.device.kind}</small></td>
                  <td><strong>{b.customer.name}</strong><br /><small>{b.customer.phone}</small></td>
                  <td><span className={`pill ${REPAIR_STATUS[b.status].tone}`}>{REPAIR_STATUS[b.status].label}</span></td>
                  <td className="actions">
                    {NEXT[b.status] && (
                      <button type="button" className="text-button" disabled={busyId === b._id} onClick={() => changeStatus(b, NEXT[b.status][0])}>{NEXT[b.status][1]}</button>
                    )}
                    {['booked', 'checked_in'].includes(b.status) && (
                      <button type="button" className="text-button danger" disabled={busyId === b._id} onClick={() => changeStatus(b, 'cancelled')}>Cancel</button>
                    )}
                  </td>
                </tr>
                {openId === b._id && (
                  <tr className="order-detail-row">
                    <td colSpan={7}>
                      <div className="order-detail">
                        <div>
                          <h4>Problem described by the customer</h4>
                          <p>“{b.issue}”</p>
                        </div>
                        <div>
                          <h4>Customer</h4>
                          <p>{b.customer.name}<br />{b.customer.email}<br />{b.customer.phone}</p>
                        </div>
                        <div>
                          <h4>History</h4>
                          <ul>
                            {b.statusHistory.map((h) => <li key={`${h.status}-${h.at}`}>{REPAIR_STATUS[h.status].label} <span>{formatDateTime(h.at)}</span></li>)}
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
          <p className="empty">
            {params.when === 'today' ? 'No repairs booked for today.' : 'No repair bookings yet. Customers book from the Repairs page in the store.'}
          </p>
        )}
      </div>

      <Pagination page={params.page} totalPages={result.totalPages} onChange={(page) => setParams((p) => ({ ...p, page }))} />
    </section>
  );
}
