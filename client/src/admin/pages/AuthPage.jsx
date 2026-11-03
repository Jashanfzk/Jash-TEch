import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fieldErrors, request } from '../../api';

// Staff sign in. Sign up only exists to create the very first (admin) account.
export default function AuthPage({ mode, onAuth }) {
  const isSignup = mode === 'signup';
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);

  useEffect(() => {
    request('/auth/setup').then((data) => setNeedsSetup(data.needsSetup)).catch(() => {});
  }, []);

  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setErrors({});
    setSubmitting(true);
    try {
      const body = isSignup ? form : { email: form.email, password: form.password };
      const data = await request(`/auth/${mode}`, { method: 'POST', body });
      onAuth(data.user);
    } catch (err) {
      setError(err.message);
      setErrors(fieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand-mark">J</div>
        <h1>{isSignup ? 'Set up your store' : 'Staff sign in'}</h1>
        <p className="muted">
          {isSignup ? 'Create the admin account. You can add staff accounts afterwards.' : 'Sign in to the JashTech dashboard.'}
        </p>
        {isSignup && !needsSetup && (
          <div className="error" role="alert">This store is already set up. Ask an admin to create your staff account.</div>
        )}
        {error && <div className="error" role="alert">{error}</div>}
        <form onSubmit={submit}>
          {isSignup && (
            <label>Full name
              <input required autoComplete="name" value={form.name} onChange={update('name')} />
              {errors.name && <span className="field-error">{errors.name}</span>}
            </label>
          )}
          <label>Email address
            <input required type="email" autoComplete="email" value={form.email} onChange={update('email')} />
            {errors.email && <span className="field-error">{errors.email}</span>}
          </label>
          <label>Password
            <input required minLength={isSignup ? 8 : undefined} type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} value={form.password} onChange={update('password')} />
            {errors.password && <span className="field-error">{errors.password}</span>}
          </label>
          <button className="primary full" disabled={submitting || (isSignup && !needsSetup)}>
            {submitting ? 'Please wait…' : isSignup ? 'Create admin account' : 'Sign in'}
          </button>
        </form>
        <p className="switch">
          {isSignup && <Link to="/admin/signin">Back to sign in</Link>}
          {!isSignup && needsSetup && <>First time here? <Link to="/admin/signup">Set up the admin account</Link></>}
          {!isSignup && !needsSetup && <a href="/">← Back to the store</a>}
        </p>
      </section>
    </main>
  );
}
