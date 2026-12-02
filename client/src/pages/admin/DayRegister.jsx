import { useCallback, useEffect, useState } from 'react';
import { staffApi, can } from './session.js';
import VisitForm from './VisitForm.jsx';
import VisitCard from './VisitCard.jsx';
import MoneyOut from './MoneyOut.jsx';
import { CURRENCIES, PAY_METHODS, fmt, todayHarare, shiftDay, longDay, bothCurrencies } from './money.js';

// One day at the clinic: who was seen, what came in and what went out.
export default function DayRegister({ user }) {
  const [day, setDay] = useState(todayHarare);
  const [data, setData] = useState(null);
  const [aids, setAids] = useState([]);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { setData(await staffApi(`/register?day=${day}`)); } catch (err) { setError(err.message); }
  }, [day]);

  useEffect(() => { setData(null); setAdding(false); load(); }, [load]);
  useEffect(() => { staffApi('/medical-aids').then(setAids).catch(() => {}); }, []);

  const today = data?.today || todayHarare();
  const t = data?.totals;
  const showMoney = can(user, 'expenses.view');

  return (
    <div className="register">
      <div className="day-picker">
        <button className="chip" onClick={() => setDay((d) => shiftDay(d, -1))} aria-label="Previous day">‹</button>
        <label className="sr-only" htmlFor="register-day">Day</label>
        <input id="register-day" type="date" value={day} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} />
        <button className="chip" onClick={() => setDay((d) => shiftDay(d, 1))} disabled={day >= today} aria-label="Next day">›</button>
        {day !== today && <button className="chip" onClick={() => setDay(today)}>Today</button>}
        <span className="day-name">{longDay(day)}</span>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}

      {data && (
        <>
          <div className="stat-row">
            <div className="stat">
              <span className="stat-label">Patients seen</span>
              <span className="stat-value">{t.seen}</span>
              <span className="muted small">{t.newPatients} new</span>
            </div>
            <div className="stat">
              <span className="stat-label">Money in</span>
              {CURRENCIES.map((c) => <span key={c} className="stat-value small-value">{fmt(t.totalIn[c], c)}</span>)}
            </div>
            {showMoney && t.moneyOut && (
              <div className="stat">
                <span className="stat-label">Money out</span>
                {CURRENCIES.map((c) => {
                  const out = Object.values(t.moneyOut).reduce((s, x) => s + x[c], 0);
                  return <span key={c} className="stat-value small-value">{fmt(out, c)}</span>;
                })}
              </div>
            )}
            <div className="stat">
              <span className="stat-label">Patients still owe</span>
              <span className="stat-value small-value">{bothCurrencies(t.patientOwes)}</span>
              <span className="muted small">from this day's visits</span>
            </div>
            {t.waived && CURRENCIES.some((c) => t.waived[c] > 0) && (
              <div className="stat">
                <span className="stat-label">Waived</span>
                <span className="stat-value small-value">{bothCurrencies(t.waived)}</span>
                <span className="muted small">let off today, not money in</span>
              </div>
            )}
            <div className="stat">
              <span className="stat-label">Due from medical aid</span>
              <span className="stat-value small-value">{bothCurrencies(t.aidOutstanding)}</span>
              <span className="muted small">from this day's visits</span>
            </div>
          </div>

          <details className="card breakdown">
            <summary>Breakdown by payment method</summary>
            <table className="money-table">
              <thead><tr><th>Money in</th>{CURRENCIES.map((c) => <th key={c} className="num">{c}</th>)}</tr></thead>
              <tbody>
                {[...Object.keys(PAY_METHODS), 'medical_aid'].map((m) => (
                  <tr key={m}>
                    <td>{m === 'medical_aid' ? 'Medical aid payments' : PAY_METHODS[m]}</td>
                    {CURRENCIES.map((c) => <td key={c} className="num">{fmt(t.moneyIn[m][c], c)}</td>)}
                  </tr>
                ))}
                <tr className="total"><td>Total in</td>{CURRENCIES.map((c) => <td key={c} className="num">{fmt(t.totalIn[c], c)}</td>)}</tr>
              </tbody>
              {showMoney && t.moneyOut && (
                <tbody>
                  <tr><th>Money out</th>{CURRENCIES.map((c) => <th key={c} />)}</tr>
                  {Object.keys(t.moneyOut).map((k) => (
                    <tr key={k}>
                      <td>{{ expense: 'Expenses', drawing: 'Cash drawings', salary: 'Salaries' }[k]}</td>
                      {CURRENCIES.map((c) => <td key={c} className="num">{fmt(t.moneyOut[k][c], c)}</td>)}
                    </tr>
                  ))}
                </tbody>
              )}
            </table>
            <p className="muted small">Billed for this day's visits: {bothCurrencies(t.billed, { showZero: true })}. USD and ZiG are never added together.</p>
          </details>

          <section className="register-section">
            <div className="admin-head">
              <h2>Patients</h2>
              {can(user, 'visits.record') && !adding && (
                <button className="btn btn-primary" onClick={() => setAdding(true)}>Add a patient visit</button>
              )}
            </div>
            {adding && (
              <VisitForm day={day} aids={aids} onCancel={() => setAdding(false)}
                onSaved={() => { setAdding(false); load(); staffApi('/medical-aids').then(setAids).catch(() => {}); }} />
            )}
            {data.visits.length === 0 && !adding && <p className="muted">No patients recorded on this day.</p>}
            <div className="admin-list">
              {data.visits.map((v) => (
                <VisitCard key={v._id} visit={v} user={user} today={today} onChange={load} onRemoved={load} />
              ))}
            </div>
          </section>

          {data.laterPayments.length > 0 && (
            <section className="register-section">
              <h2>Payments for earlier visits</h2>
              <div className="admin-list">
                {data.laterPayments.map((v) => (
                  <VisitCard key={v._id} visit={v} user={user} today={today} onChange={load} onRemoved={load} onlyPaymentsOn={day} />
                ))}
              </div>
            </section>
          )}

          {data.surgeryPayments.length > 0 && (
            <section className="register-section">
              <h2>Surgery payments</h2>
              <div className="admin-list">
                {data.surgeryPayments.map((v) => (
                  <VisitCard key={v._id} kind="surgery" visit={v} user={user} today={today} onChange={load} onRemoved={load} onlyPaymentsOn={day} />
                ))}
              </div>
            </section>
          )}

          {data.aidReceipts.length > 0 && (
            <section className="register-section">
              <h2>Medical aid payments received</h2>
              <table className="money-table">
                <thead><tr><th>Patient</th><th>Medical aid</th><th>For</th><th className="num">Received</th></tr></thead>
                <tbody>
                  {data.aidReceipts.map((v) => (
                    <tr key={v._id}>
                      <td>{v.patient?.name}</td><td>{v.medicalAid.name}</td><td>{v.kind === 'surgery' ? `Surgery: ${v.procedure}` : `Visit on ${v.day}`}</td>
                      <td className="num">{fmt(v.medicalAid.amountReceived, v.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {showMoney && <MoneyOut day={day} today={today} user={user} expenses={data.expenses} onChanged={load} />}
        </>
      )}
    </div>
  );
}
