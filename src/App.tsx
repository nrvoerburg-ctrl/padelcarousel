import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isConfigured, supabase } from './lib/supabase';
import { AuthScreen, NewPasswordScreen } from './pages/Auth';
import { TournamentList } from './pages/TournamentList';
import { TournamentView } from './pages/TournamentView';
import { History } from './pages/History';
import { Players } from './pages/Players';
import { CompleteProfileScreen } from './pages/ProfileFields';
import { loadMyDetails } from './lib/api';
import { detailsComplete, type PlayerDetails } from './lib/types';
import { APP_NAME, DONATION, SPIRIT } from './lib/brand';

type Route = { name: 'list' } | { name: 'tournament'; id: string } | { name: 'history' } | { name: 'players' };

function parseHash(): Route {
  const h = window.location.hash.replace(/^#\/?/, '');
  if (h.startsWith('t/')) return { name: 'tournament', id: h.slice(2) };
  if (h === 'historie') return { name: 'history' };
  if (h === 'spelers') return { name: 'players' };
  return { name: 'list' };
}


export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [route, setRoute] = useState<Route>(parseHash());
  // undefined = nog laden, 'ok' = compleet of niet te controleren
  const [details, setDetails] = useState<PlayerDetails | null | 'ok' | undefined>(undefined);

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
    setDetails(undefined);
    loadMyDetails(session.user.id).then((d) =>
      setDetails(d === 'unavailable' || detailsComplete(d) ? 'ok' : d),
    );
  }, [session?.user.id]);

  if (!isConfigured) {
    return (
      <div className="page narrow">
        <h1>{APP_NAME}</h1>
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
  if (details === undefined) return <div className="page center muted">Laden…</div>;
  if (details !== 'ok') {
    return <CompleteProfileScreen me={me} current={details} onDone={() => setDetails('ok')} />;
  }

  return (
    <>
      <header className="topbar">
        <a className="brand" href="#/">
          <span className="ball" aria-hidden />
          <span>
            <span className="brand-small">Niels</span> Padel Carousel
          </span>
        </a>
        <nav>
          <a href="#/" className={route.name === 'list' || route.name === 'tournament' ? 'active' : ''}>
            Toernooien
          </a>
          <a href="#/historie" className={route.name === 'history' ? 'active' : ''}>
            <span className="hide-sm">Mijn profiel</span>
            <span className="show-sm">Profiel</span>
          </a>
          {isAdmin && (
            <a href="#/spelers" className={route.name === 'players' ? 'active' : ''}>
              Spelers
            </a>
          )}
        </nav>
      </header>
      <main className="page">
        {route.name === 'list' && <TournamentList me={me} isAdmin={isAdmin} />}
        {route.name === 'tournament' && (
          <TournamentView key={route.id} id={route.id} me={me} isAdmin={isAdmin} />
        )}
        {route.name === 'players' && isAdmin && <Players />}
        {route.name === 'history' && <History me={me} email={session.user.email ?? ''} isAdmin={isAdmin} />}
      </main>
      <footer className="footer">
        <b>{APP_NAME}</b> · {SPIRIT} {DONATION}
      </footer>
    </>
  );
}
