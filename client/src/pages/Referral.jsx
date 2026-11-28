import { useState } from 'react';
import { api, usePageTitle } from '../api.js';
import { useSettings } from '../SettingsContext.jsx';
import PageHero from '../components/PageHero.jsx';
import FormField from '../components/FormField.jsx';
import { telHref } from '../tel.js';

export default function Referral() {
  usePageTitle('Refer a patient');
  const s = useSettings();
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');

  async function onSubmit(e) {
    e.preventDefault();
    setStatus('sending');
    setError('');
    const form = e.currentTarget;
    try {
      await api('/referrals', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
      form.reset();
      setStatus('sent');
    } catch (err) {
      setError(err.message);
      setStatus('idle');
    }
  }

  return (
    <>
      <PageHero eyebrow="For doctors" title="Refer a patient">
        We welcome referrals from GPs, paediatricians, dentists and other specialists.
      </PageHero>
      <section className="section">
        <div className="container two-col">
          <div className="card">
            {status === 'sent' ? (
              <div className="success">
                <h3>Referral received. Thank you.</h3>
                <p>We'll contact your patient to arrange an appointment and keep you updated.</p>
                <button className="btn btn-ghost" onClick={() => setStatus('idle')}>Send another referral</button>
              </div>
            ) : (
              <form onSubmit={onSubmit} className="form">
                <h2>Referring doctor</h2>
                <FormField label="Doctor's name" name="doctorName" required />
                <FormField label="Practice" name="practice" />
                <FormField label="Phone" name="doctorPhone" type="tel" required />
                <FormField label="Email" name="doctorEmail" type="email" />
                <h2 className="mt">Patient</h2>
                <FormField label="Patient's name" name="patientName" required />
                <FormField label="Patient's phone" name="patientPhone" type="tel" />
                <FormField label="Urgency" name="urgency" as="select" defaultValue="routine">
                  <option value="routine">Routine</option>
                  <option value="soon">Soon (within 2 weeks)</option>
                  <option value="urgent">Urgent (suspected cancer or airway concern)</option>
                </FormField>
                <FormField label="Clinical notes" name="clinicalNotes" as="textarea" rows={5} placeholder="Reason for referral, relevant history, investigations" />
                {error && <p className="error">{error}</p>}
                <button className="btn btn-primary btn-lg block" disabled={status === 'sending'}>
                  {status === 'sending' ? 'Sending…' : 'Send referral'}
                </button>
              </form>
            )}
          </div>
          <aside className="card sticky">
            <h3>Urgent referrals</h3>
            <p>For urgent cases, please also phone us so we can see your patient as soon as possible.</p>
            {s.phone && <a className="btn btn-primary block" href={telHref(s.phone)}>Call {s.phone}</a>}
            <h3 className="mt">We see patients for</h3>
            <ul className="check-list">
              <li>Ear, hearing and balance problems</li>
              <li>Nose and sinus disease</li>
              <li>Throat, voice and airway problems</li>
              <li>Thyroid, neck lumps and salivary glands</li>
              <li>Head and neck cancer</li>
              <li>Children's ENT</li>
            </ul>
          </aside>
        </div>
      </section>
    </>
  );
}
