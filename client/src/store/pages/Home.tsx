import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { request } from '../../api';
import { money } from '../../format';
import ProductCard from '../components/ProductCard';

export default function Home() {
  const [featured, setFeatured] = useState(null);
  const [categories, setCategories] = useState([]);
  const [services, setServices] = useState([]);
  const [categoryError, setCategoryError] = useState('');

  useEffect(() => {
    request('/store/products?limit=8&stock=in').then((r) => setFeatured(r.data)).catch(() => setFeatured([]));
    request('/store/categories')
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('The categories response was not valid.');
        setCategories(data);
      })
      .catch((error) => {
        setCategories([]);
        setCategoryError(error.message);
      });
    request('/store/services').then((s) => setServices(s.slice(0, 3))).catch(() => {});
  }, []);

  return (
    <>
      <section className="hero">
        <div className="store-container hero-inner">
          <div>
            <span className="hero-eyebrow">Toronto's neighbourhood tech shop</span>
            <h1>Gadgets, accessories <br />&amp; expert repairs.</h1>
            <p>Shop chargers, audio and smart home gear online, then pick up in store for free or get it delivered.</p>
            <div className="hero-actions">
              <Link to="/shop" className="primary big">Shop now</Link>
              <Link to="/repairs/book" className="ghost big">Book a repair</Link>
            </div>
          </div>
          <ul className="hero-perks">
            <li><b>Free pickup</b><span>Ready the same day</span></li>
            <li><b>Local delivery</b><span>Flat $9.99 in Toronto</span></li>
            <li><b>90-day warranty</b><span>On every repair</span></li>
          </ul>
        </div>
      </section>

      {categories.length > 0 && (
        <section className="store-container section">
          <h2 className="section-title">Shop by category</h2>
          <div className="category-chips">
            {categories.map((c) => (
              <Link key={c.name} to={`/shop?category=${encodeURIComponent(c.name)}`} className="chip">
                {c.name} <span>{c.count}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
      {categoryError && <p className="store-container section error" role="alert">Could not load categories: {categoryError}</p>}

      <section className="store-container section">
        <div className="section-head">
          <h2 className="section-title">New arrivals</h2>
          <Link to="/shop">View all →</Link>
        </div>
        {featured === null && <p className="store-muted">Loading products…</p>}
        {featured?.length === 0 && <p className="store-muted">New products are on their way. Check back soon!</p>}
        <div className="product-grid">
          {featured?.map((p) => <ProductCard key={p._id} product={p} />)}
        </div>
      </section>

      {services.length > 0 && (
        <section className="services-band">
          <div className="store-container section">
            <div className="section-head">
              <h2 className="section-title">Repairs while you wait</h2>
              <Link to="/services">All services →</Link>
            </div>
            <div className="service-grid">
              {services.map((s) => (
                <article key={s._id} className="service-card">
                  <h3>{s.title}</h3>
                  <p>{s.details}</p>
                  <div><strong>{money(s.price)}</strong>{s.duration && <span>{s.duration} min</span>}</div>
                  <Link to={`/repairs/book?service=${s._id}`} className="primary full service-book">Book this repair</Link>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
