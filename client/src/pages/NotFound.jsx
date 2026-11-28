import { Link } from 'react-router-dom';
import { usePageTitle } from '../api.js';

export default function NotFound() {
  usePageTitle('Page not found');
  return (
    <section className="section">
      <div className="container narrow center">
        <h1>Page not found</h1>
        <p>The page you're looking for doesn't exist or has moved.</p>
        <Link to="/" className="btn btn-primary">Back to home</Link>
      </div>
    </section>
  );
}
