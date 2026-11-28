import { useApi, usePageTitle } from '../api.js';
import PageHero from '../components/PageHero.jsx';
import { initials } from './Home.jsx';
import { telHref } from '../tel.js';

export default function Team() {
  usePageTitle('Our team');
  const { data: team, loading } = useApi('/team', []);
  return (
    <>
      <PageHero eyebrow="About us" title="Meet our team">
        Dr Memory Bara and a friendly practice team, focused on clear advice and careful treatment.
      </PageHero>
      <section className="section">
        <div className="container">
          {loading && <p className="muted">Loading…</p>}
          <div className="team-list">
            {team.map((m) => (
              <article key={m._id} className="card team-profile">
                <div className="avatar lg">{m.photoUrl ? <img src={m.photoUrl} alt={m.name} /> : <span>{initials(m.name)}</span>}</div>
                <div>
                  <h2>{m.name}</h2>
                  <p className="role">{m.role}</p>
                  {m.qualifications && <p className="muted">{m.qualifications}</p>}
                  {m.bio && <p>{m.bio}</p>}
                  {m.phone && <p><strong>Direct line:</strong> <a href={telHref(m.phone)}>{m.phone}</a></p>}
                  {m.interests?.length > 0 && (
                    <div className="tags">{m.interests.map((i) => <span key={i} className="tag">{i}</span>)}</div>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
