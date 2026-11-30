import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useSettings } from '../SettingsContext.jsx';
import { IS_DEMO } from '../api.js';

const links = [
  { to: '/services', label: 'What we treat' },
  { to: '/team', label: 'Our team' },
  { to: '/patient-info', label: 'Patient info' },
  { to: '/referrals', label: 'For doctors' },
  { to: '/contact', label: 'Contact' },
];

export default function Header() {
  const [open, setOpen] = useState(false);
  const settings = useSettings();
  return (
    <header className="site-header">
      {IS_DEMO && <div className="notice-bar">Preview of the new website. Forms won't send anything yet.</div>}
      {settings.movingNotice && <div className="notice-bar">{settings.movingNotice}</div>}
      <div className="container header-inner">
        <Link to="/" className="brand" onClick={() => setOpen(false)}>
          {/* Placeholder logo: replace client/public/logo.svg with the real logo */}
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" className="brand-logo" width="44" height="44" />
          <span className="brand-text">
            <strong>The ENT Head &amp; Neck Clinic</strong>
            <small>Ear · Nose · Throat · Head &amp; Neck Surgery</small>
          </span>
        </Link>
        <button className="menu-toggle" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span /><span /><span />
        </button>
        <nav className={`nav ${open ? 'open' : ''}`}>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} onClick={() => setOpen(false)}>{l.label}</NavLink>
          ))}
          <Link to="/contact#book" className="btn btn-primary nav-cta" onClick={() => setOpen(false)}>Book an appointment</Link>
        </nav>
      </div>
    </header>
  );
}
