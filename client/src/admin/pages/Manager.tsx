import { useCallback, useEffect, useRef, useState } from 'react';
import { fieldErrors, request } from '../../api';
import { catalog, toPayload } from '../catalog';
import { useToast } from '../../components/Toast';
import Pagination from '../../components/Pagination';

const capitalize = (text) => text[0].toUpperCase() + text.slice(1);
const StatusPill = ({ status: [label, tone] }) => <span className={`pill ${tone}`}>{label}</span>;

export default function Manager({ type, user }: { type: string; user: any }) {
  const config = catalog[type];
  const toast = useToast();
  const formRef = useRef(null);

  // List state: what to ask the API for, and what came back
  const [params, setParams] = useState({ page: 1, limit: 10, sort: '-createdAt', q: '', filter: '' });
  const [search, setSearch] = useState('');
  const [result, setResult] = useState({ data: [], total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Form state
  const [form, setForm] = useState(config.empty);
  const [editing, setEditing] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Wait until the user stops typing for 300ms before searching
  useEffect(() => {
    const timer = setTimeout(() => {
      setParams((p) => (p.q === search.trim() ? p : { ...p, q: search.trim(), page: 1 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    const query = new URLSearchParams({ page: String(params.page), limit: String(params.limit), sort: params.sort });
    if (params.q) query.set('q', params.q);
    if (params.filter) query.set(config.filter.key, params.filter);
    try {
      setResult(await request(`/${type}?${query}`));
      setLoadError('');
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setLoading(false);
    }
  }, [params, type, config.filter.key]);

  useEffect(() => { load(); }, [load]);

  const setParam = (key) => (e) => setParams((p) => ({ ...p, [key]: e.target.value, page: 1 }));

  const canModify = (item) => user.role === 'admin' || (item.createdBy?._id ?? item.createdBy) === user.id;

  const resetForm = () => {
    setEditing(null);
    setForm(config.empty);
    setErrors({});
  };

  const startEdit = (item) => {
    setEditing(item);
    setForm(Object.fromEntries(Object.keys(config.empty).map((key) => [key, item[key] ?? config.empty[key]])));
    setErrors({});
    formRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const url = editing ? `/${type}/${editing._id}` : `/${type}`;
      await request(url, { method: editing ? 'PUT' : 'POST', body: toPayload(config, form) });
      toast(`${capitalize(config.label)} ${editing ? 'updated' : 'added'}`);
      const wasEditing = editing;
      resetForm();
      // New items appear first, so jump back to page 1 to show them
      if (!wasEditing && params.page !== 1) setParams((p) => ({ ...p, page: 1 }));
      else load();
    } catch (err) {
      setErrors(fieldErrors(err));
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item) => {
    if (!window.confirm(`Delete "${item[config.nameKey]}"? This cannot be undone.`)) return;
    try {
      await request(`/${type}/${item._id}`, { method: 'DELETE' });
      toast(`${capitalize(config.label)} deleted`);
      if (editing?._id === item._id) resetForm();
      // Deleting the last row of a page: step back a page instead of showing an empty one
      if (result.data.length === 1 && params.page > 1) setParams((p) => ({ ...p, page: p.page - 1 }));
      else load();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const filtered = params.q || params.filter;

  return (
    <section className="manager">
      <div className="section-intro">
        <div><span className="eyebrow">CATALOG</span><h1>{config.title}</h1></div>
        <span className="count">{result.total} {filtered ? 'matching' : 'total'}</span>
      </div>

      <div className="toolbar">
        <input type="search" placeholder={`Search ${type}…`} aria-label={`Search ${type}`} value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label={config.filter.label} value={params.filter} onChange={setParam('filter')}>
          {config.filter.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <select aria-label="Sort by" value={params.sort} onChange={setParam('sort')}>
          {config.sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      {loadError && <div className="error" role="alert">{loadError} <button type="button" className="text-button" onClick={load}>Retry</button></div>}

      <div className={`table-card${loading ? ' is-loading' : ''}`} aria-busy={loading}>
        <table>
          <thead>
            <tr>
              {config.columns.map((c) => <th key={c.label}>{c.label}</th>)}
              <th>Status</th>
              <th>Added by</th>
              <th><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {result.data.map((item) => (
              <tr key={item._id} className={editing?._id === item._id ? 'editing' : ''}>
                {config.columns.map((c) => <td key={c.label}>{c.render(item)}</td>)}
                <td>
                  <StatusPill status={config.status(item)} />
                </td>
                <td>{item.createdBy?.name ?? '—'}</td>
                <td className="actions">
                  {canModify(item) ? (
                    <>
                      <button type="button" className="text-button" onClick={() => startEdit(item)}>Edit</button>
                      <button type="button" className="text-button danger" onClick={() => remove(item)}>Delete</button>
                    </>
                  ) : <span className="muted-small">View only</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && !result.data.length && (
          <p className="empty">{filtered ? `No ${type} match your search.` : `No ${type} yet. Add your first one below.`}</p>
        )}
        {loading && !result.data.length && <p className="empty">Loading {type}…</p>}
      </div>

      <Pagination page={params.page} totalPages={result.totalPages} onChange={(page) => setParams((p) => ({ ...p, page }))} />

      <div className="form-card" ref={formRef}>
        <h2>{editing ? `Edit ${config.label}` : `Add a ${config.label}`}</h2>
        <form className="grid-form" onSubmit={save}>
          {config.fields.map((field) => (
            <label key={field.key} className={field.wide ? 'wide' : ''}>
              {field.label}{field.required && ' *'}
              <input
                required={field.required}
                type={field.type ?? 'text'}
                step={field.step}
                min={field.type === 'number' ? 0 : undefined}
                placeholder={field.placeholder}
                value={form[field.key] ?? ''}
                aria-invalid={Boolean(errors[field.key])}
                onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}
              />
              {errors[field.key] && <span className="field-error">{errors[field.key]}</span>}
            </label>
          ))}
          {config.toggle && (
            <label className="check">
              <input type="checkbox" checked={form[config.toggle.key]} onChange={(e) => setForm({ ...form, [config.toggle.key]: e.target.checked })} />
              {config.toggle.label}
            </label>
          )}
          <div>
            <button className="primary" disabled={saving}>
              {saving ? 'Saving…' : `${editing ? 'Update' : 'Add'} ${config.label}`}
            </button>
            {editing && <button type="button" className="secondary" onClick={resetForm}>Cancel</button>}
          </div>
        </form>
      </div>
    </section>
  );
}
