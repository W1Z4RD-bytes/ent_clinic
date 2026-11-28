import { Link, useParams } from 'react-router-dom';
import { useApi, usePageTitle } from '../api.js';
import PageHero from '../components/PageHero.jsx';
import NotFound from './NotFound.jsx';

export default function Article() {
  const { slug } = useParams();
  const { data: a, loading, error } = useApi(`/articles/${slug}`);
  usePageTitle(a?.title);
  if (loading) return <div className="container section"><p className="muted">Loading…</p></div>;
  if (error || !a) return <NotFound />;
  return (
    <>
      <PageHero eyebrow={a.type === 'guide' ? 'Patient guide' : 'Health advice'} title={a.title}>{a.excerpt}</PageHero>
      <section className="section">
        <div className="container narrow prose">
          {a.body.split('\n\n').map((p, i) => <p key={i}>{p}</p>)}
          <p className="muted small">This is general information and does not replace a consultation with a doctor.</p>
          <p><Link to="/contact#book" className="btn btn-primary">Book an appointment</Link></p>
        </div>
      </section>
    </>
  );
}
