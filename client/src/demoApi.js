// Preview mode: serves the placeholder content without a server or database.
// Used only by `npm run build:demo` (a clickable preview of the site).
import * as d from '../../server/src/data/seedData.js';

const withIds = (list) => list.map((x, i) => ({ _id: String(i + 1), ...x, photoUrl: x.photoUrl?.replace(/^\//, '') }));
const services = withIds(d.services);
const team = withIds(d.team);
const articles = withIds(d.articles);
const settings = { ...d.settings, mapEmbedUrl: '' }; // map embeds can't load inside the preview

function route(path) {
  const [p, qs] = path.split('?');
  const q = new URLSearchParams(qs);
  if (p === '/settings') return settings;
  if (p === '/services') return q.get('category') ? services.filter((s) => s.category === q.get('category')) : services;
  if (p === '/team') return team;
  if (p === '/articles') return q.get('type') ? articles.filter((a) => a.type === q.get('type')) : articles;
  let m;
  if ((m = p.match(/^\/services\/(.+)$/))) return services.find((s) => s.slug === m[1]);
  if ((m = p.match(/^\/articles\/(.+)$/))) return articles.find((a) => a.slug === m[1]);
  return undefined;
}

export async function demoApi(path, options = {}) {
  await new Promise((r) => setTimeout(r, 150));
  if (options.method === 'POST') return { ok: true, preview: true };
  const data = route(path);
  if (data === undefined) throw new Error('Not found');
  return data;
}
