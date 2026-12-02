import { useEffect, useState } from 'react';
import { staffApi } from './session.js';
import { IS_STAFF_DEMO } from '../../api.js';
import { CURRENCIES, PAY_METHODS, VISIT_REASONS, EXPENSE_CATEGORIES, fmt, todayHarare, shiftDay } from './money.js';

// Weekly (Monday to Sunday) or monthly report, printable or saved as PDF.
// Managers also see money out, salaries and profit.
function periodFor(mode, anchor) {
  const d = new Date(`${anchor}T12:00:00Z`);
  if (mode === 'month') {
    const from = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
    const to = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
    return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
  }
  const monday = shiftDay(anchor, -((d.getUTCDay() + 6) % 7));
  return { from: monday, to: shiftDay(monday, 6) };
}

const nice = (day, opts) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', ...opts });
function periodTitle(mode, from, to) {
  if (mode === 'month') return nice(from, { month: 'long', year: 'numeric' });
  return `${nice(from, { day: 'numeric', month: 'short' })} to ${nice(to, { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

function Change({ now, before, money }) {
  if (before === undefined || before === null) return null;
  const diff = Math.round((now - before) * 100) / 100;
  if (diff === 0) return <span className="change same">same as before</span>;
  const ratio = before ? Math.round((diff / Math.abs(before)) * 100) : null;
  const pct = ratio !== null && Math.abs(ratio) <= 500 ? ` (${ratio > 0 ? '+' : ''}${ratio}%)` : '';
  return (
    <span className={`change ${diff > 0 ? 'up' : 'down'}`}>
      {diff > 0 ? '▲' : '▼'} {money ? fmt(Math.abs(diff), money).replace(`${money} `, '') : Math.abs(diff)}{pct} vs previous
    </span>
  );
}

const CurrencyCells = ({ totals }) => CURRENCIES.map((c) => <td key={c} className="num">{fmt(totals?.[c] || 0, c)}</td>);

export default function Reports() {
  const today = todayHarare();
  const [mode, setMode] = useState('week');
  const [anchor, setAnchor] = useState(today);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const { from, to } = periodFor(mode, anchor);

  useEffect(() => {
    let alive = true;
    setData(null); setError('');
    staffApi(`/reports?from=${from}&to=${to}`)
      .then((d) => alive && setData(d))
      .catch((err) => alive && setError(err.message));
    return () => { alive = false; };
  }, [from, to]);

  function move(by) {
    if (mode === 'week') setAnchor(shiftDay(from, by * 7));
    else {
      const d = new Date(`${from}T12:00:00Z`);
      setAnchor(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + by, 1)).toISOString().slice(0, 10));
    }
  }

  const isCurrent = from <= today && today <= to;
  const maxDay = data ? Math.max(1, ...Object.values(data.patients.perDay)) : 1;

  return (
    <div className="report">
      <div className="report-controls">
        <div className="filters">
          <button className={`chip ${mode === 'week' ? 'active' : ''}`} onClick={() => setMode('week')}>Weekly</button>
          <button className={`chip ${mode === 'month' ? 'active' : ''}`} onClick={() => setMode('month')}>Monthly</button>
          <span className="spacer" />
          <button className="chip" onClick={() => move(-1)} aria-label="Previous period">‹ Previous</button>
          <button className="chip" onClick={() => move(1)} disabled={to >= today} aria-label="Next period">Next ›</button>
          {!isCurrent && <button className="chip" onClick={() => setAnchor(today)}>This {mode}</button>}
          {!IS_STAFF_DEMO && <button className="btn btn-primary" onClick={() => window.print()} disabled={!data}>Print or save as PDF</button>}
        </div>
      </div>

      <header className="report-title">
        <p className="muted small">The ENT Head &amp; Neck Clinic · {mode === 'week' ? 'Weekly' : 'Monthly'} report</p>
        <h2>{periodTitle(mode, from, to)}</h2>
        {isCurrent && <p className="muted small">This {mode} so far, up to today.</p>}
      </header>

      {error && <p className="error" role="alert">{error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}

      {data && (
        <>
          <div className="stat-row">
            <div className="stat">
              <span className="stat-label">Patients seen</span>
              <span className="stat-value">{data.patients.visits}</span>
              <Change now={data.patients.visits} before={data.previous.visits} />
            </div>
            <div className="stat">
              <span className="stat-label">New patients</span>
              <span className="stat-value">{data.patients.newPatients}</span>
              <Change now={data.patients.newPatients} before={data.previous.newPatients} />
            </div>
            <div className="stat">
              <span className="stat-label">Surgeries done</span>
              <span className="stat-value">{data.surgeries.done}</span>
              <span className="muted small">{data.upcoming} booked ahead</span>
            </div>
            {CURRENCIES.map((c) => (
              <div className="stat" key={c}>
                <span className="stat-label">Money in ({c})</span>
                <span className="stat-value small-value">{fmt(data.totalIn[c], c)}</span>
                <Change now={data.totalIn[c]} before={data.previous.totalIn[c]} money={c} />
              </div>
            ))}
            {data.finance && CURRENCIES.map((c) => (
              <div className="stat" key={`p${c}`}>
                <span className="stat-label">Profit ({c})</span>
                <span className={`stat-value small-value ${data.profit[c] < 0 ? 'negative' : ''}`}>{fmt(data.profit[c], c)}</span>
                <Change now={data.profit[c]} before={data.previous.profit?.[c]} money={c} />
              </div>
            ))}
          </div>

          <div className="report-grid">
            <section className="card">
              <h3>Patients per day</h3>
              <table className="money-table per-day">
                <tbody>
                  {Object.entries(data.patients.perDay).filter(([day]) => day <= today).map(([day, n]) => (
                    <tr key={day}>
                      <td>{nice(day, mode === 'week' ? { weekday: 'long' } : { weekday: 'short', day: 'numeric' })}</td>
                      <td className="bar-cell"><span className="bar" style={{ width: `${(n / maxDay) * 100}%` }} /></td>
                      <td className="num">{n}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="muted small">
                {data.patients.uniquePatients} different patients · {data.patients.returning} returning · {data.patients.withAid} with medical aid
                {Object.keys(data.patients.byReason).length > 0 && (
                  <> · {Object.entries(data.patients.byReason).map(([r, n]) => `${n} ${VISIT_REASONS[r]?.toLowerCase() || r}`).join(', ')}</>
                )}
              </p>
            </section>

            <section className="card">
              <h3>Money in</h3>
              <table className="money-table">
                <thead><tr><th>By method</th>{CURRENCIES.map((c) => <th key={c} className="num">{c}</th>)}</tr></thead>
                <tbody>
                  {[...Object.keys(PAY_METHODS), 'medical_aid'].map((m) => (
                    <tr key={m}><td>{m === 'medical_aid' ? 'Medical aid payments' : PAY_METHODS[m]}</td><CurrencyCells totals={data.moneyIn[m]} /></tr>
                  ))}
                  <tr className="total"><td>Total in</td><CurrencyCells totals={data.totalIn} /></tr>
                  <tr><td className="muted">of which surgeries</td><CurrencyCells totals={data.fromSurgeries} /></tr>
                  <tr><td className="muted">Billed this period</td><CurrencyCells totals={data.billed} /></tr>
                  {data.waived && <tr><td className="muted">Waived (not collected)</td><CurrencyCells totals={data.waived} /></tr>}
                </tbody>
              </table>
              {data.waivedList?.length > 0 && (
                <>
                  <h4>Waived this period</h4>
                  <ul className="plain-list small">
                    {data.waivedList.map((w, i) => (
                      <li key={i}>
                        {w.day} · <strong>{w.patient || 'Patient'}</strong> ({w.kind === 'surgery' ? w.what : VISIT_REASONS[w.what]?.toLowerCase() || 'visit'}):{' '}
                        {fmt(w.amount, w.currency)} · {w.reason}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          </div>

          {data.finance && (
            <section className="card report-section">
              <h3>Money out and profit</h3>
              <table className="money-table">
                <thead><tr><th />{CURRENCIES.map((c) => <th key={c} className="num">{c}</th>)}</tr></thead>
                <tbody>
                  <tr><td>Money in</td><CurrencyCells totals={data.totalIn} /></tr>
                  {data.moneyOut.byCategory.map((row) => (
                    <tr key={row.category}><td className="indent">{EXPENSE_CATEGORIES[row.category]}</td><CurrencyCells totals={row} /></tr>
                  ))}
                  <tr><td>Less expenses</td><CurrencyCells totals={data.moneyOut.expenses} /></tr>
                  <tr><td>Less salaries</td><CurrencyCells totals={data.moneyOut.salaries} /></tr>
                  <tr className="total"><td>Profit</td><CurrencyCells totals={data.profit} /></tr>
                  <tr><td>Cash drawings</td><CurrencyCells totals={data.moneyOut.drawings} /></tr>
                  <tr className="total"><td>Left after drawings</td><CurrencyCells totals={data.afterDrawings} /></tr>
                </tbody>
              </table>
              {data.moneyOut.salaryList.length > 0 && (
                <>
                  <h4>Salaries paid</h4>
                  <table className="money-table">
                    <tbody>
                      {data.moneyOut.salaryList.map((s, i) => (
                        <tr key={i}><td>{s.to}</td><td>{s.day}</td><td>{PAY_METHODS[s.method]}</td><td className="num">{fmt(s.amount, s.currency)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
              <p className="muted small">USD and ZiG are worked out separately and never converted.</p>
            </section>
          )}

          <section className="card report-section">
            <h3>Medical aid claims for this period</h3>
            {data.medicalAids.length === 0 ? <p className="muted">No medical aid claims.</p> : (
              <table className="money-table">
                <thead><tr><th>Medical aid</th><th className="num">Claims</th><th className="num">Claimed</th><th className="num">Received</th><th className="num">Still due</th><th className="num">Rejected</th></tr></thead>
                <tbody>
                  {data.medicalAids.map((a) => (
                    <tr key={`${a.name}${a.currency}`}>
                      <td>{a.name}</td><td className="num">{a.claims}</td>
                      <td className="num">{fmt(a.claimed, a.currency)}</td><td className="num">{fmt(a.received, a.currency)}</td>
                      <td className="num">{fmt(a.outstanding, a.currency)}</td><td className="num">{a.rejected}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="card report-section">
            <h3>Surgeries this period</h3>
            {data.surgeries.list.length === 0 ? <p className="muted">No surgeries.</p> : (
              <table className="money-table">
                <thead><tr><th>Date</th><th>Patient</th><th>Procedure</th><th>Status</th><th className="num">Fee</th></tr></thead>
                <tbody>
                  {data.surgeries.list.map((s) => (
                    <tr key={s._id}>
                      <td>{s.day}</td><td>{s.patient}</td><td>{s.procedure}{s.hospital && <span className="muted small"> · {s.hospital}</span>}</td>
                      <td>{s.status === 'done' ? 'Done' : s.status === 'booked' ? 'Booked' : 'Cancelled'}</td>
                      <td className="num">{fmt(s.fee, s.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section className="card report-section">
            <h3>Still owed today</h3>
            <table className="money-table">
              <thead>
                <tr><th />{CURRENCIES.map((c) => <th key={`p${c}`} className="num">Patients {c}</th>)}{CURRENCIES.map((c) => <th key={`a${c}`} className="num">Medical aids {c}</th>)}</tr>
              </thead>
              <tbody>
                {[['0-30', '0–30 days'], ['31-60', '31–60 days'], ['60+', 'Over 60 days']].map(([b, label]) => (
                  <tr key={b}>
                    <td>{label}</td><CurrencyCells totals={data.owingNow.patients[b]} /><CurrencyCells totals={data.owingNow.medicalAid[b]} />
                  </tr>
                ))}
                <tr className="total"><td>Total</td><CurrencyCells totals={data.owingNow.patientsAll} /><CurrencyCells totals={data.owingNow.medicalAidAll} /></tr>
              </tbody>
            </table>
          </section>
          <p className="muted small">Generated {new Date().toLocaleString('en-GB')}.</p>
        </>
      )}
    </div>
  );
}
