import { useState } from 'react';
import { fieldErrors, request } from '../../api';

// Admin sign in. There is no sign-up: admin accounts are created by another admin
// or from the server with `npm run create-admin`.
export default function AuthPage({ onAuth }: { onAuth: (user: any) => void }) {
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setErrors({});
    setSubmitting(true);
    try {
      const data = await request('/auth/signin', { method: 'POST', body: form });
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
        <h1>Admin sign in</h1>
        <p className="muted">Restricted area. Only JashTech admins can sign in here.</p>
        {error && <div className="error" role="alert">{error}</div>}
        <form onSubmit={submit}>
          <label>Email address
            <input required type="email" autoComplete="email" value={form.email} onChange={update('email')} />
            {errors.email && <span className="field-error">{errors.email}</span>}
          </label>
          <label>Password
            <input required type="password" autoComplete="current-password" value={form.password} onChange={update('password')} />
            {errors.password && <span className="field-error">{errors.password}</span>}
          </label>
          <button className="primary full" disabled={submitting}>
            {submitting ? 'Please wait…' : 'Sign in'}
          </button>
        </form>
        <p className="switch"><a href="/">← Back to the store</a></p>
      </section>
    </main>
  );
}
