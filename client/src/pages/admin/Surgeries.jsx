import { useCallback, useEffect, useState } from 'react';
import { staffApi, can } from './session.js';
import VisitForm from './VisitForm.jsx';
import VisitCard from './VisitCard.jsx';
import { todayHarare } from './money.js';

// Surgery accounts: open ones by default, newest surgery first.
export default function Surgeries({ user }) {
  const [show, setShow] = useState('open');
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
        <h2>Surgery accounts</h2>
        {can(user, 'surgery.open') && !adding && (
          <button className="btn btn-primary" onClick={() => setAdding(true)}>Open a surgery account</button>
        )}
      </div>
      <div className="filters">
        {[['open', 'Still owing'], ['settled', 'Settled'], ['all', 'All']].map(([k, l]) => (
          <button key={k} className={`chip ${show === k ? 'active' : ''}`} onClick={() => setShow(k)}>{l}</button>
        ))}
      </div>
      {adding && (
        <VisitForm kind="surgery" aids={aids} onCancel={() => setAdding(false)}
          onSaved={() => { setAdding(false); setShow('open'); load(); }} />
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {!list && !error && <p className="muted">Loading…</p>}
      {list && list.length === 0 && <p className="muted">No surgery accounts here.</p>}
      <div className="admin-list">
        {list?.map((s) => (
          <VisitCard key={s._id} kind="surgery" visit={s} user={user} today={today} onChange={load} onRemoved={load} />
        ))}
      </div>
    </div>
  );
}
