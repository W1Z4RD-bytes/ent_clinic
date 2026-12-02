import { useEffect, useState } from 'react';
import { demoApi } from './demoApi.js';

export const IS_DEMO = import.meta.env.VITE_DEMO === 'true';
// Staff preview: the staff side runs in the browser on sample data.
export const IS_STAFF_DEMO = import.meta.env.VITE_STAFF_DEMO === 'true';

const BASE = import.meta.env.VITE_API_URL || '';

export async function api(path, options = {}) {
  if (IS_STAFF_DEMO) {
    const { staffDemoApi } = await import('./staffDemo.js');
    const data = await staffDemoApi(path, options);
    if (data !== undefined) return data;
  }
  if (IS_DEMO) return demoApi(path, options);
  const res = await fetch(`${BASE}/api${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || 'Request failed');
  return data;
}

export function useApi(path, fallback = null) {
  const [state, setState] = useState({ data: fallback, loading: true, error: null });
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    api(path)
      .then((data) => alive && setState({ data, loading: false, error: null }))
      .catch((error) => alive && setState({ data: fallback, loading: false, error }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);
  return state;
}

export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | The ENT Head & Neck Clinic` : 'The ENT Head & Neck Clinic';
  }, [title]);
}
