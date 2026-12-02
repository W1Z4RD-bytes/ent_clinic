import { useState } from 'react';
import { staffApi, can } from './session.js';
import { PAY_METHODS, CLAIM_STATUSES, VISIT_REASONS, fmt } from './money.js';

// Mirrors the server rule: managers can change anything; others only what
// they entered themselves, on the same day.
export function mayChange(user, doc, today) {
  if (can(user, 'records.change')) return true;
  const by = doc.createdBy?._id || doc.createdBy;
  return by === user._id && doc.createdAt && dayInHarare(doc.createdAt) === today;
}
const dayInHarare = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Harare', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(d));

// A visit or a surgery account, with its claim and payments.
export default function VisitCard({ visit, kind = 'visit', user, today, onChange, onRemoved, onlyPaymentsOn }) {
  const v = visit;
  const base = `/${kind === 'surgery' ? 'surgeries' : 'visits'}/${v._id}`;
  const changePerm = kind === 'surgery' ? 'surgery.open' : 'visits.record';
  const m = v.money;
  const aid = v.medicalAid || {};
  const hasAid = aid.name && aid.claimAmount > 0;
  const [paying, setPaying] = useState(false);
  const [pay, setPay] = useState({ amount: '', method: 'cash' });
  const [partAmount, setPartAmount] = useState('');
  const [askPart, setAskPart] = useState(false);
  const [error, setError] = useState('');

  async function run(fn) {
    setError('');
    try { return await fn(); } catch (err) { setError(err.message); return null; }
  }

  async function addPayment(e) {
    e.preventDefault();
    const updated = await run(() => staffApi(`${base}/payments`, { method: 'POST', body: { amount: Number(pay.amount), method: pay.method } }));
    if (updated) { onChange(updated); setPaying(false); setPay({ amount: '', method: 'cash' }); }
  }

  async function setClaim(status, amountReceived) {
    if (status === 'part_paid' && amountReceived === undefined) { setAskPart(true); return; }
    const updated = await run(() => staffApi(`${base}/claim`, { method: 'PATCH', body: { status, amountReceived } }));
    if (updated) { onChange(updated); setAskPart(false); setPartAmount(''); }
  }

  const [waiving, setWaiving] = useState(false);
  const [waive, setWaive] = useState({ amount: '', reason: '' });
  async function addWaiver(e) {
    e.preventDefault();
    const updated = await run(() => staffApi(`${base}/waivers`, { method: 'POST', body: { amount: Number(waive.amount), reason: waive.reason } }));
    if (updated) { onChange(updated); setWaiving(false); setWaive({ amount: '', reason: '' }); }
  }
  async function removeWaiver(w) {
    const updated = await run(() => staffApi(`${base}/waivers/${w._id}`, { method: 'DELETE' }));
    if (updated) onChange(updated);
  }

  async function removePayment(p) {
    const updated = await run(() => staffApi(`${base}/payments/${p._id}`, { method: 'DELETE' }));
    if (updated) onChange(updated);
  }

  const [confirmDelete, setConfirmDelete] = useState(false);
  async function removeVisit() {
    const ok = await run(() => staffApi(base, { method: 'DELETE' }));
    if (ok) onRemoved(v._id);
  }

  const payments = onlyPaymentsOn ? v.payments.filter((p) => p.day === onlyPaymentsOn) : v.payments;
  const booking = kind === 'surgery' ? (v.status || 'done') : 'done';
  const status = booking !== 'done' ? booking : m.patientOwes > 0 ? 'owes' : 'settled';
  const aidDue = m.aidOutstanding > 0;
  const paidSoFar = m.patientPaid;

  const [resched, setResched] = useState(false);
  const [when, setWhen] = useState({ day: v.day, time: v.time || '' });
  const [confirmCancel, setConfirmCancel] = useState(false);
  async function updateBooking(body) {
    const updated = await run(() => staffApi(`${base}/booking`, { method: 'PATCH', body }));
    if (updated) { setResched(false); setConfirmCancel(false); onChange(updated); }
  }

  return (
    <article className={`card admin-item visit visit-${status}`}>
      <div className="admin-item-head">
        <h3>
          {v.patient?.name || 'Unknown patient'}
          {v.isNewPatient && <span className="tag-new">New</span>}
        </h3>
        <span className={`pill ${status}`}>
          {booking === 'booked' ? `Booked ${v.day}${v.time ? ` ${v.time}` : ''}`
            : booking === 'cancelled' ? 'Cancelled'
              : m.patientOwes > 0 ? `Owes ${fmt(m.patientOwes, v.currency)}` : aidDue ? 'Patient paid up' : 'Settled'}
        </span>
      </div>
      <p className="muted small">
        {kind === 'surgery'
          ? <><strong>{v.procedure}</strong> · {booking === 'booked' ? 'booked for' : 'surgery'} {v.day}{v.time && ` ${v.time}`}
            {v.hospital && ` at ${v.hospital}`}{v.surgeon && ` · ${v.surgeon}`}{v.authNumber && ` · auth ${v.authNumber}`}</>
          : <>{VISIT_REASONS[v.reason]}{onlyPaymentsOn && ` · visit on ${v.day}`}</>}
        {' '}· entered by {v.createdBy?.name || 'staff'}
        {v.notes && <> · {v.notes}</>}
      </p>
      <dl>
        <dt>{kind === 'surgery' ? (booking === 'booked' ? 'Quoted fee' : 'Total fee') : 'Fee'}</dt><dd>{fmt(v.fee, v.currency)}</dd>
        {hasAid && (
          <>
            <dt>Medical aid</dt>
            <dd>
              {aid.name}{aid.memberNumber && ` (${aid.memberNumber}${aid.memberSuffix ? ` / ${aid.memberSuffix}` : ''})`}: {fmt(aid.claimAmount, v.currency)}
              <div className="claim-row">
                {can(user, 'payments.record') ? (
                  <select aria-label="Claim status" value={askPart ? 'part_paid' : aid.status} onChange={(e) => setClaim(e.target.value)}>
                    {Object.entries(CLAIM_STATUSES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                ) : <span>{CLAIM_STATUSES[aid.status]}</span>}
                {aid.status === 'part_paid' && !askPart && <span className="muted small">received {fmt(aid.amountReceived, v.currency)}</span>}
                {m.aidOutstanding > 0 && <span className="muted small">still due from aid {fmt(m.aidOutstanding, v.currency)}</span>}
              </div>
              {askPart && (
                <form className="inline-form" onSubmit={(e) => { e.preventDefault(); setClaim('part_paid', Number(partAmount)); }}>
                  <label className="field">
                    <span>Amount the aid paid</span>
                    <input type="number" inputMode="decimal" min="0.01" step="0.01" max={aid.claimAmount} value={partAmount}
                      onChange={(e) => setPartAmount(e.target.value)} required autoFocus />
                  </label>
                  <button className="btn btn-primary">Save</button>
                  <button type="button" className="btn btn-ghost" onClick={() => setAskPart(false)}>Cancel</button>
                </form>
              )}
            </dd>
          </>
        )}
        <dt>{kind === 'surgery' ? 'Copayment' : 'Patient pays'}</dt><dd>{fmt(m.patientShare, v.currency)}</dd>
        <dt>{onlyPaymentsOn ? 'Paid this day' : 'Payments'}</dt>
        <dd>
          {payments.length === 0 ? <span className="muted">None yet</span> : (
            <ul className="pay-list">
              {payments.map((p) => (
                <li key={p._id}>
                  {fmt(p.amount, v.currency)} {PAY_METHODS[p.method]}
                  {p.day !== v.day && !onlyPaymentsOn && <span className="muted small"> on {p.day}</span>}
                  {mayChange(user, p, today) && (
                    <button type="button" className="link-btn" onClick={() => removePayment(p)} aria-label="Remove this payment">Remove</button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </dd>
        {!onlyPaymentsOn && v.waivers?.length > 0 && (
          <>
            <dt>Waived</dt>
            <dd>
              <ul className="pay-list">
                {v.waivers.map((w) => (
                  <li key={w._id}>
                    {fmt(w.amount, v.currency)} <span className="muted small">· {w.reason} · {w.createdBy?.name || 'staff'}, {w.day}</span>
                    {can(user, 'waivers.give') && (
                      <button type="button" className="link-btn" onClick={() => removeWaiver(w)} aria-label="Remove this waiver">Remove</button>
                    )}
                  </li>
                ))}
              </ul>
            </dd>
          </>
        )}
      </dl>

      {error && <p className="error" role="alert">{error}</p>}

      {booking === 'cancelled' && paidSoFar > 0 && (
        <p className="muted small">A deposit of {fmt(paidSoFar, v.currency)} was paid. Refund it, or ask a manager to move it.</p>
      )}

      {!onlyPaymentsOn && (
        <div className="admin-actions staff-actions">
          {can(user, 'payments.record') && booking !== 'cancelled' && m.patientOwes > 0 && !paying && (
            <button className="btn btn-ghost" onClick={() => setPaying(true)}>{booking === 'booked' ? 'Take a deposit' : 'Record a payment'}</button>
          )}
          {can(user, 'waivers.give') && booking !== 'cancelled' && m.patientOwes > 0 && !waiving && (
            <button className="btn btn-ghost" onClick={() => { setWaiving(true); setWaive({ amount: String(m.patientOwes), reason: '' }); }}>Waive</button>
          )}
          {booking === 'booked' && can(user, 'surgery.open') && !resched && !confirmCancel && (
            <>
              <button className="btn btn-primary" onClick={() => updateBooking({ status: 'done' })}>Mark as done</button>
              <button className="btn btn-ghost" onClick={() => setResched(true)}>Reschedule</button>
              <button className="btn btn-ghost subtle" onClick={() => setConfirmCancel(true)}>Cancel booking</button>
            </>
          )}
          {confirmCancel && (
            <>
              <span className="small">Cancel this booking?</span>
              <button className="btn btn-danger" onClick={() => updateBooking({ status: 'cancelled' })}>Yes, cancel it</button>
              <button className="btn btn-ghost" onClick={() => setConfirmCancel(false)}>Keep it</button>
            </>
          )}
          {booking === 'cancelled' && can(user, 'surgery.open') && v.day >= today && (
            <button className="btn btn-ghost" onClick={() => updateBooking({ status: 'booked' })}>Book again</button>
          )}
          {can(user, changePerm) && mayChange(user, v, today) && !confirmDelete && (
            <button className="btn btn-ghost subtle" onClick={() => setConfirmDelete(true)}>Remove {kind === 'surgery' ? 'surgery account' : 'visit'}</button>
          )}
          {confirmDelete && (
            <>
              <span className="small">Remove this {kind === 'surgery' ? 'surgery account' : 'visit'} and its payments?</span>
              <button className="btn btn-danger" onClick={removeVisit}>Yes, remove</button>
              <button className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>Keep it</button>
            </>
          )}
        </div>
      )}

      {resched && (
        <form className="inline-form" onSubmit={(e) => { e.preventDefault(); updateBooking({ day: when.day, time: when.time }); }}>
          <label className="field">
            <span>New date</span>
            <input type="date" min={today} value={when.day} onChange={(e) => setWhen((w) => ({ ...w, day: e.target.value }))} required />
          </label>
          <label className="field">
            <span>Time (optional)</span>
            <input type="time" value={when.time} onChange={(e) => setWhen((w) => ({ ...w, time: e.target.value }))} />
          </label>
          <button className="btn btn-primary">Save</button>
          <button type="button" className="btn btn-ghost" onClick={() => setResched(false)}>Cancel</button>
        </form>
      )}

      {waiving && (
        <form className="inline-form" onSubmit={addWaiver}>
          <label className="field">
            <span>Amount to waive ({v.currency})</span>
            <input type="number" inputMode="decimal" min="0.01" step="0.01" max={m.patientOwes} value={waive.amount}
              onChange={(e) => setWaive((s) => ({ ...s, amount: e.target.value }))} required autoFocus />
          </label>
          <label className="field">
            <span>Reason</span>
            <input value={waive.reason} maxLength={200} placeholder="e.g. hardship, staff family"
              onChange={(e) => setWaive((s) => ({ ...s, reason: e.target.value }))} required />
          </label>
          <button className="btn btn-primary">Waive</button>
          <button type="button" className="btn btn-ghost" onClick={() => setWaiving(false)}>Cancel</button>
          <p className="muted small full">The patient owes {fmt(m.patientOwes, v.currency)}. A waiver lowers what they owe and is not counted as money in.</p>
        </form>
      )}

      {paying && (
        <form className="inline-form" onSubmit={addPayment}>
          <label className="field">
            <span>Amount ({v.currency})</span>
            <input type="number" inputMode="decimal" min="0.01" step="0.01" max={m.patientOwes} value={pay.amount}
              onChange={(e) => setPay((s) => ({ ...s, amount: e.target.value }))} required autoFocus />
          </label>
          <label className="field">
            <span>Paid by</span>
            <select value={pay.method} onChange={(e) => setPay((s) => ({ ...s, method: e.target.value }))}>
              {Object.entries(PAY_METHODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <button className="btn btn-primary">Save payment</button>
          <button type="button" className="btn btn-ghost" onClick={() => setPaying(false)}>Cancel</button>
          {v.day !== today && <p className="muted small full">This payment counts towards today's takings ({today}).</p>}
        </form>
      )}
    </article>
  );
}
