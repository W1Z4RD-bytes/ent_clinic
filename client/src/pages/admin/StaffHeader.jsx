import { Link } from 'react-router-dom';
import { ROLE_LABELS } from './session.js';
import { IS_STAFF_DEMO } from '../../api.js';

// Header for the staff side: the clinic logo, then the staff sections in
// place of the public website links.
export default function StaffHeader({ user, tabs = [], current, onTab, onSignOut }) {
  return (
    <header className="site-header staff-header">
      <div className="container header-inner">
        <Link to={IS_STAFF_DEMO ? '/admin' : '/'} className="brand">
          <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" className="brand-logo" width="48" height="48" />
          <span className="brand-text">
            <strong>The ENT Head &amp; Neck Clinic</strong>
            <small>Staff</small>
          </span>
        </Link>
        {user && (
          <div className="staff-user">
            <span className="small">
              <strong>{user.name}</strong> <span className="muted">· {ROLE_LABELS[user.role]}</span>
            </span>
            <button className="btn btn-ghost btn-sm" onClick={onSignOut}>Sign out</button>
          </div>
        )}
      </div>
      {tabs.length > 0 && (
        <nav className="container staff-nav" aria-label="Staff sections">
          {tabs.map(([id, label]) => (
            <button key={id} className={current === id ? 'active' : ''} aria-current={current === id ? 'page' : undefined}
              onClick={() => onTab(id)}>{label}</button>
          ))}
        </nav>
      )}
    </header>
  );
}
