import { useEffect, useState } from 'react';
import { loadMyDetails, saveMyDetails, updateMyName } from '../lib/api';
import { emptyForm, ProfileFields, toDetails, validateForm, type ProfileForm } from './ProfileFields';
import { formatLevel, formatPhone } from '../logic/profile';
import type { PlayerDetails } from '../lib/types';
import { errorText, supabase } from '../lib/supabase';
import type { Match, Profile, Registration, Round, Tournament } from '../lib/types';
import { computeStandings, fmt, matchPoints } from '../logic/scoring';
import { formatDate, nameOf } from './shared';

interface Loaded {
  tournaments: Tournament[];
  regs: Registration[];
  rounds: Round[];
  matches: Match[];
  profiles: Map<string, Profile>;
}

export function History({ me, email, isAdmin }: { me: string; email: string; isAdmin: boolean }) {
  const [d, setD] = useState<Loaded | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  async function load() {
    try {
      const [t, r, rd, m, p] = await Promise.all([
        supabase.from('tournaments').select('*').order('date', { ascending: false }),
        supabase.from('registrations').select('*'),
        supabase.from('rounds').select('*'),
        supabase.from('matches').select('*'),
        supabase.from('profiles').select('id,name'),
      ]);
      for (const x of [t, r, rd, m, p]) if (x.error) throw x.error;
      setD({
        tournaments: t.data as Tournament[],
        regs: r.data as Registration[],
        rounds: rd.data as Round[],
        matches: m.data as Match[],
        profiles: new Map((p.data as Profile[]).map((x) => [x.id, x])),
      });
    } catch (e) {
      setError(errorText(e));
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (error) return <div className="alert error">{error}</div>;
  if (!d) return <p className="muted">Laden…</p>;

  const myTournaments = d.tournaments.filter((t) =>
    d.matches.some((m) => m.tournament_id === t.id && [m.a1, m.a2, m.b1, m.b2].includes(me)),
  );
  const myMatches = d.matches.filter((m) => [m.a1, m.a2, m.b1, m.b2].includes(me) && m.score_a != null);
  const wins = myMatches.filter((m) => {
    const inA = m.a1 === me || m.a2 === me;
    return inA ? m.score_a! > m.score_b! : m.score_b! > m.score_a!;
  }).length;

  return (
    <div>
      <h1>Mijn profiel</h1>
      <NameCard me={me} email={email} isAdmin={isAdmin} current={d.profiles.get(me)?.name ?? ''} onSaved={load} />

      <div className="stats">
        <div className="stat">
          <b>{myTournaments.length}</b>
          <span>toernooien</span>
        </div>
        <div className="stat">
          <b>{myMatches.length}</b>
          <span>wedstrijden</span>
        </div>
        <div className="stat">
          <b>{wins}</b>
          <span>gewonnen</span>
        </div>
        <div className="stat">
          <b>{myMatches.length ? Math.round((wins / myMatches.length) * 100) : 0}%</b>
          <span>winst</span>
        </div>
      </div>

      <h2>Mijn historie</h2>
      {myTournaments.length === 0 && <div className="card muted">Je hebt nog geen wedstrijden gespeeld.</div>}

      <div className="stack">
        {myTournaments.map((t) => {
          const ms = d.matches.filter((m) => m.tournament_id === t.id);
          const rs = d.rounds.filter((r) => r.tournament_id === t.id);
          const ids = d.regs.filter((r) => r.tournament_id === t.id).map((r) => r.player_id);
          const st = computeStandings(ids, ms, rs).filter((r) => r.played + r.sitouts > 0);
          const pos = st.findIndex((r) => r.playerId === me);
          const row = st[pos];
          const roundNo = new Map(rs.map((r) => [r.id, r.number]));
          const mine = ms
            .filter((m) => [m.a1, m.a2, m.b1, m.b2].includes(me))
            .sort((a, b) => (roundNo.get(a.round_id) ?? 0) - (roundNo.get(b.round_id) ?? 0));
          return (
            <div className="card" key={t.id}>
              <button className="histhead" onClick={() => setOpen(open === t.id ? null : t.id)}>
                <div>
                  <div className="tname">{t.name}</div>
                  <div className="muted small">{formatDate(t.date)}</div>
                </div>
                {row && (
                  <div className="histpos">
                    <b>
                      {pos + 1}
                      <small>/{st.length}</small>
                    </b>
                    <span className="muted small">{fmt(row.total)} pnt</span>
                  </div>
                )}
              </button>
              {open === t.id && (
                <div className="stack">
                  {mine.map((m) => {
                    const inA = m.a1 === me || m.a2 === me;
                    const partner = inA ? (m.a1 === me ? m.a2 : m.a1) : m.b1 === me ? m.b2 : m.b1;
                    const opp = inA ? [m.b1, m.b2] : [m.a1, m.a2];
                    const own = inA ? m.score_a : m.score_b;
                    const other = inA ? m.score_b : m.score_a;
                    return (
                      <div className="histmatch" key={m.id}>
                        <span className="muted small">R{roundNo.get(m.round_id)}</span>
                        <span>
                          met <b>{nameOf(d.profiles, partner)}</b> tegen {opp.map((o) => nameOf(d.profiles, o)).join(' & ')}
                        </span>
                        {own != null && other != null ? (
                          <span className={own > other ? 'win' : 'lose'}>
                            {own}–{other} <small>(+{matchPoints(own, other)})</small>
                          </span>
                        ) : (
                          <span className="muted">–</span>
                        )}
                      </div>
                    );
                  })}
                  {row && row.sitouts > 0 && (
                    <p className="muted small">
                      {row.sitouts}× uitgezeten (+{fmt(row.average)} per keer)
                    </p>
                  )}
                  <a href={`#/t/${t.id}`} className="small">
                    Bekijk toernooi →
                  </a>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function NameCard({ me, email, isAdmin, current, onSaved }: { me: string; email: string; isAdmin: boolean; current: string; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(current);
  const [details, setDetails] = useState<PlayerDetails | null>(null);
  const [form, setForm] = useState<ProfileForm>(emptyForm());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadMyDetails(me).then((d) => setDetails(d === 'unavailable' ? null : d));
  }, [me]);

  function startEdit() {
    setName(current);
    setForm(emptyForm(details));
    setError('');
    setEditing(true);
  }

  async function save() {
    if (name.trim().length < 2) return setError('Vul je naam in.');
    const problem = validateForm(form);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      const d = toDetails(me, form);
      await updateMyName(me, name.trim());
      await saveMyDetails(d);
      setDetails(d);
      setEditing(false);
      onSaved();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <div className="card form">
        <label>
          Naam
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        </label>
        <ProfileFields value={form} onChange={setForm} />
        {error && <div className="alert error">{error}</div>}
        <div className="row">
          <button className="btn primary" disabled={busy} onClick={save}>
            Opslaan
          </button>
          <button className="link" onClick={() => setEditing(false)}>
            Annuleren
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="card profilecard">
      <div className="row between wrap">
        <div>
          <b className="pname">{current}</b>
          {isAdmin && <span className="badge me">beheerder</span>}
          <div className="muted small">{email}</div>
        </div>
        <div className="row">
          <button className="link" onClick={startEdit}>
            Gegevens wijzigen
          </button>
          <button className="link" onClick={() => supabase.auth.signOut()}>
            Uitloggen
          </button>
        </div>
      </div>
      {details && (
        <div className="pmeta">
          <span className="chip">niveau {formatLevel(details.level)}</span>
          <span className={`chip ${details.member ? 'yes' : ''}`}>
            {details.member ? 'lid Pim Mulier' : 'geen lid Pim Mulier'}
          </span>
          {details.phone && <span className="chip">{formatPhone(details.phone)}</span>}
        </div>
      )}
      {details?.note && <div className="pnote">“{details.note}”</div>}
    </div>
  );
}
