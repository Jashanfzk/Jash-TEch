import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { request } from '../../api';
import { money } from '../../format';
import { STORE } from '../storeInfo';

const STEPS = [
  ['Book online', 'Pick your repair and a time that suits you. It takes a minute.'],
  ['Drop it off', `Bring your device to ${STORE.address}. We check it for free and confirm the price.`],
  ['We fix it', 'Most repairs are done while you wait. Track progress with your booking number.'],
  ['Pick it up', 'Pay in store when it is ready. Every repair has a 90-day warranty.'],
];

export default function Services() {
  const [services, setServices] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    request('/store/services').then(setServices).catch((err) => setError(err.message));
  }, []);

  return (
    <div className="store-container section">
      <div className="page-intro repair-intro">
        <div>
          <h1>Repair services</h1>
          <p className="store-muted">Phones, tablets and laptops repaired by our technicians, most while you wait. 90-day warranty on every repair.</p>
        </div>
        <div className="repair-intro-actions">
          <Link to="/repairs/book" className="primary big">Book a repair</Link>
          <Link to="/track" className="secondary big">Track a repair</Link>
        </div>
      </div>

      <ol className="how-steps">
        {STEPS.map(([title, text], i) => (
          <li key={title}><span>{i + 1}</span><div><strong>{title}</strong><p>{text}</p></div></li>
        ))}
      </ol>

      <h2 className="section-title">Prices</h2>
      {error && <div className="error" role="alert">{error}</div>}
      {!services && !error && <p className="store-muted">Loading services…</p>}
      {services?.length === 0 && <p className="store-muted">Our service menu is being updated. Call {STORE.phone} for a quote.</p>}

      <div className="service-grid">
        {services?.map((s) => (
          <article key={s._id} className="service-card">
            <h3>{s.title}</h3>
            {s.details && <p>{s.details}</p>}
            <div><strong>{money(s.price)}</strong>{s.duration && <span>about {s.duration} min</span>}</div>
            <Link to={`/repairs/book?service=${s._id}`} className="primary full service-book">Book this repair</Link>
          </article>
        ))}
      </div>

      <div className="info-banner">
        <strong>Not sure what's wrong?</strong> Book the <em>Water Damage Diagnostic</em> or just walk in. We'll take a look for free and tell you your options. Questions? Call {STORE.phone}.
      </div>
    </div>
  );
}
