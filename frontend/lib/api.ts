const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

export type AuthPayload = {
  email: string;
  password: string;
  name?: string;
};

async function parseError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: string; title?: string; message?: string };
    return data.detail ?? data.message ?? data.title ?? res.statusText;
  } catch {
    return res.statusText || 'Request failed';
  }
}

export async function register(payload: AuthPayload): Promise<void> {
  const res = await fetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
}

export async function login(payload: AuthPayload): Promise<void> {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ email: payload.email, password: payload.password }),
  });
  if (!res.ok) throw new Error(await parseError(res));
}

export async function logout(): Promise<void> {
  const res = await fetch(`${API_URL}/auth/logout`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) throw new Error(await parseError(res));
}
