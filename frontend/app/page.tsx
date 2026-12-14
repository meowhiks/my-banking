'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { logout } from '@/lib/api';

export default function HomePage() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  async function onLogout() {
    setError('');
    setPending(true);
    try {
      await logout();
      router.push('/login');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Logout failed');
    } finally {
      setPending(false);
    }
  }

  return (
    <main>
      <h1>Banking</h1>
      <p>
        <Link href="/login">Вход</Link>
        {' · '}
        <Link href="/register">Регистрация</Link>
      </p>
      <button type="button" onClick={onLogout} disabled={pending}>
        {pending ? 'Выход…' : 'Выйти'}
      </button>
      {error ? <p>{error}</p> : null}
    </main>
  );
}
