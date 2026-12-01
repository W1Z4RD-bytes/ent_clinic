import { useState } from 'react';
import FormField from '../../components/FormField.jsx';
import { staffApi } from './session.js';
import PatientPicker, { EMPTY_PICK, pickToBody } from './PatientPicker.jsx';
import { CURRENCIES, PAY_METHODS, VISIT_REASONS, fmt, todayHarare } from './money.js';

// Record a patient visit (kind="visit") or open a surgery account
// (kind="surgery"): the patient, the fee, any medical aid claim, and what
// they paid today.
const EMPTY = {
  reason: 'consultation', notes: '', currency: 'USD', fee: '',
  procedure: '', hospital: '', surgeon: '', surgeryDay: '', time: '', authNumber: '',
  useAid: false, aidName: '', aidNumber: '', aidSuffix: '', claimAmount: '',
  paidNow: '', method: 'cash',
};

export default function VisitForm({ kind = 'visit', day, aids, onSaved, onCancel }) {
  const isSurgery = kind === 'surgery';
  const [pick, setPick] = useState(EMPTY_PICK);
  const [form, setForm] = useState(() => ({ ...EMPTY, surgeryDay: todayHarare() }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  function chosen(p) {
    if (p.medicalAidName) {
      setForm((f) => ({ ...f, useAid: true, aidName: p.medicalAidName, aidNumber: p.medicalAidNumber || '', aidSuffix: p.medicalAidSuffix || '' }));
    }
  }

  const fee = Number(form.fee) || 0;
  const claim = form.useAid ? Number(form.claimAmount) || 0 : 0;
  const patientShare = Math.max(0, fee - claim);
  const paidNow = Number(form.paidNow) || 0;
  const isBooking = isSurgery && form.surgeryDay > todayHarare();

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!pick.patient && !pick.isNew) return setError('Find the patient, or add them as a new patient');
    setBusy(true);
    try {
      const common = {
        ...pickToBody(pick),
        notes: form.notes, currency: form.currency, fee,
        medicalAid: form.useAid ? { name: form.aidName, memberNumber: form.aidNumber, memberSuffix: form.aidSuffix, claimAmount: claim } : undefined,
        payment: paidNow > 0 ? { amount: paidNow, method: form.method } : undefined,
      };
      const saved = isSurgery
        ? await staffApi('/surgeries', {
          method: 'POST',
          body: { ...common, day: form.surgeryDay, time: form.time, authNumber: form.authNumber, procedure: form.procedure, hospital: form.hospital, surgeon: form.surgeon },
        })
        : await staffApi('/visits', { method: 'POST', body: { ...common, day, reason: form.reason } });
      onSaved(saved);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form register-form" onSubmit={submit}>
      <h3>{isSurgery ? 'Book a procedure or open a surgery account' : 'Add a patient visit'}</h3>
      {isSurgery && <p className="muted small">Pick a future date to book it. It shows under Upcoming and only counts as owing once it's marked done.</p>}

      <PatientPicker value={pick} onChange={(v) => { setPick(v); if (!v.patient) setForm((f) => ({ ...f, useAid: false, aidName: '', aidNumber: '', aidSuffix: '' })); }} onChosen={chosen} />

      {isSurgery ? (
        <>
          <div className="form-grid">
            <FormField label="Procedure" name="s-procedure" value={form.procedure} onChange={set('procedure')} required maxLength={160} />
            <FormField label="Date of surgery" name="s-day" type="date" value={form.surgeryDay} onChange={set('surgeryDay')} required />
            <FormField label="Time (optional)" name="s-time" type="time" value={form.time} onChange={set('time')} />
          </div>
          <div className="form-grid">
            <FormField label="Hospital (optional)" name="s-hospital" value={form.hospital} onChange={set('hospital')} maxLength={120} />
            <FormField label="Surgeon (optional)" name="s-surgeon" value={form.surgeon} onChange={set('surgeon')} maxLength={120} />
            <FormField label="Aid authorisation number (optional)" name="s-auth" value={form.authNumber} onChange={set('authNumber')} maxLength={60} />
          </div>
        </>
      ) : null}

      <div className="form-grid">
        {!isSurgery && (
          <FormField label="Reason" name="v-reason" as="select" value={form.reason} onChange={set('reason')}>
            {Object.entries(VISIT_REASONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </FormField>
        )}
        <FormField label="Currency" name="v-currency" as="select" value={form.currency} onChange={set('currency')}>
          {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </FormField>
        <FormField label={isSurgery ? (isBooking ? 'Quoted fee (an estimate is fine)' : 'Total fee') : 'Fee'} name="v-fee" type="number" inputMode="decimal" min="0" step="0.01"
          value={form.fee} onChange={set('fee')} required />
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
          <FormField label={isSurgery ? 'Medical aid portion' : 'Amount to claim from aid'} name="v-claim" type="number" inputMode="decimal"
            min="0" step="0.01" max={fee || undefined} value={form.claimAmount} onChange={set('claimAmount')} required />
        </div>
      )}

      <p className="muted small">
        {isSurgery ? 'Copayment' : 'Patient pays'}: <strong>{fmt(patientShare, form.currency)}</strong>
        {form.useAid && claim > 0 && <> · Medical aid pays: {fmt(claim, form.currency)}</>}
      </p>

      <div className="form-grid">
        <FormField label={isSurgery ? 'Deposit paid today' : 'Patient paid today'} name="v-paid" type="number" inputMode="decimal"
          min="0" step="0.01" max={patientShare} value={form.paidNow} onChange={set('paidNow')} placeholder="0.00" />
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
        <button className="btn btn-primary" disabled={busy}>{isSurgery ? (isBooking ? 'Book procedure' : 'Open account') : 'Save visit'}</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
