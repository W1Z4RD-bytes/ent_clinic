import { useCallback, useEffect, useState } from 'react';
import { staffApi, can } from './session.js';
import VisitForm from './VisitForm.jsx';
import VisitCard from './VisitCard.jsx';
import { todayHarare, longDay } from './money.js';

function groupByDay(list) {
  const map = new Map();
  for (const s of list) map.set(s.day, [...(map.get(s.day) || []), s]);
  return [...map.entries()];
}

// Booked procedures (soonest first) and surgery accounts (newest first).
export default function Surgeries({ user }) {
  const [show, setShow] = useState('upcoming');
  const [list, setList] = useState(null);
  const [aids, setAids] = useState([]);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const today = todayHarare();

  const load = useCallback(async () => {
    setError('');
    try { setList(await staffApi(`/surgeries?show=${show}`)); } catch (err) { setError(err.message); }
  }, [show]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { staffApi('/medical-aids').then(setAids).catch(() => {}); }, []);

  return (
    <div className="register">
      <div className="admin-head">
        <h2>Surgeries</h2>
        {can(user, 'surgery.open') && !adding && (
          <button className="btn btn-primary" onClick={() => setAdding(true)}>Book a procedure</button>
        )}
      </div>
      <div className="filters">
        {[['upcoming', 'Upcoming'], ['open', 'Done, still owing'], ['settled', 'Settled'], ['cancelled', 'Cancelled'], ['all', 'All']].map(([k, l]) => (
          <button key={k} className={`chip ${show === k ? 'active' : ''}`} onClick={() => setShow(k)}>{l}</button>
        ))}
      </div>
      {adding && (
        <VisitForm kind="surgery" aids={aids} onCancel={() => setAdding(false)}
          onSaved={(s) => { setAdding(false); const next = s.status === 'booked' ? 'upcoming' : 'open'; if (next === show) load(); else setShow(next); }} />
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {!list && !error && <p className="muted">Loading…</p>}
      {list && list.length === 0 && <p className="muted">{show === 'upcoming' ? 'No procedures booked.' : 'Nothing here.'}</p>}
      {show === 'upcoming' && list ? (
        groupByDay(list).map(([day, items]) => (
          <section key={day} className="upcoming-day">
            <h3 className={day < today ? 'overdue' : ''}>
              {longDay(day)}{day === today && ' (today)'}{day < today && ' (date has passed: mark done or reschedule)'}
              <span className="muted small"> · {items.length} {items.length === 1 ? 'procedure' : 'procedures'}</span>
            </h3>
            <div className="admin-list">
              {items.map((s) => <VisitCard key={s._id} kind="surgery" visit={s} user={user} today={today} onChange={load} onRemoved={load} />)}
            </div>
          </section>
        ))
      ) : (
        <div className="admin-list">
          {list?.map((s) => (
            <VisitCard key={s._id} kind="surgery" visit={s} user={user} today={today} onChange={load} onRemoved={load} />
          ))}
        </div>
      )}
    </div>
  );
}
