import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api, usePageTitle } from '../api.js';
import { useSettings } from '../SettingsContext.jsx';
import PageHero from '../components/PageHero.jsx';
import FormField from '../components/FormField.jsx';
import { telHref } from '../tel.js';

export default function Contact() {
  usePageTitle('Contact & bookings');
  const s = useSettings();
  const { hash } = useLocation();
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    if (hash) document.querySelector(hash)?.scrollIntoView({ behavior: 'smooth' });
  }, [hash]);

  async function onSubmit(e) {
    e.preventDefault();
    setStatus('sending');
    setError('');
    const form = e.currentTarget;
    try {
      await api('/appointments', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      form.reset();
      setStatus('sent');
    } catch (err) {
      setError(err.message);
      setStatus('idle');
    }
  }

  return (
    <>
      <PageHero eyebrow="Get in touch" title="Contact & bookings">
        Call, WhatsApp or send us a request and our team will get back to you to confirm a time.
      </PageHero>
      <section className="section">
        <div className="container two-col">
          <div>
            <div className="card contact-card">
              <h2>Visit us</h2>
              <p>{[s.address, s.city, s.country].filter(Boolean).join(', ')}</p>
              {s.landmark && <p className="landmark">{s.landmark}</p>}
              {s.mapLinkUrl && <p><a href={s.mapLinkUrl} target="_blank" rel="noreferrer">Get directions in Google Maps →</a></p>}
              {s.phone && <p><strong>Phone:</strong> <a href={telHref(s.phone)}>{s.phone}</a>{s.altPhone && <> or <a href={telHref(s.altPhone)}>{s.altPhone}</a></>}</p>}
              {s.bookingsContact && s.phone && <p className="landmark">For bookings, speak to {s.bookingsContact}, on <a href={telHref(s.phone)}>{s.phone}</a>.</p>}
              {s.whatsapp && <p><strong>WhatsApp:</strong> <a href={`https://wa.me/${s.whatsapp}`} target="_blank" rel="noreferrer">Chat with us on {s.phone}</a></p>}
              {s.email && <p><strong>Email:</strong> <a href={`mailto:${s.email}`}>{s.email}</a></p>}
              <h3>Opening hours</h3>
              <table className="hours"><tbody>
                {(s.hours || []).map((h) => <tr key={h.days}><td>{h.days}</td><td>{h.time}</td></tr>)}
              </tbody></table>
              {s.emergencyNote && <p className="note">{s.emergencyNote}</p>}
            </div>
            <div className="map">
              {s.mapEmbedUrl
                ? <iframe title="Map" src={s.mapEmbedUrl} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
                : <div className="map-placeholder">
                    <div>
                      <p><strong>{[s.address, s.city].filter(Boolean).join(', ')}</strong>{s.landmark && <><br />{s.landmark}</>}</p>
                      {s.mapLinkUrl && <a className="btn btn-primary" href={s.mapLinkUrl} target="_blank" rel="noreferrer">Open in Google Maps</a>}
                    </div>
                  </div>}
            </div>
          </div>

          <div className="card" id="book">
            <h2>Request an appointment</h2>
            {status === 'sent' ? (
              <div className="success">
                <h3>Thank you, we've received your request.</h3>
                <p>Our team will contact you during working hours to confirm your appointment.</p>
                <button className="btn btn-ghost" onClick={() => setStatus('idle')}>Send another request</button>
              </div>
            ) : (
              <form onSubmit={onSubmit} className="form">
                <FormField label="Full name" name="name" required autoComplete="name" />
                <FormField label="Phone number" name="phone" type="tel" required autoComplete="tel" />
                <FormField label="Email" name="email" type="email" autoComplete="email" />
                <FormField label="Preferred date" name="preferredDate" type="date" />
                <FormField label="Medical aid" name="medicalAid" placeholder="Name of medical aid, or 'cash'" />
                <FormField label="Reason for visit" name="reason" as="textarea" rows={4} placeholder="Briefly describe the problem" />
                {error && <p className="error">{error}</p>}
                <button className="btn btn-primary btn-lg block" disabled={status === 'sending'}>
                  {status === 'sending' ? 'Sending…' : 'Send request'}
                </button>
                <p className="muted small">Please don't use this form for emergencies.</p>
              </form>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
