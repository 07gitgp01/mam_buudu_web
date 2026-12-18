// Accès direct à l'API pour préparer les données des tests e2e.
export const API_URL = process.env['E2E_API_URL'] ?? 'http://localhost:3000';
export const PROD_API = 'https://mam-buudu-api.onrender.com';
export const PASSWORD = 'motdepasse1';

export async function call<T = any>(
  path: string,
  body?: unknown,
  token?: string,
  method = body ? 'POST' : 'GET',
): Promise<T> {
  const res = await fetch(API_URL + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(data)}`);
  return data as T;
}

export interface Session {
  token: string;
  user: Record<string, unknown>;
}

export interface Seed {
  code: string;
  famille: { id: string; nom: string };
  admin: Session & { email: string };
  membre: Session & { telephone: string };
  viewonly: { username: string; password: string };
  personnes: { pere: string; mere: string; enfant: string; prive: string };
  unionId: string;
}
