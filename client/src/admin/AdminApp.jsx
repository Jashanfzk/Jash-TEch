import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { request, setSessionExpiredHandler } from '../api';
import Layout from './Layout';
import AuthPage from './pages/AuthPage';

// The staff dashboard, mounted at /admin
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
      <Route path="signin" element={user ? <Navigate to="/admin" replace /> : <AuthPage mode="signin" onAuth={setUser} />} />
      <Route path="signup" element={user ? <Navigate to="/admin" replace /> : <AuthPage mode="signup" onAuth={setUser} />} />
      <Route path="*" element={user ? <Layout user={user} onSignout={() => setUser(null)} /> : <Navigate to="/admin/signin" replace />} />
    </Routes>
  );
}
