import { useSearchParams } from 'react-router-dom';
import { useApi, usePageTitle } from '../api.js';
import PageHero from '../components/PageHero.jsx';
import ServiceCard from '../components/ServiceCard.jsx';

const categories = ['All', 'Ear', 'Nose & Sinus', 'Throat', 'Head & Neck', 'Children'];

export default function Services() {
  usePageTitle('What we treat');
  const [params, setParams] = useSearchParams();
  const active = params.get('category') || 'All';
  const { data: services, loading, error } = useApi('/services', []);
  const shown = active === 'All' ? services : services.filter((s) => s.category === active);

  return (
    <>
      <PageHero eyebrow="Conditions & procedures" title="What we treat">
        From everyday problems like ear infections to complex head and neck surgery, we care for adults and children.
      </PageHero>
      <section className="section">
        <div className="container">
          <div className="filters" role="tablist">
            {categories.map((c) => (
              <button key={c} role="tab" aria-selected={active === c} className={`chip ${active === c ? 'active' : ''}`}
                onClick={() => setParams(c === 'All' ? {} : { category: c })}>{c}</button>
            ))}
          </div>
          {loading && <p className="muted">Loading…</p>}
          {error && <p className="error">We couldn't load this right now. Please try again shortly.</p>}
          <div className="grid services">
            {shown.map((s) => <ServiceCard key={s._id} service={s} />)}
          </div>
        </div>
      </section>
    </>
  );
}
