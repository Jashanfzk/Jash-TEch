import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { request, setSessionExpiredHandler } from '../api';
import Layout from './Layout';
import AuthPage from './pages/AuthPage';

// The admin dashboard, mounted at /admin. Only admin accounts can sign in.
export default function AdminApp() {
  // undefined = still checking, null = signed out, object = signed in
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    document.title = 'JashTech Admin';
    setSessionExpiredHandler(() => setUser(null));
    request('/auth/me').then((data) => setUser(data.user)).catch(() => setUser(null));
  }, []);

  if (user === undefined) return <div className="loading">Loading JashTech…</div>;

  return (
    <Routes>
      <Route path="signin" element={user ? <Navigate to="/admin" replace /> : <AuthPage onAuth={setUser} />} />
      <Route path="*" element={user ? <Layout user={user} onSignout={() => setUser(null)} /> : <Navigate to="/admin/signin" replace />} />
    </Routes>
  );
}
