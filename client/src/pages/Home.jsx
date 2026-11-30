import { Link } from 'react-router-dom';
import { useApi, usePageTitle } from '../api.js';
import { useSettings } from '../SettingsContext.jsx';
import { telHref } from '../tel.js';

const areas = [
  { key: 'Ear', title: 'Ear', text: 'Hearing loss, ear infections, tinnitus and dizziness.', icon: '👂' },
  { key: 'Nose & Sinus', title: 'Nose & Sinus', text: 'Sinusitis, blocked nose, deviated septum and nosebleeds.', icon: '👃' },
  { key: 'Throat', title: 'Throat', text: 'Tonsils, snoring and sleep apnoea, voice and swallowing.', icon: '🗣️' },
  { key: 'Head & Neck', title: 'Head & Neck', text: 'Thyroid surgery, neck lumps, salivary glands and cancer care.', icon: '🩺' },
  { key: 'Children', title: "Children's ENT", text: 'Glue ear, grommets, tonsils and hearing tests for kids.', icon: '🧒' },
];

const steps = [
  { n: 1, title: 'Book', text: 'Call, WhatsApp or send a request online. A GP referral is welcome but not always needed.' },
  { n: 2, title: 'Consultation', text: 'Your surgeon listens, examines you and may use a small camera for a closer look.' },
  { n: 3, title: 'Your plan', text: 'We explain your options clearly, from medication to surgery, so you can decide together.' },
  { n: 4, title: 'Recovery', text: 'Clear aftercare instructions and follow-up visits until you are well.' },
];

export default function Home() {
  usePageTitle('');
  const s = useSettings();
  const { data: articles } = useApi('/articles?type=article', []);
  const { data: team } = useApi('/team', []);
  const surgeons = (team || []).filter((t) => /surgeon/i.test(t.role));

  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div>
            <p className="eyebrow">Specialist ENT, Head &amp; Neck Surgery</p>
            <h1>Expert care for your ears, nose, throat, head and neck</h1>
            <p className="lead">{s.tagline}</p>
            <div className="hero-actions">
              <Link to="/contact#book" className="btn btn-primary btn-lg">Book an appointment</Link>
              <Link to="/services" className="btn btn-ghost btn-lg">What we treat</Link>
            </div>
            <ul className="hero-points">
              <li>Adults and children</li>
              <li>All medical aids accepted</li>
              <li>GP referrals welcome</li>
            </ul>
          </div>
          <div className="hero-card">
            <h3>Visit us</h3>
            <p>{[s.address, s.city].filter(Boolean).join(', ')}</p>
            {s.landmark && <p className="landmark">{s.landmark}</p>}
            {(s.hours || []).slice(0, 2).map((h) => <p key={h.days}><strong>{h.days}</strong><br />{h.time}</p>)}
            {s.phone && <a className="btn btn-primary" href={telHref(s.phone)}>Call {s.phone}</a>}
            {s.mapLinkUrl && <a className="btn btn-ghost block" href={s.mapLinkUrl} target="_blank" rel="noreferrer">Get directions</a>}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow">What we treat</p>
            <h2>Care for every part of the head and neck</h2>
          </div>
          <div className="grid areas">
            {areas.map((a) => (
              <Link key={a.key} to={`/services?category=${encodeURIComponent(a.key)}`} className="card area-card">
                <span className="area-icon" aria-hidden="true">{a.icon}</span>
                <h3>{a.title}</h3>
                <p>{a.text}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section alt">
        <div className="container">
          <div className="section-head">
            <p className="eyebrow">Your visit</p>
            <h2>What to expect</h2>
          </div>
          <ol className="steps">
            {steps.map((st) => (
              <li key={st.n}>
                <span className="step-n">{st.n}</span>
                <h3>{st.title}</h3>
                <p>{st.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {surgeons.length === 1 && (
        <section className="section">
          <div className="container">
            <div className="card featured-surgeon">
              <div className="avatar lg">{surgeons[0].photoUrl ? <img src={surgeons[0].photoUrl} alt={surgeons[0].name} /> : <span>{initials(surgeons[0].name)}</span>}</div>
              <div>
                <p className="eyebrow">Your surgeon</p>
                <h2>{surgeons[0].name}</h2>
                <p className="role">{surgeons[0].role}</p>
                {surgeons[0].bio && <p>{surgeons[0].bio}</p>}
                <Link to="/team" className="btn btn-ghost">More about Dr Bara</Link>
              </div>
            </div>
          </div>
        </section>
      )}

      {surgeons.length > 1 && (
        <section className="section">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Our surgeons</p>
              <h2>Experienced specialists you can trust</h2>
            </div>
            <div className="grid team-grid">
              {surgeons.map((m) => (
                <div key={m._id} className="card team-card">
                  <div className="avatar">{m.photoUrl ? <img src={m.photoUrl} alt={m.name} /> : <span>{initials(m.name)}</span>}</div>
                  <h3>{m.name}</h3>
                  <p className="muted">{m.role}</p>
                </div>
              ))}
            </div>
            <p className="center"><Link to="/team" className="btn btn-ghost">Meet the team</Link></p>
          </div>
        </section>
      )}

      {articles?.length > 0 && (
        <section className="section alt">
          <div className="container">
            <div className="section-head">
              <p className="eyebrow">Health advice</p>
              <h2>Advice from Dr Bara</h2>
            </div>
            <div className="grid articles">
              {articles.slice(0, 3).map((a) => (
                <Link key={a._id} to={`/patient-info/${a.slug}`} className="card">
                  <h3>{a.title}</h3>
                  <p>{a.excerpt}</p>
                  <span className="card-link">Read more →</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="cta-band">
        <div className="container cta-inner">
          <div>
            <h2>Are you a doctor referring a patient?</h2>
            <p>Send us a referral online and we will contact your patient to arrange an appointment.</p>
          </div>
          <Link to="/referrals" className="btn btn-light btn-lg">Refer a patient</Link>
        </div>
      </section>
    </>
  );
}

export function initials(name = '') {
  return name.replace(/\[|\]/g, '').replace(/^Dr\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'Dr';
}
