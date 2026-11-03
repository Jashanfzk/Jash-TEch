import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { request } from '../api';
import Overview from './pages/Overview';
import Manager from './pages/Manager';
import Orders from './pages/Orders';
import Repairs from './pages/Repairs';
import Users from './pages/Users';

const titles = { '/admin': 'Overview', '/admin/orders': 'Orders', '/admin/repairs': 'Repairs', '/admin/products': 'Products', '/admin/services': 'Services', '/admin/users': 'Users' };

export default function Layout({ user, onSignout }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isAdmin = user.role === 'admin';

  const links = [['/admin', 'Overview'], ['/admin/orders', 'Orders'], ['/admin/repairs', 'Repairs'], ['/admin/products', 'Products'], ['/admin/services', 'Services']];
  if (isAdmin) links.push(['/admin/users', 'Users']);

  const signout = async () => {
    try {
      await request('/auth/signout', { method: 'POST' });
    } finally {
      onSignout();
      navigate('/admin/signin');
    }
  };

  return (
    <div className="app-shell">
      <aside>
        <div className="logo"><span>J</span> JashTech</div>
        <nav>
          {links.map(([to, label]) => (
            <Link key={to} to={to} className={pathname === to ? 'active' : ''}>{label}</Link>
          ))}
          <a href="/" target="_blank" rel="noreferrer" className="store-link">View store ↗</a>
        </nav>
        <div className="account">
          <div className="avatar">{user.name[0].toUpperCase()}</div>
          <div>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
            {isAdmin && <em className="role-badge">Admin</em>}
          </div>
          <button type="button" onClick={signout} title="Sign out" aria-label="Sign out">↪</button>
        </div>
      </aside>
      <div className="content">
        <header>
          <div>
            <span className="eyebrow">JASHTECH ADMIN</span>
            <h2>{titles[pathname.replace(/\/$/, '')] ?? 'JashTech'}</h2>
          </div>
          <span className="status"><i /> Live</span>
        </header>
        <Routes>
          <Route index element={<Overview />} />
          <Route path="orders" element={<Orders user={user} />} />
          <Route path="repairs" element={<Repairs />} />
          {/* A key per route so React resets the page state when switching between them */}
          <Route path="products" element={<Manager key="products" type="products" user={user} />} />
          <Route path="services" element={<Manager key="services" type="services" user={user} />} />
          <Route path="users" element={isAdmin ? <Users currentUser={user} /> : <Navigate to="/admin" replace />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      </div>
    </div>
  );
}
