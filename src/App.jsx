import { useEffect, useState } from 'react';
import { loadSession, saveSession } from './api.js';
import { Logo } from './ui.jsx';
import Login from './Login.jsx';
import Patient from './Patient.jsx';
import Doctor from './Doctor.jsx';

function useHash() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => {
      setHash(window.location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return hash.replace(/^#\/?/, '').split('/');
}

export default function App() {
  const [session, setSession] = useState(loadSession);
  const [expired, setExpired] = useState(false);
  const [page, id] = useHash();

  function change(next) {
    saveSession(next);
    window.location.hash = '';
    setExpired(false);
    setSession(next);
  }

  useEffect(() => {
    const onExpired = () => {
      change(null);
      setExpired(true);
    };
    window.addEventListener('session-expired', onExpired);
    return () => window.removeEventListener('session-expired', onExpired);
  }, []);

  if (!session) return <Login onLogin={change} expired={expired} />;

  const { user } = session;
  const Portal = user.role === 'doctor' ? Doctor : Patient;
  return (
    <div className="min-h-dvh">
      <header className="no-print border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <a href="#/" className="rounded-lg"><Logo /></a>
          <div className="flex min-w-0 items-center gap-3">
            <span className="truncate text-sm text-slate-600">{user.name}</span>
            <button className="btn-quiet shrink-0 text-sm" onClick={() => change(null)}>Log out</button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
        <Portal page={page} id={id} user={user} />
      </main>
    </div>
  );
}
