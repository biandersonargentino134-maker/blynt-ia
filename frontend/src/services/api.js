const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export async function apiGet(path, { signal } = {}) {
  const res = await fetch(`${API_URL}${path}`, { signal });
  if (!res.ok) throw new Error(`Erro ${res.status} em ${path}`);
  return res.json();
}

export const getHealth = (options) => apiGet('/api/health', options);
