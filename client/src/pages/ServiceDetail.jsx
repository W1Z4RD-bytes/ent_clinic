import { Link, useParams } from 'react-router-dom';
import { useApi, usePageTitle } from '../api.js';
import PageHero from '../components/PageHero.jsx';
import NotFound from './NotFound.jsx';

export default function ServiceDetail() {
  const { slug } = useParams();
  const { data: s, loading, error } = useApi(`/services/${slug}`);
  usePageTitle(s?.title);
  if (loading) return <div className="container section"><p className="muted">Loading…</p></div>;
  if (error || !s) return <NotFound />;

  return (
    <>
      <PageHero eyebrow={s.category} title={s.title}>{s.summary}</PageHero>
      <section className="section">
        <div className="container two-col">
          <div>
            {s.symptoms?.length > 0 && (
              <div className="card">
                <h2>Common signs</h2>
                <ul className="check-list">{s.symptoms.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            )}
            {s.treatments?.length > 0 && (
              <div className="card">
                <h2>How we can help</h2>
                <ul className="check-list">{s.treatments.map((x) => <li key={x}>{x}</li>)}</ul>
              </div>
            )}
            {s.body && <div className="prose">{s.body.split('\n\n').map((p, i) => <p key={i}>{p}</p>)}</div>}
          </div>
          <aside className="card sticky">
            <h3>Think this sounds like you?</h3>
            <p>Book a consultation and one of our surgeons will assess you and talk you through your options.</p>
            <Link to="/contact#book" className="btn btn-primary block">Book an appointment</Link>
            <Link to="/services" className="btn btn-ghost block">All conditions</Link>
          </aside>
        </div>
      </section>
    </>
  );
}
