import { useState } from 'react';

// Shown only in the staff preview build: explains the sample data, lists the
// sample sign-ins and lets the viewer start again from fresh sample data.
export const PREVIEW_ACCOUNTS = [
  ['takudzwa', 'manager123', 'Manager'],
  ['rita', 'reception123', 'Receptionist'],
  ['drbara', 'doctor123', 'Doctor'],
];

export default function PreviewNotice() {
  const [busy, setBusy] = useState(false);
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
        <span><strong>Preview with made-up patients.</strong> Changes stay in this browser only.</span>
        <button className="btn btn-ghost btn-sm" onClick={reset} disabled={busy}>Reset sample data</button>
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
