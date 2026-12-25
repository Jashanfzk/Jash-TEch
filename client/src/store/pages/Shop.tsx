import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { request } from '../../api';
import Pagination from '../../components/Pagination';
import ProductCard from '../components/ProductCard';

const SORTS = [['-createdAt', 'Newest'], ['price', 'Price: low to high'], ['-price', 'Price: high to low'], ['name', 'Name A–Z']];

export default function Shop() {
  // Filters live in the URL (?category=Audio&sort=price), so results can be bookmarked and shared
  const [params, setParams] = useSearchParams();
  const category = params.get('category') ?? '';
  const q = params.get('q') ?? '';
  const sort = params.get('sort') ?? '-createdAt';
  const inStockOnly = params.get('stock') === 'in';
  const page = Number(params.get('page') ?? 1);

  const [search, setSearch] = useState(q);
  const [categories, setCategories] = useState<any[]>([]);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');

  const update = (changes: Record<string, any>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === '' || value === null || value === false) next.delete(key);
      else next.set(key, String(value));
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  };

  useEffect(() => {
    request('/store/categories').then(setCategories).catch(() => {});
  }, []);

  // Search after the shopper stops typing
  useEffect(() => {
    const timer = setTimeout(() => { if (search.trim() !== q) update({ q: search.trim() }); }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const query = new URLSearchParams({ page: String(page), limit: '12', sort });
    if (category) query.set('category', category);
    if (q) query.set('q', q);
    if (inStockOnly) query.set('stock', 'in');
    setError('');
    request(`/store/products?${query}`).then(setResult).catch((err) => setError(err.message));
  }, [category, q, sort, page, inStockOnly]);

  return (
    <div className="store-container shop-page">
      <aside className="shop-filters">
        <h2>Categories</h2>
        <ul>
          <li><button type="button" className={!category ? 'active' : ''} onClick={() => update({ category: '' })}>All products</button></li>
          {categories.map((c) => (
            <li key={c.name}>
              <button type="button" className={category === c.name ? 'active' : ''} onClick={() => update({ category: c.name })}>
                {c.name} <span>{c.count}</span>
              </button>
            </li>
          ))}
        </ul>
        <label className="check-row">
          <input type="checkbox" checked={inStockOnly} onChange={(e) => update({ stock: e.target.checked ? 'in' : '' })} />
          In stock only
        </label>
      </aside>

      <section>
        <div className="shop-head">
          <div>
            <h1>{category || 'All products'}</h1>
            {result && <p className="store-muted">{result.total} product{result.total === 1 ? '' : 's'}{q && <> matching “{q}”</>}</p>}
          </div>
          <div className="shop-controls">
            <input type="search" placeholder="Search products…" aria-label="Search products" value={search} onChange={(e) => setSearch(e.target.value)} />
            <select aria-label="Sort by" value={sort} onChange={(e) => update({ sort: e.target.value })}>
              {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        </div>

        {error && <div className="error" role="alert">{error}</div>}
        {!result && !error && <p className="store-muted">Loading products…</p>}
        {result?.data.length === 0 && (
          <div className="empty-state">
            <h3>No products found</h3>
            <p>Try a different search or category.</p>
            <button type="button" className="secondary" onClick={() => { setSearch(''); setParams({}); }}>Clear filters</button>
          </div>
        )}

        <div className="product-grid">
          {result?.data.map((p) => <ProductCard key={p._id} product={p} />)}
        </div>
        {result && <Pagination page={result.page} totalPages={result.totalPages} onChange={(next) => update({ page: next })} />}
      </section>
    </div>
  );
}
