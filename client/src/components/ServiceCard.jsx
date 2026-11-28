import { Link } from 'react-router-dom';

export default function ServiceCard({ service }) {
  return (
    <Link to={`/services/${service.slug}`} className="card service-card">
      <span className="tag">{service.category}</span>
      <h3>{service.title}</h3>
      <p>{service.summary}</p>
      <span className="card-link">Learn more →</span>
    </Link>
  );
}
