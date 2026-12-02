import { useState } from 'react';
import FormField from '../../components/FormField.jsx';
import { api, IS_STAFF_DEMO } from '../../api.js';
import { PreviewAccounts } from './PreviewNotice.jsx';

// Sign-in form. When there are no accounts yet, it becomes the one-time setup
// form that creates the first manager (needs the ADMIN_KEY from the server).
export default function SignIn({ needsSetup, onSignedIn }) {
  const [form, setForm] = useState({ username: '', password: '', name: '', setupKey: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (needsSetup && form.password !== form.confirm) return setError("The two passwords don't match");
    setBusy(true);
    try {
      const body = needsSetup
        ? { setupKey: form.setupKey, name: form.name, username: form.username, password: form.password }
        : { username: form.username, password: form.password };
      const res = await api(needsSetup ? '/auth/setup' : '/auth/login', { method: 'POST', body: JSON.stringify(body) });
      onSignedIn(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="section">
      <div className="container narrow">
        <div className="card admin-login">
          <h1>{needsSetup ? 'Set up staff accounts' : 'Staff sign in'}</h1>
          <p className="muted">
            {needsSetup
              ? "There are no staff accounts yet. Create the first manager account. You'll need the setup key (ADMIN_KEY in the server settings)."
              : 'Sign in with the username and password your manager gave you.'}
          </p>
          {IS_STAFF_DEMO && !needsSetup && (
            <PreviewAccounts onPick={(username, password) => setForm((f) => ({ ...f, username, password }))} />
          )}
          <form onSubmit={submit} className="form">
            {needsSetup && (
              <>
                <FormField label="Setup key" name="setupKey" type="password" value={form.setupKey} onChange={set('setupKey')} required autoComplete="off" />
                <FormField label="Your full name" name="name" value={form.name} onChange={set('name')} required autoComplete="name" />
              </>
            )}
            <FormField label="Username" name="username" value={form.username} onChange={set('username')} required autoComplete="username" autoCapitalize="none" />
            <FormField label="Password" name="password" type="password" value={form.password} onChange={set('password')} required
              autoComplete={needsSetup ? 'new-password' : 'current-password'} minLength={needsSetup ? 8 : undefined} />
            {needsSetup && (
              <FormField label="Password again" name="confirm" type="password" value={form.confirm} onChange={set('confirm')} required autoComplete="new-password" />
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn btn-primary" disabled={busy}>{needsSetup ? 'Create manager account' : 'Sign in'}</button>
          </form>
        </div>
      </div>
    </section>
  );
}
