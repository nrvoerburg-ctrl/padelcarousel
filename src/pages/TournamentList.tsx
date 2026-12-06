import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createTournament } from '../lib/api';
import { errorText, supabase } from '../lib/supabase';
import { STATUS_LABEL, type Registration, type Tournament } from '../lib/types';
import { CourtPicker, formatDate } from './shared';
import { APP_NAME, DONATION, PHOTOS, SPIRIT, TAGLINE } from '../lib/brand';

export function TournamentList({ me, isAdmin }: { me: string; isAdmin: boolean }) {
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [regs, setRegs] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    try {
      const [t, r] = await Promise.all([
        supabase.from('tournaments').select('*').order('date', { ascending: false }),
        supabase.from('registrations').select('*'),
      ]);
      if (t.error) throw t.error;
      if (r.error) throw r.error;
      setTournaments(t.data as Tournament[]);
      setRegs(r.data as Registration[]);
      setError('');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const ch = supabase
      .channel('list')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tournaments' }, () => load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registrations' }, () => load())
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [load]);

  const upcoming = tournaments.filter((t) => t.status !== 'finished');
  const past = tournaments.filter((t) => t.status === 'finished');

  const card = (t: Tournament) => {
    const active = regs.filter((r) => r.tournament_id === t.id && r.active);
    const mine = regs.find((r) => r.tournament_id === t.id && r.player_id === me);
    return (
      <a key={t.id} className="card tcard" href={`#/t/${t.id}`}>
        <div>
          <div className="tname">{t.name}</div>
          <div className="muted">
            {formatDate(t.date)} · {active.length} deelnemers · {t.courts.length} banen
          </div>
        </div>
        <div className="tright">
          <span className={`badge ${t.status}`}>{STATUS_LABEL[t.status]}</span>
          {mine?.active && <span className="badge me">Je doet mee</span>}
        </div>
      </a>
    );
  };

  return (
    <div>
      <section className="banner" style={{ backgroundImage: `url(${PHOTOS.rackets})` }}>
        <div className="banner-inner">
          <h1>{APP_NAME}</h1>
          <p>{TAGLINE}</p>
          <p className="spirit">{SPIRIT}</p>
          <span className="pill">{DONATION}</span>
        </div>
      </section>
      <div className="row between">
        <h2 className="section-title">Toernooien</h2>
        {isAdmin && (
          <button className="btn" onClick={() => setShowForm((s) => !s)}>
            {showForm ? 'Sluiten' : '+ Nieuw toernooi'}
          </button>
        )}
      </div>
      {isAdmin && showForm && (
        <NewTournamentForm
          onCreated={(t) => {
            setShowForm(false);
            window.location.hash = `/t/${t.id}`;
          }}
        />
      )}
      {error && <div className="alert error">{error}</div>}
      {loading && <p className="muted">Laden…</p>}
      {!loading && upcoming.length === 0 && (
        <div className="card muted">Er staat nog geen toernooi gepland.</div>
      )}
      <div className="stack">{upcoming.map(card)}</div>
      {past.length > 0 && (
        <>
          <h2>Eerdere toernooien</h2>
          <div className="stack">{past.map(card)}</div>
        </>
      )}
      <div className="photostrip" aria-hidden>
        <img src={PHOTOS.speler} alt="" loading="lazy" />
        <img src={PHOTOS.net} alt="" loading="lazy" />
        <img src={PHOTOS.hero} alt="" loading="lazy" />
      </div>
    </div>
  );
}

function NewTournamentForm({ onCreated }: { onCreated: (t: Tournament) => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [name, setName] = useState('');
  const [courts, setCourts] = useState<number[]>([1, 2, 3, 4, 5, 6, 7, 8]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (courts.length === 0) return setError('Kies minimaal één baan.');
    setBusy(true);
    try {
      const t = await createTournament(name.trim() || `Padelmiddag ${formatDate(date)}`, date, courts);
      onCreated(t);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h2>Nieuw toernooi</h2>
      <label>
        Datum
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
      </label>
      <label>
        Naam (optioneel)
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`Padelmiddag ${formatDate(date)}`} />
      </label>
      <div className="label">Beschikbare banen</div>
      <CourtPicker value={courts} onChange={setCourts} />
      {error && <div className="alert error">{error}</div>}
      <button className="btn primary block" disabled={busy}>
        Aanmaken
      </button>
    </form>
  );
}
