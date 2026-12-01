import { useCallback, useEffect, useState } from 'react';
import { staffApi } from './session.js';
import VisitCard from './VisitCard.jsx';
import { CURRENCIES, VISIT_REASONS, fmt, todayHarare } from './money.js';

// Everyone who still owes: patients (balances and copayments) and medical
// aids (unpaid claims), oldest first, with totals by how long it's been.
const BUCKETS = [['0-30', '0–30 days'], ['31-60', '31–60 days'], ['60+', 'Over 60 days']];

export default function WhoOwes({ user }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [who, setWho] = useState('patients');
  const [currency, setCurrency] = useState('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const today = todayHarare();

  const load = useCallback(async () => {
    setError('');
    try { setData(await staffApi('/owing')); } catch (err) { setError(err.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  if (error) return <p className="error" role="alert">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;

  const field = who === 'patients' ? 'patientOwes' : 'aidOutstanding';
  const needle = q.trim().toLowerCase();
  const rows = data.rows.filter((r) => r.money[field] > 0
    && (currency === 'all' || r.currency === currency)
    && (!needle || [r.patient?.name, r.patient?.fileNumber, r.patient?.phone, r.medicalAid?.name]
      .some((x) => x && x.toLowerCase().includes(needle))));
  const totals = who === 'patients' ? data.totals.patients : data.totals.medicalAid;
  const all = who === 'patients' ? data.totals.patientsAll : data.totals.medicalAidAll;
  const shownCurrencies = currency === 'all' ? CURRENCIES : [currency];

  return (
    <div className="register">
      <div className="filters">
        <button className={`chip ${who === 'patients' ? 'active' : ''}`} onClick={() => { setWho('patients'); setOpen(null); }}>Patients</button>
        <button className={`chip ${who === 'aid' ? 'active' : ''}`} onClick={() => { setWho('aid'); setOpen(null); }}>Medical aids</button>
        <select className="chip" aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          <option value="all">USD and ZiG</option>
          {CURRENCIES.map((c) => <option key={c} value={c}>{c} only</option>)}
        </select>
        <span className="spacer" />
        <input className="chip search" type="search" placeholder="Search name, file, aid" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <table className="money-table aging">
        <thead>
          <tr><th>{who === 'patients' ? 'Owed by patients' : 'Owed by medical aids'}</th>{shownCurrencies.map((c) => <th key={c} className="num">{c}</th>)}</tr>
        </thead>
        <tbody>
          {BUCKETS.map(([b, label]) => (
            <tr key={b} className={b === '60+' ? 'old' : ''}>
              <td>{label}</td>{shownCurrencies.map((c) => <td key={c} className="num">{fmt(totals[b][c], c)}</td>)}
            </tr>
          ))}
          <tr className="total"><td>Total</td>{shownCurrencies.map((c) => <td key={c} className="num">{fmt(all[c], c)}</td>)}</tr>
        </tbody>
      </table>

      <h2 className="register-section">{rows.length} {who === 'patients' ? (rows.length === 1 ? 'balance' : 'balances') : (rows.length === 1 ? 'claim' : 'claims')} outstanding</h2>
      {rows.length === 0 && <p className="muted">Nobody owes anything here.</p>}
      <ul className="owing-list">
        {rows.map((r) => (
          <li key={r._id} className={`owing-row age-${r.ageBucket === '60+' ? 'old' : r.ageBucket === '31-60' ? 'mid' : 'new'}`}>
            <button className="owing-summary" onClick={() => setOpen(open === r._id ? null : r._id)} aria-expanded={open === r._id}>
              <span className="who">
                <strong>{r.patient?.name}</strong>
                <span className="muted small">
                  {r.kind === 'surgery' ? `Surgery: ${r.procedure}` : VISIT_REASONS[r.reason]} · {r.day}
                  {who === 'aid' && r.medicalAid?.name && ` · ${r.medicalAid.name}`}
                  {who === 'patients' && r.patient?.phone && ` · ${r.patient.phone}`}
                </span>
              </span>
              <span className="amount">
                {fmt(r.money[field], r.currency)}
                <span className="muted small">{r.ageDays} {r.ageDays === 1 ? 'day' : 'days'}</span>
              </span>
            </button>
            {open === r._id && (
              <VisitCard kind={r.kind} visit={r} user={user} today={today} onChange={load} onRemoved={() => { setOpen(null); load(); }} />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
