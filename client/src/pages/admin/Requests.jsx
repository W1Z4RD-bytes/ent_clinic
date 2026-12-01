import { useEffect, useState } from 'react';
import { staffApi } from './session.js';

// Booking requests and referrals sent from the website.
const STATUSES = ['new', 'contacted', 'booked', 'closed'];

export default function Requests() {
  const [tab, setTab] = useState('appointments');
  const [items, setItems] = useState({ appointments: [], referrals: [] });
  const [filter, setFilter] = useState('open');
  const [error, setError] = useState('');

  async function load() {
    setError('');
    try {
      const [appointments, referrals] = await Promise.all([staffApi('/appointments'), staffApi('/referrals')]);
      setItems({ appointments, referrals });
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => { load(); }, []);

  async function setStatus(kind, id, status) {
    try {
      await staffApi(`/${kind}/${id}`, { method: 'PATCH', body: { status } });
      setItems((s) => ({ ...s, [kind]: s[kind].map((x) => (x._id === id ? { ...x, status } : x)) }));
    } catch (err) {
      setError(err.message);
    }
  }

  const list = items[tab].filter((x) => (filter === 'open' ? ['new', 'contacted'].includes(x.status) : true));
  const newCount = (k) => items[k].filter((x) => x.status === 'new').length;

  return (
    <>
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
        <button className="chip" onClick={load}>Refresh</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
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
    </>
  );
}
