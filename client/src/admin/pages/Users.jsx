import { useEffect, useState } from 'react';
import { fieldErrors, request } from '../../api';
import { useToast } from '../../components/Toast';

const emptyStaff = { name: '', email: '', password: '', role: 'user' };

// Admin-only page: add staff accounts and promote/demote admins
export default function Users({ currentUser }) {
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState(emptyStaff);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    request('/users').then(setUsers).catch((err) => setError(err.message));
  }, []);

  const changeRole = async (user, role) => {
    try {
      const updated = await request(`/users/${user.id}/role`, { method: 'PATCH', body: { role } });
      setUsers((list) => list.map((u) => (u.id === updated.id ? updated : u)));
      toast(`${updated.name} is now ${role === 'admin' ? 'an admin' : 'a staff member'}`);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const addStaff = async (event) => {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const created = await request('/users', { method: 'POST', body: form });
      setUsers((list) => [...list, created]);
      setForm(emptyStaff);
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
        <div><span className="eyebrow">ACCESS</span><h1>Staff</h1></div>
        <span className="count">{users.length} total</span>
      </div>
      <p className="muted-small intro-text">
        Staff can manage orders and the items they add. Admins can change anything, cancel orders and manage staff.
      </p>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="table-card">
        <table>
          <thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td><strong>{u.name}</strong>{u.id === currentUser.id && <span className="muted-small"> (you)</span>}</td>
                <td>{u.email}</td>
                <td>
                  <select
                    aria-label={`Role for ${u.name}`}
                    value={u.role}
                    disabled={u.id === currentUser.id}
                    onChange={(e) => changeRole(u, e.target.value)}
                  >
                    <option value="user">Staff</option>
                    <option value="admin">Admin</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="form-card">
        <h2>Add a staff account</h2>
        <form className="grid-form" onSubmit={addStaff}>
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
          <label>Role
            <select value={form.role} onChange={update('role')}>
              <option value="user">Staff</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          <div><button className="primary" disabled={saving}>{saving ? 'Creating…' : 'Create account'}</button></div>
        </form>
      </div>
    </section>
  );
}
