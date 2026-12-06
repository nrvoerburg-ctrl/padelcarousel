import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isConfigured, supabase } from './lib/supabase';
import { AuthScreen, NewPasswordScreen } from './pages/Auth';
import { TournamentList } from './pages/TournamentList';
import { TournamentView } from './pages/TournamentView';
import { History } from './pages/History';

type Route = { name: 'list' } | { name: 'tournament'; id: string } | { name: 'history' };

function parseHash(): Route {
  const h = window.location.hash.replace(/^#\/?/, '');
  if (h.startsWith('t/')) return { name: 'tournament', id: h.slice(2) };
  if (h === 'historie') return { name: 'history' };
  return { name: 'list' };
}


export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [route, setRoute] = useState<Route>(parseHash());

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!isConfigured) {
      setReady(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) {
      setIsAdmin(false);
      return;
    }
    supabase.rpc('is_admin').then(({ data }) => setIsAdmin(Boolean(data)));
  }, [session?.user.id]);

  if (!isConfigured) {
    return (
      <div className="page narrow">
        <h1>PadelCarousel</h1>
        <div className="card warn">
          De app is nog niet gekoppeld aan de database. Vul <code>VITE_SUPABASE_URL</code> en{' '}
          <code>VITE_SUPABASE_KEY</code> in (zie README).
        </div>
      </div>
    );
  }
  if (!ready) return <div className="page center muted">Laden…</div>;
  if (recovery && session) return <NewPasswordScreen onDone={() => setRecovery(false)} />;
  if (!session) return <AuthScreen />;

  const me = session.user.id;

  return (
    <>
      <header className="topbar">
        <a className="brand" href="#/">
          <span className="ball" aria-hidden /> PadelCarousel
        </a>
        <nav>
          <a href="#/" className={route.name !== 'history' ? 'active' : ''}>
            Toernooien
          </a>
          <a href="#/historie" className={route.name === 'history' ? 'active' : ''}>
            Mijn historie
          </a>
        </nav>
      </header>
      <main className="page">
        {route.name === 'list' && <TournamentList me={me} isAdmin={isAdmin} />}
        {route.name === 'tournament' && (
          <TournamentView key={route.id} id={route.id} me={me} isAdmin={isAdmin} />
        )}
        {route.name === 'history' && <History me={me} email={session.user.email ?? ''} />}
      </main>
    </>
  );
}
