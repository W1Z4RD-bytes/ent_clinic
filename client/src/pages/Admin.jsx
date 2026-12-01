import { useEffect, useState } from 'react';
import { api, usePageTitle } from '../api.js';
import { readToken, saveToken, staffApi, can, ROLE_LABELS } from './admin/session.js';
import SignIn from './admin/SignIn.jsx';
import ChangePassword from './admin/ChangePassword.jsx';
import Requests from './admin/Requests.jsx';
import StaffAccounts from './admin/StaffAccounts.jsx';
import DayRegister from './admin/DayRegister.jsx';
import Surgeries from './admin/Surgeries.jsx';
import WhoOwes from './admin/WhoOwes.jsx';
import Reports from './admin/Reports.jsx';

// Staff page. Each staff member signs in with their own account; what they
// can see depends on their role (manager, receptionist or doctor).
export default function Admin() {
  usePageTitle('Staff');
  const [state, setState] = useState({ loading: true, user: null, needsSetup: false, error: '' });
  const [tab, setTab] = useState('');

  useEffect(() => {
    (async () => {
      try {
        if (readToken()) {
          try {
            const user = await staffApi('/auth/me');
            return setState({ loading: false, user, needsSetup: false, error: '' });
          } catch {
            saveToken('');
          }
        }
        const { needsSetup } = await api('/auth/status');
        setState({ loading: false, user: null, needsSetup, error: '' });
      } catch (err) {
        setState({ loading: false, user: null, needsSetup: false, error: err.message });
      }
    })();
  }, []);

  function signedIn({ token, user }) {
    saveToken(token);
    setState({ loading: false, user, needsSetup: false, error: '' });
    setTab('');
  }

  async function signOut() {
    try { await staffApi('/auth/logout', { method: 'POST' }); } catch { /* already signed out */ }
    saveToken('');
    setState({ loading: false, user: null, needsSetup: false, error: '' });
  }

  const { loading, user, needsSetup, error } = state;

  if (loading) return <section className="section"><div className="container"><p className="muted">Loading…</p></div></section>;
  if (error) return <section className="section"><div className="container"><p className="error">{error}</p></div></section>;
  if (!user) return <SignIn needsSetup={needsSetup} onSignedIn={signedIn} />;

  const updateUser = (u) => setState((s) => ({ ...s, user: u }));

  if (user.mustChangePassword) {
    return (
      <section className="section">
        <div className="container narrow">
          <ChangePassword forced onChanged={updateUser} />
          <p className="center"><button className="btn btn-ghost" onClick={signOut}>Sign out</button></p>
        </div>
      </section>
    );
  }

  const tabs = [
    can(user, 'register.view') && ['register', 'Day register'],
    can(user, 'surgery.view') && ['surgeries', 'Surgeries'],
    can(user, 'owing.view') && ['owing', 'Who owes'],
    can(user, 'reports.view') && ['reports', 'Reports'],
    can(user, 'requests.view') && ['requests', 'Website requests'],
    can(user, 'users.manage') && ['staff', 'Staff accounts'],
    ['account', 'My account'],
  ].filter(Boolean);
  const current = tabs.some(([id]) => id === tab) ? tab : tabs[0][0];

  return (
    <section className="section">
      <div className="container">
        <div className="admin-head">
          <div>
            <h1>Staff</h1>
            <p className="muted small">Signed in as {user.name} ({ROLE_LABELS[user.role]})</p>
          </div>
          <div className="admin-actions no-print">
            <button className="btn btn-ghost" onClick={signOut}>Sign out</button>
          </div>
        </div>
        <nav className="filters admin-tabs" aria-label="Staff sections">
          {tabs.map(([id, label]) => (
            <button key={id} className={`chip ${current === id ? 'active' : ''}`} aria-current={current === id ? 'page' : undefined}
              onClick={() => setTab(id)}>{label}</button>
          ))}
        </nav>
        {current === 'register' && <DayRegister user={user} />}
        {current === 'surgeries' && <Surgeries user={user} />}
        {current === 'owing' && <WhoOwes user={user} />}
        {current === 'reports' && <Reports />}
        {current === 'requests' && <Requests />}
        {current === 'staff' && <StaffAccounts me={user} />}
        {current === 'account' && (
          <div className="narrow">
            <ChangePassword onChanged={updateUser} />
          </div>
        )}
      </div>
    </section>
  );
}
