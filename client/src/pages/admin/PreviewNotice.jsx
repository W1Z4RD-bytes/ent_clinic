import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

// Shown only in the preview build, on both sides: explains the sample data,
// switches between the patient website and the staff side, and lets the
// viewer start again from fresh sample data.
export const PREVIEW_ACCOUNTS = [
  ['takudzwa', 'manager123', 'Manager'],
  ['rita', 'reception123', 'Receptionist'],
  ['drbara', 'doctor123', 'Doctor'],
];

export default function PreviewNotice() {
  const [busy, setBusy] = useState(false);
  const staff = useLocation().pathname.startsWith('/admin');
  async function reset() {
    setBusy(true);
    const { resetStaffDemo } = await import('../../staffDemo.js');
    resetStaffDemo();
    try { sessionStorage.removeItem('ent-staff-token'); } catch { /* not stored */ }
    window.location.reload();
  }
  return (
    <div className="preview-notice">
      <div className="container">
        <span><strong>Preview with made-up data.</strong> Changes stay in this browser only.</span>
        <span className="preview-switch" role="group" aria-label="Switch side">
          <Link to="/" className={`chip ${staff ? '' : 'active'}`} aria-current={staff ? undefined : 'page'}>Patient website</Link>
          <Link to="/admin" className={`chip ${staff ? 'active' : ''}`} aria-current={staff ? 'page' : undefined}>Staff side</Link>
          <button className="btn btn-ghost btn-sm" onClick={reset} disabled={busy}>Reset</button>
        </span>
      </div>
    </div>
  );
}

// Tap a role to fill in its sample sign-in.
export function PreviewAccounts({ onPick }) {
  return (
    <div className="preview-accounts">
      <p className="small muted">Try it as:</p>
      <div className="filters">
        {PREVIEW_ACCOUNTS.map(([username, password, role]) => (
          <button key={username} type="button" className="chip" onClick={() => onPick(username, password)}>
            {role} <span className="muted">({username} / {password})</span>
          </button>
        ))}
      </div>
    </div>
  );
}
