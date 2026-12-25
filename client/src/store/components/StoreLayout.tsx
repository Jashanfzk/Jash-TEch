import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useCart } from '../cart';
import { STORE, formatHours, todayStatus } from '../storeInfo';

const NAV = [['/shop', 'Shop'], ['/services', 'Repairs'], ['/track', 'Track']];

function Logo({ light = false }) {
  return (
    <Link to="/" className={`store-logo${light ? ' light' : ''}`} aria-label="JashTech home">
      <span aria-hidden="true">J</span> JashTech
    </Link>
  );
}

function CartIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path fill="currentColor" d="M7 18a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm10 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM5.2 4l.6 3H21l-2 8H7.4L4.4 2H1v2h2.6l2.9 12.6A1 1 0 0 0 7.5 18H19v-2H8.3l-.4-1.9h11.6L22 6H6.2L5.7 4Z" />
    </svg>
  );
}

// Header search: sends the shopper to /shop?q=...
function HeaderSearch({ onSearch }: { onSearch?: () => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const submit = (event) => {
    event.preventDefault();
    navigate(query.trim() ? `/shop?q=${encodeURIComponent(query.trim())}` : '/shop');
    setQuery('');
    onSearch?.();
  };
  return (
    <form className="header-search" role="search" onSubmit={submit}>
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M10 2a8 8 0 1 0 4.9 14.3l5.4 5.4 1.4-1.4-5.4-5.4A8 8 0 0 0 10 2Zm0 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12Z" /></svg>
      <input type="search" placeholder="Search products…" aria-label="Search products" value={query} onChange={(e) => setQuery(e.target.value)} />
    </form>
  );
}

export default function StoreLayout() {
  const { count } = useCart();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const today = todayStatus();
  // Which footer row is today: Sunday (0), Saturday (6), or the Mon–Fri row (1)
  const weekday = new Date().getDay();
  const todayGroup = weekday === 0 || weekday === 6 ? weekday : 1;

  // Start each page at the top and close the phone menu, like a normal website
  useEffect(() => {
    window.scrollTo(0, 0);
    setMenuOpen(false);
  }, [pathname]);

  // Give the sticky header a shadow once the page scrolls under it
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="store">
      <a href="#main" className="skip-link">Skip to content</a>

      <div className="announcement">
        <div className="store-container announcement-inner">
          <span>Free in-store pickup</span>
          <span>Toronto delivery $9.99</span>
          <span className="announcement-hours">
            <i className={today.open ? 'dot open' : 'dot'} aria-hidden="true" />
            {today.open ? `Open today ${today.label}` : `Closed now · today ${today.label}`}
          </span>
        </div>
      </div>

      <header className={`store-header${scrolled ? ' scrolled' : ''}`}>
        <div className="store-container store-header-inner">
          <Logo />
          <nav className="store-nav" aria-label="Main">
            {NAV.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
          </nav>
          <HeaderSearch />
          <Link to="/cart" className="cart-button" aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}>
            <CartIcon />
            <span className="cart-label">Cart</span>
            {count > 0 && <b className="cart-count">{count}</b>}
          </Link>
          <button
            type="button"
            className="menu-button"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span aria-hidden="true">{menuOpen ? '✕' : '☰'}</span>
          </button>
        </div>

        {menuOpen && (
          <div id="mobile-menu" className="mobile-menu">
            <div className="store-container">
              <HeaderSearch onSearch={() => setMenuOpen(false)} />
              <nav aria-label="Mobile">
                {NAV.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
                <NavLink to="/cart">Cart{count > 0 && ` (${count})`}</NavLink>
              </nav>
            </div>
          </div>
        )}
      </header>

      <main id="main" className="store-main">
        <Outlet />
      </main>

      <footer className="store-footer">
        <div className="store-container">
          <div className="store-footer-grid">
            <div className="footer-brand">
              <Logo light />
              <p>{STORE.tagline}. Shop online, pick up in store for free, or get it delivered across Toronto.</p>
              <a href={`tel:${STORE.phone.replace(/[^\d+]/g, '')}`} className="footer-call">Call {STORE.phone}</a>
            </div>
            <div>
              <h4>Visit us</h4>
              <address>
                {STORE.address}<br />
                <a href={`mailto:${STORE.email}`}>{STORE.email}</a>
              </address>
            </div>
            <div className="footer-hours-col">
              <h4>Hours</h4>
              <ul className="footer-hours">
                {STORE.hourGroups.map(([label, day]) => (
                  <li key={label} className={day === todayGroup ? 'today' : ''}>
                    <span>{label}</span> {formatHours(STORE.schedule[day])}
                  </li>
                ))}
              </ul>
              <p className={`open-status${today.open ? ' open' : ''}`}>
                <i className={today.open ? 'dot open' : 'dot'} aria-hidden="true" /> {today.open ? 'Open now' : 'Closed now'}
              </p>
            </div>
            <div>
              <h4>Shop</h4>
              <ul className="footer-links">
                <li><Link to="/shop">All products</Link></li>
                <li><Link to="/services">Repair services</Link></li>
                <li><Link to="/repairs/book">Book a repair</Link></li>
                <li><Link to="/track">Track an order or repair</Link></li>
                <li><Link to="/cart">Your cart</Link></li>
              </ul>
            </div>
          </div>

          <div className="footer-bottom">
            <p>© {new Date().getFullYear()} JashTech · Student demo project. Payments are simulated; no real charges are made.</p>
            <div>
              <a href="/admin">Staff login</a>
              <button type="button" className="link-button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>Back to top ↑</button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
