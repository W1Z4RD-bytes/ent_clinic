import { useEffect, useState } from 'react';
import FormField from '../../components/FormField.jsx';
import { staffApi } from './session.js';
import { CURRENCIES, PAY_METHODS, VISIT_REASONS, fmt } from './money.js';

// Record one patient visit: find or add the patient, the fee, any medical aid
// claim, and what they paid today.
const EMPTY = {
  reason: 'consultation', notes: '', currency: 'USD', fee: '',
  useAid: false, aidName: '', aidNumber: '', aidSuffix: '', claimAmount: '',
  paidNow: '', method: 'cash',
};

export default function VisitForm({ day, aids, onSaved, onCancel }) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState([]);
  const [patient, setPatient] = useState(null); // chosen existing patient
  const [isNew, setIsNew] = useState(false);
  const [newPatient, setNewPatient] = useState({ name: '', fileNumber: '', phone: '' });
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const setNew = (k) => (e) => setNewPatient((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    if (patient || isNew || query.trim().length < 2) { setMatches([]); return undefined; }
    const t = setTimeout(() => {
      staffApi(`/patients?q=${encodeURIComponent(query.trim())}`).then(setMatches).catch(() => setMatches([]));
    }, 250);
    return () => clearTimeout(t);
  }, [query, patient, isNew]);

  function choose(p) {
    setPatient(p);
    setMatches([]);
    if (p.medicalAidName) setForm((f) => ({ ...f, useAid: true, aidName: p.medicalAidName, aidNumber: p.medicalAidNumber || '', aidSuffix: p.medicalAidSuffix || '' }));
  }

  function startNew() {
    setIsNew(true);
    setNewPatient((p) => ({ ...p, name: query.trim() }));
  }

  const fee = Number(form.fee) || 0;
  const claim = form.useAid ? Number(form.claimAmount) || 0 : 0;
  const patientShare = Math.max(0, fee - claim);
  const paidNow = Number(form.paidNow) || 0;

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!patient && !isNew) return setError('Find the patient, or add them as a new patient');
    setBusy(true);
    try {
      const visit = await staffApi('/visits', {
        method: 'POST',
        body: {
          day,
          ...(patient ? { patientId: patient._id } : { patient: newPatient }),
          reason: form.reason, notes: form.notes, currency: form.currency, fee,
          medicalAid: form.useAid ? { name: form.aidName, memberNumber: form.aidNumber, memberSuffix: form.aidSuffix, claimAmount: claim } : undefined,
          payment: paidNow > 0 ? { amount: paidNow, method: form.method } : undefined,
        },
      });
      onSaved(visit);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form register-form" onSubmit={submit}>
      <h3>Add a patient visit</h3>

      {!patient && !isNew && (
        <div className="patient-search">
          <FormField label="Find the patient (name, file number or phone)" name="patient-search" value={query}
            onChange={(e) => setQuery(e.target.value)} autoComplete="off" autoFocus />
          {matches.length > 0 && (
            <ul className="match-list">
              {matches.map((p) => (
                <li key={p._id}>
                  <button type="button" onClick={() => choose(p)}>
                    <strong>{p.name}</strong>
                    <span className="muted small">{[p.fileNumber && `File ${p.fileNumber}`, p.phone, p.medicalAidName].filter(Boolean).join(' · ')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="btn btn-ghost" onClick={startNew}>New patient</button>
        </div>
      )}

      {patient && (
        <p className="chosen">
          <strong>{patient.name}</strong>{patient.fileNumber && <span className="muted"> · File {patient.fileNumber}</span>}
          {' '}<button type="button" className="link-btn" onClick={() => { setPatient(null); setForm(EMPTY); }}>Change</button>
        </p>
      )}

      {isNew && (
        <fieldset className="form-grid">
          <legend>New patient <button type="button" className="link-btn" onClick={() => setIsNew(false)}>Search instead</button></legend>
          <FormField label="Full name" name="np-name" value={newPatient.name} onChange={setNew('name')} required />
          <FormField label="File number" name="np-file" value={newPatient.fileNumber} onChange={setNew('fileNumber')} />
          <FormField label="Phone" name="np-phone" type="tel" value={newPatient.phone} onChange={setNew('phone')} />
        </fieldset>
      )}

      <div className="form-grid">
        <FormField label="Reason" name="v-reason" as="select" value={form.reason} onChange={set('reason')}>
          {Object.entries(VISIT_REASONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </FormField>
        <FormField label="Currency" name="v-currency" as="select" value={form.currency} onChange={set('currency')}>
          {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </FormField>
        <FormField label="Fee" name="v-fee" type="number" inputMode="decimal" min="0" step="0.01" value={form.fee} onChange={set('fee')} required />
      </div>

      <label className="check">
        <input type="checkbox" checked={form.useAid} onChange={set('useAid')} /> Medical aid is paying some or all of this
      </label>
      {form.useAid && (
        <div className="form-grid">
          <FormField label="Medical aid" name="v-aid" value={form.aidName} onChange={set('aidName')} required list="aid-names" />
          <datalist id="aid-names">{aids.map((a) => <option key={a} value={a} />)}</datalist>
          <div className="member-no">
            <FormField label="Member number" name="v-aid-no" value={form.aidNumber} onChange={set('aidNumber')} />
            <FormField label="Suffix" name="v-aid-suffix" value={form.aidSuffix} onChange={set('aidSuffix')} maxLength={10}
              placeholder="00" title="00 for the main member, 01, 02 and so on for dependants" />
          </div>
          <FormField label="Amount to claim from aid" name="v-claim" type="number" inputMode="decimal" min="0" step="0.01" max={fee || undefined}
            value={form.claimAmount} onChange={set('claimAmount')} required />
        </div>
      )}

      <p className="muted small">
        Patient pays: <strong>{fmt(patientShare, form.currency)}</strong>
        {form.useAid && claim > 0 && <> · Medical aid pays: {fmt(claim, form.currency)}</>}
      </p>

      <div className="form-grid">
        <FormField label="Patient paid today" name="v-paid" type="number" inputMode="decimal" min="0" step="0.01" max={patientShare}
          value={form.paidNow} onChange={set('paidNow')} placeholder="0.00" />
        <FormField label="Paid by" name="v-method" as="select" value={form.method} onChange={set('method')}>
          {Object.entries(PAY_METHODS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </FormField>
      </div>
      {paidNow < patientShare && fee > 0 && (
        <p className="muted small">They'll still owe {fmt(patientShare - paidNow, form.currency)}.</p>
      )}

      <FormField label="Notes (optional)" name="v-notes" value={form.notes} onChange={set('notes')} maxLength={500} />

      {error && <p className="error" role="alert">{error}</p>}
      <div className="admin-actions">
        <button className="btn btn-primary" disabled={busy}>Save visit</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
