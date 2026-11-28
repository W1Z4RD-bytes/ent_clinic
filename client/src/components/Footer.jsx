import { Link } from 'react-router-dom';
import { useSettings } from '../SettingsContext.jsx';
import { telHref } from '../tel.js';

export default function Footer() {
  const s = useSettings();
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div>
          <h4>The ENT Head &amp; Neck Clinic</h4>
          <p>{s.tagline}</p>
        </div>
        <div>
          <h4>Visit us</h4>
          <p>{[s.address, s.city, s.country].filter(Boolean).join(', ')}</p>
          {s.landmark && <p>{s.landmark}</p>}
          {s.mapLinkUrl && <p><a href={s.mapLinkUrl} target="_blank" rel="noreferrer">Get directions</a></p>}
          {s.phone && <p>Phone: <a href={telHref(s.phone)}>{s.phone}</a>{s.altPhone && <> / <a href={telHref(s.altPhone)}>{s.altPhone}</a></>}</p>}
          {s.email && <p>Email: <a href={`mailto:${s.email}`}>{s.email}</a></p>}
        </div>
        <div>
          <h4>Opening hours</h4>
          {(s.hours || []).map((h) => <p key={h.days}>{h.days}: {h.time}</p>)}
        </div>
        <div>
          <h4>Quick links</h4>
          <p><Link to="/services">What we treat</Link></p>
          <p><Link to="/patient-info">Patient information</Link></p>
          <p><Link to="/referrals">Refer a patient</Link></p>
        </div>
      </div>
      <div className="container footer-bottom">
        <p>© {new Date().getFullYear()} The ENT Head &amp; Neck Clinic. Information on this site is general and does not replace a consultation.</p>
      </div>
    </footer>
  );
}
