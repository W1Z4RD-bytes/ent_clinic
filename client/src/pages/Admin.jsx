import { useEffect, useState } from 'react';
import { api, usePageTitle } from '../api.js';

// Staff page: view booking requests and referrals. Password = ADMIN_KEY on the server.
const STATUSES = ['new', 'contacted', 'booked', 'closed'];
const KEY_STORE = 'ent-admin-key';

function readKey() {
  try { return sessionStorage.getItem(KEY_STORE) || ''; } catch { return ''; }
}

export default function Admin() {
  usePageTitle('Staff');
  const [key, setKey] = useState(readKey);
  const [authed, setAuthed] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('appointments');
  const [items, setItems] = useState({ appointments: [], referrals: [] });
  const [filter, setFilter] = useState('open');

  const call = (path, opts = {}) => api(path, { ...opts, headers: { 'Content-Type': 'application/json', 'x-admin-key': key } });

  async function load() {
    const [appointments, referrals] = await Promise.all([call('/appointments'), call('/referrals')]);
    setItems({ appointments, referrals });
  }

  async function signIn(e) {
    e?.preventDefault();
    setError('');
    try {
      await call('/admin/check');
      try { sessionStorage.setItem(KEY_STORE, key); } catch { /* ignore */ }
      setAuthed(true);
      await load();
    } catch (err) {
      setError(err.message);
      setAuthed(false);
    }
  }

  useEffect(() => { if (key) signIn(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function setStatus(kind, id, status) {
    await call(`/${kind}/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    setItems((s) => ({ ...s, [kind]: s[kind].map((x) => (x._id === id ? { ...x, status } : x)) }));
  }

  function signOut() {
    try { sessionStorage.removeItem(KEY_STORE); } catch { /* ignore */ }
    setKey(''); setAuthed(false);
  }

  if (!authed) {
    return (
      <section className="section">
        <div className="container narrow">
          <div className="card admin-login">
            <h1>Staff sign in</h1>
            <p className="muted">See booking requests and referrals from the website.</p>
            <form onSubmit={signIn} className="form">
              <label className="field" htmlFor="admin-key">
                <span>Password</span>
                <input id="admin-key" type="password" value={key} onChange={(e) => setKey(e.target.value)} required autoComplete="current-password" />
              </label>
              {error && <p className="error">{error}</p>}
              <button className="btn btn-primary">Sign in</button>
            </form>
          </div>
        </div>
      </section>
    );
  }

  const list = items[tab].filter((x) => (filter === 'open' ? ['new', 'contacted'].includes(x.status) : true));
  const newCount = (k) => items[k].filter((x) => x.status === 'new').length;

  return (
    <section className="section">
      <div className="container">
        <div className="admin-head">
          <h1>Requests</h1>
          <div className="admin-actions">
            <button className="btn btn-ghost" onClick={load}>Refresh</button>
            <button className="btn btn-ghost" onClick={signOut}>Sign out</button>
          </div>
        </div>
        <div className="filters">
          <button className={`chip ${tab === 'appointments' ? 'active' : ''}`} onClick={() => setTab('appointments')}>
            Bookings {newCount('appointments') > 0 && <span className="count">{newCount('appointments')} new</span>}
          </button>
          <button className={`chip ${tab === 'referrals' ? 'active' : ''}`} onClick={() => setTab('referrals')}>
            Referrals {newCount('referrals') > 0 && <span className="count">{newCount('referrals')} new</span>}
          </button>
          <span className="spacer" />
          <select aria-label="Show" value={filter} onChange={(e) => setFilter(e.target.value)} className="chip">
            <option value="open">Still to handle</option>
            <option value="all">All</option>
          </select>
        </div>
        {list.length === 0 && <p className="muted">Nothing here right now.</p>}
        <div className="admin-list">
          {list.map((x) => (
            <article key={x._id} className={`card admin-item status-${x.status}`}>
              <div className="admin-item-head">
                <h3>{tab === 'appointments' ? x.name : `${x.patientName} (from ${x.doctorName})`}</h3>
                <select value={x.status} onChange={(e) => setStatus(tab, x._id, e.target.value)} aria-label="Status">
                  {STATUSES.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
                </select>
              </div>
              <p className="muted small">Received {new Date(x.createdAt).toLocaleString()}</p>
              {tab === 'appointments' ? (
                <dl>
                  <dt>Phone</dt><dd><a href={`tel:${x.phone}`}>{x.phone}</a></dd>
                  {x.email && <><dt>Email</dt><dd>{x.email}</dd></>}
                  {x.preferredDate && <><dt>Preferred date</dt><dd>{x.preferredDate}</dd></>}
                  {x.medicalAid && <><dt>Medical aid</dt><dd>{x.medicalAid}</dd></>}
                  {x.reason && <><dt>Reason</dt><dd>{x.reason}</dd></>}
                </dl>
              ) : (
                <dl>
                  <dt>Urgency</dt><dd className={x.urgency === 'urgent' ? 'urgent' : ''}>{x.urgency}</dd>
                  <dt>Doctor</dt><dd>{x.doctorName}{x.practice && `, ${x.practice}`} · <a href={`tel:${x.doctorPhone}`}>{x.doctorPhone}</a></dd>
                  {x.patientPhone && <><dt>Patient phone</dt><dd><a href={`tel:${x.patientPhone}`}>{x.patientPhone}</a></dd></>}
                  {x.clinicalNotes && <><dt>Notes</dt><dd>{x.clinicalNotes}</dd></>}
                </dl>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
