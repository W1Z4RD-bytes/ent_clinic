import { useState } from 'react';
import FormField from '../../components/FormField.jsx';
import { staffApi } from './session.js';

export default function ChangePassword({ forced, onChanged }) {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError(''); setDone(false);
    if (form.newPassword !== form.confirm) return setError("The two new passwords don't match");
    setBusy(true);
    try {
      const user = await staffApi('/auth/password', {
        method: 'POST', body: { currentPassword: form.currentPassword, newPassword: form.newPassword },
      });
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      setDone(true);
      onChanged?.(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card admin-login">
      <h2>{forced ? 'Choose your own password' : 'Change your password'}</h2>
      {forced && <p className="muted">Your manager set a temporary password. Pick a new one that only you know before you carry on.</p>}
      <form onSubmit={submit} className="form">
        <FormField label={forced ? 'Temporary password' : 'Current password'} name="currentPassword" type="password"
          value={form.currentPassword} onChange={set('currentPassword')} required autoComplete="current-password" />
        <FormField label="New password (at least 8 characters)" name="newPassword" type="password"
          value={form.newPassword} onChange={set('newPassword')} required minLength={8} autoComplete="new-password" />
        <FormField label="New password again" name="confirm" type="password"
          value={form.confirm} onChange={set('confirm')} required autoComplete="new-password" />
        {error && <p className="error" role="alert">{error}</p>}
        {done && !forced && <p className="ok" role="status">Password changed. Other devices have been signed out.</p>}
        <button className="btn btn-primary" disabled={busy}>Save password</button>
      </form>
    </div>
  );
}
