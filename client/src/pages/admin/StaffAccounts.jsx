import { useEffect, useState } from 'react';
import FormField from '../../components/FormField.jsx';
import { staffApi, ROLE_LABELS, ROLE_HELP } from './session.js';

// Manager only: create staff accounts, change roles, switch accounts off,
// and set temporary passwords.
const EMPTY = { name: '', username: '', role: 'receptionist', password: '' };

export default function StaffAccounts({ me }) {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [resetFor, setResetFor] = useState(null);
  const [tempPassword, setTempPassword] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function load() {
    try { setUsers(await staffApi('/users')); } catch (err) { setError(err.message); }
  }
  useEffect(() => { load(); }, []);

  async function run(fn, message) {
    setError(''); setNotice('');
    try {
      await fn();
      if (message) setNotice(message);
      await load();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    }
  }

  async function create(e) {
    e.preventDefault();
    const ok = await run(() => staffApi('/users', { method: 'POST', body: form }),
      `Account created for ${form.name}. Give them the username "${form.username.trim().toLowerCase()}" and the temporary password. They'll choose their own when they first sign in.`);
    if (ok) { setForm(EMPTY); setAdding(false); }
  }

  const update = (u, body, message) => run(() => staffApi(`/users/${u._id}`, { method: 'PATCH', body }), message);

  async function resetPassword(e, u) {
    e.preventDefault();
    const ok = await update(u, { password: tempPassword },
      `New temporary password set for ${u.name}. They've been signed out and will choose their own password next time.`);
    if (ok) { setResetFor(null); setTempPassword(''); }
  }

  return (
    <>
      <div className="admin-head">
        <h2>Staff accounts</h2>
        {!adding && <button className="btn btn-primary" onClick={() => { setAdding(true); setNotice(''); }}>Add a staff member</button>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="ok" role="status">{notice}</p>}

      {adding && (
        <form className="card form staff-form" onSubmit={create}>
          <h3>New staff member</h3>
          <div className="form-grid">
            <FormField label="Full name" name="new-name" value={form.name} onChange={set('name')} required />
            <FormField label="Username" name="new-username" value={form.username} onChange={set('username')} required
              autoCapitalize="none" autoComplete="off" pattern="[A-Za-z0-9._\-]{3,40}"
              title="3 to 40 letters, numbers, dots, dashes or underscores" />
            <FormField label="Role" name="new-role" as="select" value={form.role} onChange={set('role')} required>
              {Object.entries(ROLE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </FormField>
            <FormField label="Temporary password (at least 8 characters)" name="new-password" type="text" value={form.password}
              onChange={set('password')} required minLength={8} autoComplete="off" />
          </div>
          <p className="muted small">{ROLE_HELP[form.role]}</p>
          <div className="admin-actions">
            <button className="btn btn-primary">Create account</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setAdding(false); setForm(EMPTY); }}>Cancel</button>
          </div>
        </form>
      )}

      <div className="admin-list">
        {users.map((u) => {
          const isMe = u._id === me._id;
          return (
            <article key={u._id} className={`card admin-item staff-item ${u.active ? '' : 'inactive'}`}>
              <div className="admin-item-head">
                <h3>{u.name}{isMe && <span className="muted small"> (you)</span>}</h3>
                <select aria-label={`Role for ${u.name}`} value={u.role} disabled={isMe || !u.active}
                  onChange={(e) => update(u, { role: e.target.value }, `${u.name} is now a ${ROLE_LABELS[e.target.value].toLowerCase()}.`)}>
                  {Object.entries(ROLE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
              <dl>
                <dt>Username</dt><dd>{u.username}</dd>
                <dt>Status</dt>
                <dd>{u.active ? (u.mustChangePassword ? 'Active, still on a temporary password' : 'Active') : 'Switched off'}</dd>
                <dt>Last signed in</dt><dd>{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}</dd>
              </dl>
              {!isMe && (
                <div className="admin-actions staff-actions">
                  {u.active && resetFor !== u._id && (
                    <button className="btn btn-ghost" onClick={() => { setResetFor(u._id); setTempPassword(''); }}>Reset password</button>
                  )}
                  <button className="btn btn-ghost"
                    onClick={() => update(u, { active: !u.active }, u.active ? `${u.name} can no longer sign in.` : `${u.name} can sign in again.`)}>
                    {u.active ? 'Switch off account' : 'Switch account back on'}
                  </button>
                </div>
              )}
              {resetFor === u._id && (
                <form className="form reset-form" onSubmit={(e) => resetPassword(e, u)}>
                  <FormField label="New temporary password (at least 8 characters)" name={`reset-${u._id}`} type="text"
                    value={tempPassword} onChange={(e) => setTempPassword(e.target.value)} required minLength={8} autoComplete="off" />
                  <div className="admin-actions">
                    <button className="btn btn-primary">Set password</button>
                    <button type="button" className="btn btn-ghost" onClick={() => setResetFor(null)}>Cancel</button>
                  </div>
                </form>
              )}
            </article>
          );
        })}
      </div>
    </>
  );
}
