import { Link } from 'react-router-dom';
import { useApi, usePageTitle } from '../api.js';
import { useSettings } from '../SettingsContext.jsx';
import PageHero from '../components/PageHero.jsx';

export default function PatientInfo() {
  usePageTitle('Patient information');
  const s = useSettings();
  const { data: items } = useApi('/articles', []);
  const articles = items.filter((a) => a.type === 'article');
  const guides = items.filter((a) => a.type === 'guide');
  const faqs = items.filter((a) => a.type === 'faq');

  return (
    <>
      <PageHero eyebrow="For patients" title="Patient information">
        Guides to help you prepare, recover and understand your condition.
      </PageHero>
      <section className="section">
        <div className="container">
          {guides.length > 0 && (
            <>
              <h2>Before and after surgery</h2>
              <div className="grid articles">
                {guides.map((a) => (
                  <Link key={a._id} to={`/patient-info/${a.slug}`} className="card">
                    <h3>{a.title}</h3><p>{a.excerpt}</p><span className="card-link">Read guide →</span>
                  </Link>
                ))}
              </div>
            </>
          )}
          {articles.length > 0 && (
            <>
              <h2 className="mt">Health articles</h2>
              <div className="grid articles">
                {articles.map((a) => (
                  <Link key={a._id} to={`/patient-info/${a.slug}`} className="card">
                    <h3>{a.title}</h3><p>{a.excerpt}</p><span className="card-link">Read more →</span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </div>
      </section>
      <section className="section alt">
        <div className="container two-col">
          <div>
            <h2>Frequently asked questions</h2>
            <div className="faq">
              {faqs.map((f) => (
                <details key={f._id}>
                  <summary>{f.title}</summary>
                  <p>{f.body}</p>
                </details>
              ))}
            </div>
          </div>
          <aside className="card">
            <h3>Medical aids</h3>
            <ul className="check-list">{(s.medicalAids || []).map((m) => <li key={m}>{m}</li>)}</ul>
            {s.hospitals?.length > 0 && (
              <>
                <h3>Where we operate</h3>
                <ul className="check-list">{s.hospitals.map((h) => <li key={h}>{h}</li>)}</ul>
              </>
            )}
          </aside>
        </div>
      </section>
    </>
  );
}
