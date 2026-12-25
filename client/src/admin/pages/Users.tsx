import { useEffect, useState } from 'react';
import { fieldErrors, request } from '../../api';
import { useToast } from '../../components/Toast';

const emptyAdmin = { name: '', email: '', password: '' };

// Add admin accounts and remove someone's access. Only admins can sign in to the dashboard.
export default function Users({ currentUser }: { currentUser: any }) {
  const toast = useToast();
  const [users, setUsers] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState(emptyAdmin);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    request('/users').then(setUsers).catch((err) => setError(err.message));
  }, []);

  const changeRole = async (user, role) => {
    try {
      const updated = await request(`/users/${user.id}/role`, { method: 'PATCH', body: { role } });
      setUsers((list) => list.map((u) => (u.id === updated.id ? updated : u)));
      toast(role === 'admin' ? `${updated.name} can sign in again` : `${updated.name} no longer has access and was signed out`);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const addAdmin = async (event) => {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const created = await request('/users', { method: 'POST', body: form });
      setUsers((list) => [...list, created]);
      setForm(emptyAdmin);
      toast(`Account created for ${created.name}`);
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <section>
      <div className="section-intro">
        <div><span className="eyebrow">ACCESS</span><h1>Admins</h1></div>
        <span className="count">{users.length} total</span>
      </div>
      <p className="muted-small intro-text">
        Only accounts with admin access can sign in to this dashboard. Set an account to “No access” to lock it out straight away.
      </p>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="table-card">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Access</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td><strong>{u.name}</strong>{u.id === currentUser.id && <span className="muted-small"> (you)</span>}</td>
                <td>{u.email}</td>
                <td>
                  <select
                    aria-label={`Access for ${u.name}`}
                    value={u.role}
                    disabled={u.id === currentUser.id}
                    onChange={(e) => changeRole(u, e.target.value)}
                  >
                    <option value="admin">Admin</option>
                    <option value="user">No access</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="form-card">
        <h2>Add an admin</h2>
        <form className="grid-form" onSubmit={addAdmin}>
          <label>Full name *
            <input required value={form.name} onChange={update('name')} />
            {errors.name && <span className="field-error">{errors.name}</span>}
          </label>
          <label>Email *
            <input required type="email" value={form.email} onChange={update('email')} />
            {errors.email && <span className="field-error">{errors.email}</span>}
          </label>
          <label>Temporary password *
            <input required type="password" minLength={8} autoComplete="new-password" value={form.password} onChange={update('password')} />
            {errors.password && <span className="field-error">{errors.password}</span>}
          </label>
          <div><button className="primary" disabled={saving}>{saving ? 'Creating…' : 'Create admin'}</button></div>
        </form>
      </div>
    </section>
  );
}
