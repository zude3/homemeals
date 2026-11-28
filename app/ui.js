'use client';

import { useEffect, useState } from 'react';

export const number = new Intl.NumberFormat('id-ID');
export const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 2 });

export async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, options);
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof body?.detail === 'string' ? body.detail : 'FastAPI belum dapat dihubungi. Pastikan backend berjalan.');
  return body;
}

export function Metrics({ items }) {
  return <div className="metrics">{items.map(([name, value]) => (
    <div className="metric" key={name}><span>{name}</span><strong>{value}</strong></div>
  ))}</div>;
}

export function useRead(path, enabled, revision = 0) {
  const [state, setState] = useState({ loading: true, path, revision });
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    request(path, { signal: controller.signal }).then(
      (data) => { if (!controller.signal.aborted) setState({ data, path, revision }); },
      (error) => { if (!controller.signal.aborted) setState({ error: error.message, path, revision }); },
    );
    return () => controller.abort();
  }, [path, enabled, revision]);
  return state.path === path && state.revision === revision ? state : { loading: true };
}

export function LoadState({ state }) {
  if (state.loading) return <p className="muted" role="status">Memuat data…</p>;
  if (state.error) return <p className="error" role="alert">{state.error}</p>;
  return null;
}
