import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  adminAddPlayer,
  adminUpdateRegistration,
  deleteRound,
  deleteTournament,
  finishTournament,
  generateNextRound,
  loadTournament,
  setPause,
  setRegistration,
  submitScore,
  startOnFreeCourts,
  updateTournament,
  type TournamentData,
} from '../lib/api';
import { errorText, supabase } from '../lib/supabase';
import { STATUS_LABEL, type Match } from '../lib/types';
import { computeStandings, fmt, isValidScore, matchPoints, TARGET } from '../logic/scoring';
import { gamesPossible } from '../logic/scheduler';
import { formatLevel, formatPhone } from '../logic/profile';
import { CopyButton, CourtPicker, formatDate, GameLine, nameOf, Team } from './shared';
import { loadAdminPlayers, type AdminPlayer } from '../lib/api';

type Tab = 'mijn' | 'ronde' | 'stand' | 'uitslagen' | 'deelnemers' | 'beheer';

interface Props {
  id: string;
  me: string;
  isAdmin: boolean;
}

export function TournamentView({ id, me, isAdmin }: Props) {
  const [data, setData] = useState<TournamentData | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await loadTournament(id));
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [id]);

  // Live bijwerken: realtime + elke 20 seconden als vangnet.
  useEffect(() => {
    load();
    const soon = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(load, 250);
    };
    const filter = `tournament_id=eq.${id}`;
    const ch = supabase
      .channel(`t-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches', filter }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rounds', filter }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'registrations', filter }, soon)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tournaments', filter: `id=eq.${id}` }, soon)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'rounds' }, soon)
      .subscribe();
    const poll = setInterval(load, 20000);
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [id, load]);

  // Automatisch de volgende ronde maken zodra alle scores binnen zijn.
  const tried = useRef('');
  useEffect(() => {
    if (!data?.tournament || data.tournament.status !== 'running') return;
    const t = data.tournament;
    const activeRegs = data.registrations.filter((r) => r.active);
    const active = activeRegs.map((r) => r.player_id);
    const playing = activeRegs.filter((r) => !r.paused).map((r) => r.player_id);
    const amIn = isAdmin || active.includes(me);
    if (!amIn) return;
    // Ronde 1 maakt de beheerder (die kent ieders niveau)
    if (data.rounds.length === 0 && !isAdmin) return;
    if (data.matches.some((m) => m.score_a == null)) return;
    if (gamesPossible(playing.length, t.courts.length) === 0) return;
    const next = data.rounds.reduce((m, r) => Math.max(m, r.number), 0) + 1;
    const key = `${next}|${[...playing].sort().join(',')}|${t.courts.join(',')}`;
    if (tried.current === key) return;
    const handle = setTimeout(async () => {
      tried.current = key;
      try {
        await generateNextRound(data);
      } catch (e) {
        setError(errorText(e));
      }
      load();
    }, isAdmin ? 200 + Math.random() * 400 : 2500 + Math.random() * 1500);
    return () => clearTimeout(handle);
  }, [data, isAdmin, me, load]);

  const t = data?.tournament;
  const tabs: Tab[] = useMemo(() => {
    if (!t) return [];
    const base: Tab[] =
      t.status === 'open'
        ? ['deelnemers']
        : t.status === 'running'
          ? ['mijn', 'ronde', 'stand', 'uitslagen', 'deelnemers']
          : ['stand', 'uitslagen', 'deelnemers'];
    return isAdmin ? [...base, 'beheer'] : base;
  }, [t?.status, isAdmin]);
  const currentTab = tab && tabs.includes(tab) ? tab : tabs[0];

  if (error && !data) return <div className="alert error">{error}</div>;
  if (!data) return <p className="muted">Laden…</p>;
  if (!t) return <div className="card">Dit toernooi bestaat niet (meer). <a href="#/">Terug</a></div>;

  const myReg = data.registrations.find((r) => r.player_id === me);
  const activeCount = data.registrations.filter((r) => r.active).length;

  const TAB_LABEL: Record<Tab, string> = {
    mijn: 'Mijn wedstrijd',
    ronde: 'Ronde',
    stand: 'Stand',
    uitslagen: 'Uitslagen',
    deelnemers: `Deelnemers (${activeCount})`,
    beheer: 'Beheer',
  };

  return (
    <div>
      <a href="#/" className="back">
        ← Toernooien
      </a>
      <div className="row between wrap">
        <div>
          <h1>{t.name}</h1>
          <div className="muted">
            {formatDate(t.date)} · banen {t.courts.join(', ')}
          </div>
        </div>
        <span className={`badge ${t.status}`}>{STATUS_LABEL[t.status]}</span>
      </div>

      <MyRegistration data={data} me={me} reload={load} />
      {error && <div className="alert error">{error}</div>}

      <div className="tabs">
        {tabs.map((x) => (
          <button key={x} className={x === currentTab ? 'on' : ''} onClick={() => setTab(x)}>
            {TAB_LABEL[x]}
          </button>
        ))}
      </div>

      {currentTab === 'mijn' && (
        <>
          <MyMatch data={data} me={me} reload={load} registered={!!myReg?.active} />
          <Standings data={data} me={me} title="Klassement" />
        </>
      )}
      {currentTab === 'ronde' && <CurrentRound data={data} me={me} />}
      {currentTab === 'stand' && <Standings data={data} me={me} title="Klassement" />}
      {currentTab === 'uitslagen' && <Results data={data} me={me} isAdmin={isAdmin} reload={load} />}
      {currentTab === 'deelnemers' && <Participants data={data} me={me} />}
      {currentTab === 'beheer' && isAdmin && <Admin data={data} reload={load} />}
    </div>
  );
}

// ---------------------------------------------------------------------

function MyRegistration({ data, me, reload }: { data: TournamentData; me: string; reload: () => void }) {
  const t = data.tournament!;
  const reg = data.registrations.find((r) => r.player_id === me);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (t.status === 'finished') return null;
  const running = t.status === 'running';

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await fn();
      reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  function stop() {
    if (!confirm('Definitief stoppen? Je wordt uitgeschreven, krijgt geen punten in het klassement en wordt niet meer ingedeeld.')) return;
    run(() => setRegistration(t.id, false));
  }

  const active = reg?.active;
  const paused = !!reg?.paused;

  if (running && reg && !active) {
    return (
      <div className="card regbar out">
        <div>
          <b>Je bent uitgeschreven voor dit toernooi</b>
          <div className="muted small">Per ongeluk gestopt? Vraag de organisator om je terug te zetten.</div>
        </div>
      </div>
    );
  }

  return (
    <div className={`card regbar ${active ? (paused ? 'paused' : 'in') : ''}`}>
      <div>
        {active ? (
          running && paused ? (
            <>
              <b>Je slaat de volgende ronde over</b>
              <div className="muted small">Je krijgt daarvoor je gemiddelde punten. Daarna doe je vanzelf weer mee.</div>
            </>
          ) : (
            <b>Je doet mee</b>
          )
        ) : reg ? (
          <b>Je bent uitgeschreven</b>
        ) : (
          <b>Je bent nog niet ingeschreven</b>
        )}
        {error && <div className="alert error">{error}</div>}
      </div>
      <div className="regbtns">
        {active && running && (
          <button className="btn" disabled={busy} onClick={() => run(() => setPause(t.id, !paused))}>
            {paused ? 'Toch meedoen' : 'Volgende ronde uitzitten'}
          </button>
        )}
        {active ? (
          <button className={`btn ${running ? 'danger' : ''}`} disabled={busy} onClick={() => (running ? stop() : run(() => setRegistration(t.id, false)))}>
            {running ? 'Definitief stoppen' : 'Uitschrijven'}
          </button>
        ) : (
          <button className="btn primary" disabled={busy} onClick={() => run(() => setRegistration(t.id, true))}>
            Inschrijven
          </button>
        )}
      </div>
    </div>
  );
}

function currentRoundOf(data: TournamentData) {
  const round = data.rounds.reduce<(typeof data.rounds)[number] | null>(
    (best, r) => (!best || r.number > best.number ? r : best),
    null,
  );
  const games = round ? data.matches.filter((m) => m.round_id === round.id) : [];
  return { round, games };
}

function MyMatch({
  data,
  me,
  reload,
  registered,
}: {
  data: TournamentData;
  me: string;
  reload: () => void;
  registered: boolean;
}) {
  const { round, games } = currentRoundOf(data);
  const mine = games.find((m) => [m.a1, m.a2, m.b1, m.b2].includes(me));
  const open = games.filter((m) => m.score_a == null).length;
  const active = data.registrations.filter((r) => r.active).length;

  if (!round) {
    return (
      <div className="card center">
        {active < 4 ? 'Er zijn minimaal 4 deelnemers nodig om te beginnen.' : 'De eerste ronde wordt ingedeeld…'}
      </div>
    );
  }

  if (!mine) {
    const sitting = round.sitouts.includes(me);
    const rested = (round.rested ?? []).includes(me);
    return (
      <div className="card center bigmsg">
        <div className="roundno">Ronde {round.number}</div>
        {sitting ? (
          <>
            <div className="emoji">🪑</div>
            <h2>{rested ? 'Je slaat deze ronde over' : 'Je zit deze ronde uit'}</h2>
            <p className="muted">Je krijgt hiervoor je gemiddelde punten van dit toernooi.</p>
          </>
        ) : registered ? (
          <p>Je wordt vanaf de volgende ronde ingedeeld.</p>
        ) : (
          <p>Je bent niet ingedeeld in deze ronde.</p>
        )}
        <p className="muted">
          {open > 0 ? `Nog ${open} ${open === 1 ? 'baan' : 'banen'} bezig.` : 'Volgende ronde wordt ingedeeld…'}
        </p>
      </div>
    );
  }

  const inA = mine.a1 === me || mine.a2 === me;
  const partner = inA ? (mine.a1 === me ? mine.a2 : mine.a1) : mine.b1 === me ? mine.b2 : mine.b1;
  const opp: [string, string] = inA ? [mine.b1, mine.b2] : [mine.a1, mine.a2];
  const scored = mine.score_a != null;

  return (
    <div className="card bigmsg">
      <div className="roundno">Ronde {round.number}</div>
      <div className="courtbig">Baan {mine.court}</div>
      <div className="vs">
        <div>
          <div className="muted small">Jij speelt met</div>
          <div className="pname">{nameOf(data.profiles, partner)}</div>
        </div>
        <div className="vsword">tegen</div>
        <div>
          <div className="pname">
            <Team ids={opp} profiles={data.profiles} />
          </div>
        </div>
      </div>
      {scored ? (
        <div className="center">
          <div className="scoreline">
            {inA ? mine.score_a : mine.score_b} – {inA ? mine.score_b : mine.score_a}
          </div>
          <p>
            Jouw punten:{' '}
            <b>{matchPoints(inA ? mine.score_a! : mine.score_b!, inA ? mine.score_b! : mine.score_a!)}</b>
          </p>
          <p className="muted">
            {open > 0
              ? `Wachten op ${open} ${open === 1 ? 'andere baan' : 'andere banen'}… De volgende ronde verschijnt vanzelf.`
              : 'Volgende ronde wordt ingedeeld…'}
          </p>
        </div>
      ) : (
        <ScoreEntry match={mine} me={me} data={data} onSaved={reload} />
      )}
    </div>
  );
}

function ScoreEntry({
  match,
  me,
  data,
  onSaved,
}: {
  match: Match;
  me?: string;
  data: TournamentData;
  onSaved: () => void;
}) {
  const [winner, setWinner] = useState<'a' | 'b' | null>(null);
  const [loser, setLoser] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const loserNum = Number(loser);

  async function save() {
    if (!winner) return;
    const a = winner === 'a' ? TARGET : loserNum;
    const b = winner === 'b' ? TARGET : loserNum;
    if (!isValidScore(a, b)) return setError(`De verliezers hebben 0 t/m ${TARGET - 1} punten.`);
    const wNames = winner === 'a' ? [match.a1, match.a2] : [match.b1, match.b2];
    const label = wNames.map((x) => nameOf(data.profiles, x, me)).join(' & ');
    if (!confirm(`${TARGET}–${loserNum} gewonnen door ${label}. Klopt dit?`)) return;
    setBusy(true);
    setError('');
    try {
      await submitScore(match.id, a, b);
      onSaved();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="scoreentry">
      <div className="label">Wie heeft gewonnen?</div>
      <div className="pick2">
        <button className={winner === 'a' ? 'on' : ''} onClick={() => setWinner('a')}>
          <Team ids={[match.a1, match.a2]} profiles={data.profiles} me={me} />
        </button>
        <button className={winner === 'b' ? 'on' : ''} onClick={() => setWinner('b')}>
          <Team ids={[match.b1, match.b2]} profiles={data.profiles} me={me} />
        </button>
      </div>
      {winner && (
        <>
          <label className="label">
            Punten van de verliezers (0–{TARGET - 1})
            <input
              className="scoreinput"
              type="number"
              inputMode="numeric"
              min={0}
              max={TARGET - 1}
              value={loser}
              onChange={(e) => setLoser(e.target.value)}
              autoFocus
            />
          </label>
          <button className="btn primary block" disabled={busy || loser === ''} onClick={save}>
            Score opslaan
          </button>
        </>
      )}
      {error && <div className="alert error">{error}</div>}
    </div>
  );
}

function CurrentRound({ data, me }: { data: TournamentData; me: string }) {
  const { round, games } = currentRoundOf(data);
  if (!round) return <div className="card muted">Nog geen ronde ingedeeld.</div>;
  return (
    <div className="card">
      <h2>Ronde {round.number}</h2>
      <div className="stack">
        {games.map((m) => (
          <GameLine key={m.id} m={m} profiles={data.profiles} me={me} />
        ))}
      </div>
      {round.sitouts.length > 0 && (
        <p className="muted">
          Zit uit: {round.sitouts.map((s) => nameOf(data.profiles, s, me)).join(', ')}
        </p>
      )}
    </div>
  );
}

function Standings({ data, me, title }: { data: TournamentData; me: string; title?: string }) {
  const activeIds = data.registrations.filter((r) => r.active).map((r) => r.player_id);
  const activeSet = new Set(activeIds);
  const stopped = data.registrations.filter((r) => !r.active && data.matches.some((m) => [m.a1, m.a2, m.b1, m.b2].includes(r.player_id)));
  const rows = computeStandings(activeIds, data.matches, data.rounds).filter(
    (r) => activeSet.has(r.playerId) && r.played + r.sitouts > 0,
  );
  const anyScored = data.matches.some((m) => m.score_a != null);
  if (rows.length === 0 || !anyScored) return title ? null : <div className="card muted">Nog geen uitslagen.</div>;
  return (
    <div className="card tablewrap">
      {title && <h2 className="cardtitle">{title}</h2>}
      <table className="standings">
        <thead>
          <tr>
            <th>#</th>
            <th>Naam</th>
            <th>Gespeeld</th>
            <th>Punten</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.playerId} className={r.playerId === me ? 'mine' : ''}>
              <td>{i + 1}</td>
              <td>{nameOf(data.profiles, r.playerId)}</td>
              <td>{r.played}</td>
              <td>
                <b>{fmt(Math.round(r.total * 10) / 10)}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {stopped.length > 0 && (
        <p className="muted small">
          Uitgeschreven (geen punten): {stopped.map((r) => nameOf(data.profiles, r.player_id)).join(', ')}
        </p>
      )}
      <p className="muted small">
        Gemaakte punten + 10 bij winst, −5 bij verlies (nooit onder 0). Uitzitten levert je gemiddelde op.
      </p>
    </div>
  );
}

function Results({
  data,
  me,
  isAdmin,
  reload,
}: {
  data: TournamentData;
  me: string;
  isAdmin: boolean;
  reload: () => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const rounds = [...data.rounds].sort((a, b) => b.number - a.number);
  if (rounds.length === 0) return <div className="card muted">Nog geen rondes gespeeld.</div>;
  return (
    <div className="stack">
      {rounds.map((r) => (
        <div className="card" key={r.id}>
          <h3>Ronde {r.number}</h3>
          <div className="stack">
            {data.matches
              .filter((m) => m.round_id === r.id)
              .map((m) => (
                <div key={m.id}>
                  <GameLine m={m} profiles={data.profiles} me={me} />
                  {isAdmin &&
                    (editing === m.id ? (
                      <AdminScoreEdit
                        match={m}
                        data={data}
                        onDone={() => {
                          setEditing(null);
                          reload();
                        }}
                      />
                    ) : (
                      <button className="link small" onClick={() => setEditing(m.id)}>
                        score wijzigen
                      </button>
                    ))}
                </div>
              ))}
          </div>
          {r.sitouts.length > 0 && (
            <p className="muted small">Uitgezeten: {r.sitouts.map((s) => nameOf(data.profiles, s, me)).join(', ')}</p>
          )}
        </div>
      ))}
    </div>
  );
}

function AdminScoreEdit({ match, data, onDone }: { match: Match; data: TournamentData; onDone: () => void }) {
  const [a, setA] = useState(match.score_a?.toString() ?? '');
  const [b, setB] = useState(match.score_b?.toString() ?? '');
  const [error, setError] = useState('');
  async function save(clear = false) {
    try {
      if (clear) {
        if (!confirm('Score wissen? Let op: dit kan alleen als er nog geen nieuwe ronde is.')) return;
        await submitScore(match.id, null, null);
      } else {
        const na = Number(a);
        const nb = Number(b);
        if (!isValidScore(na, nb)) return setError(`Eén team heeft ${TARGET}, het andere 0 t/m ${TARGET - 1}.`);
        await submitScore(match.id, na, nb);
      }
      onDone();
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <div className="adminedit">
      <label>
        <Team ids={[match.a1, match.a2]} profiles={data.profiles} />
        <input type="number" inputMode="numeric" value={a} onChange={(e) => setA(e.target.value)} />
      </label>
      <label>
        <Team ids={[match.b1, match.b2]} profiles={data.profiles} />
        <input type="number" inputMode="numeric" value={b} onChange={(e) => setB(e.target.value)} />
      </label>
      <div className="row">
        <button className="btn primary" onClick={() => save()}>
          Opslaan
        </button>
        {match.score_a != null && (
          <button className="btn" onClick={() => save(true)}>
            Wissen
          </button>
        )}
        <button className="link" onClick={onDone}>
          Annuleren
        </button>
      </div>
      {error && <div className="alert error">{error}</div>}
    </div>
  );
}

function Participants({ data, me }: { data: TournamentData; me: string }) {
  const active = data.registrations.filter((r) => r.active);
  const stopped = data.registrations.filter((r) => !r.active);
  return (
    <div className="card">
      {active.length === 0 && <p className="muted">Nog niemand ingeschreven.</p>}
      <ol className="plist">
        {active.map((r) => (
          <li key={r.player_id} className={r.player_id === me ? 'mine' : ''}>
            {nameOf(data.profiles, r.player_id)}
            {r.paused && data.tournament!.status === 'running' && <span className="badge">slaat ronde over</span>}
          </li>
        ))}
      </ol>
      {stopped.length > 0 && (
        <p className="muted small">
          {data.tournament!.status === 'open' ? 'Uitgeschreven' : 'Gestopt'}:{' '}
          {stopped.map((r) => nameOf(data.profiles, r.player_id)).join(', ')}
        </p>
      )}
    </div>
  );
}

// ---------- Beheer ----------------------------------------------------

function Admin({ data, reload }: { data: TournamentData; reload: () => void }) {
  const t = data.tournament!;
  const [courts, setCourts] = useState<number[]>(t.courts);
  const [name, setName] = useState(t.name);
  const [date, setDate] = useState(t.date);
  const [addId, setAddId] = useState('');
  const [contacts, setContacts] = useState<Map<string, AdminPlayer>>(new Map());
  useEffect(() => {
    loadAdminPlayers()
      .then((ps) => setContacts(new Map(ps.map((p) => [p.id, p]))))
      .catch(() => setContacts(new Map()));
  }, [data.registrations.length]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { round, games } = currentRoundOf(data);
  const active = data.registrations.filter((r) => r.active);
  const activeEmails = active.map((r) => contacts.get(r.player_id)?.email).filter(Boolean).join(', ');
  const activePhones = active
    .map((r) => contacts.get(r.player_id)?.phone ?? data.details.get(r.player_id)?.phone)
    .filter(Boolean)
    .join('\n');
  const notRegistered = [...data.profiles.values()]
    .filter((p) => !data.registrations.some((r) => r.player_id === p.id && r.active))
    .sort((a, b) => a.name.localeCompare(b.name));

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await fn();
      reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const courtsChanged = courts.join() !== t.courts.join();
  const roundOpen = t.status === 'running' && !!round && games.some((m) => m.score_a == null);
  const usedCourts = new Set(games.map((m) => m.court));
  const freeCourts = roundOpen ? t.courts.filter((c) => !usedCourts.has(c)) : [];
  const activeFree = new Set(active.filter((r) => !r.paused).map((r) => r.player_id));
  const waiting = round ? round.sitouts.filter((id) => activeFree.has(id) && !(round.rested ?? []).includes(id)) : [];
  const extraPossible = Math.min(freeCourts.length, Math.floor(waiting.length / 4));
  const detailsChanged = name !== t.name || date !== t.date;
  const roundHasScores = games.some((m) => m.score_a != null);

  return (
    <div className="stack">
      {error && <div className="alert error">{error}</div>}

      <div className="card">
        <h3>Toernooi</h3>
        {t.status === 'open' && (
          <>
            <p className="muted small">
              {active.length} deelnemers. Bij start wordt ronde 1 direct ingedeeld op{' '}
              {Math.min(t.courts.length, Math.floor(active.length / 4))} banen.
            </p>
            <button
              className="btn primary block"
              disabled={busy || active.length < 4}
              onClick={() => run(() => updateTournament(t.id, { status: 'running' }))}
            >
              Start toernooi
            </button>
            {active.length < 4 && (
              <p className="muted small">Je hebt minimaal 4 ingeschreven deelnemers nodig om te starten.</p>
            )}
          </>
        )}
        {t.status === 'running' && (
          <div className="stack">
            {round && !roundHasScores && (
              <button
                className="btn block"
                disabled={busy}
                onClick={() => {
                  if (!confirm(`Ronde ${round.number} opnieuw indelen met de huidige deelnemers en banen?`)) return;
                  run(async () => {
                    await deleteRound(round.id);
                    const fresh = await loadTournament(t.id);
                    await generateNextRound(fresh);
                  });
                }}
              >
                Ronde {round.number} opnieuw indelen
              </button>
            )}
            {round && roundHasScores && (
              <p className="muted small">
                Ronde {round.number} is al deels gespeeld en kan niet opnieuw worden ingedeeld. Wijzigingen in
                deelnemers of banen gelden vanaf de volgende ronde.
              </p>
            )}
            <button
              className="btn danger block"
              disabled={busy}
              onClick={() => {
                if (!confirm('Toernooi afsluiten? Rondes waarin nog niets is gespeeld worden verwijderd.')) return;
                run(() => finishTournament(data));
              }}
            >
              Toernooi afsluiten
            </button>
          </div>
        )}
        {t.status === 'finished' && (
          <button className="btn block" disabled={busy} onClick={() => run(() => updateTournament(t.id, { status: 'running' }))}>
            Toernooi heropenen
          </button>
        )}
      </div>

      <div className="card">
        <h3>Banen</h3>
        <CourtPicker value={courts} onChange={setCourts} />
        {courtsChanged && (
          <button
            className="btn primary"
            disabled={busy || courts.length === 0}
            onClick={() => run(() => updateTournament(t.id, { courts }))}
          >
            Banen opslaan
          </button>
        )}
        {t.status === 'running' && (
          <p className="muted small">
            Je kunt banen tijdens het toernooi toevoegen of weghalen. De volgende ronde wordt met de nieuwe banen
            ingedeeld.
          </p>
        )}
        {extraPossible > 0 && !courtsChanged && (
          <div className="callout">
            <b>
              {freeCourts.length === 1 ? `Baan ${freeCourts[0]} is vrij` : `Banen ${freeCourts.join(', ')} zijn vrij`} en{' '}
              {waiting.length} spelers zitten deze ronde uit.
            </b>
            <button
              className="btn primary block"
              disabled={busy}
              onClick={() => run(() => startOnFreeCourts(data))}
            >
              Nu {extraPossible === 1 ? 'een extra wedstrijd' : `${extraPossible} extra wedstrijden`} starten
            </button>
          </div>
        )}
      </div>

      <div className="card">
        <h3>
          Deelnemers · {active.length} doen mee
        </h3>
        <table className="admintable">
          <tbody>
            {data.registrations.map((r) => (
              <tr key={r.player_id} className={r.active ? '' : 'dim'}>
                <td>
                  <PlayerInfo id={r.player_id} data={data} email={contacts.get(r.player_id)?.email} />
                  {r.paused && t.status === 'running' && <span className="badge">slaat volgende ronde over</span>}
                </td>
                <td>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={r.active}
                      disabled={busy}
                      onChange={(e) => run(() => adminUpdateRegistration(t.id, r.player_id, { active: e.target.checked }))}
                    />
                    doet mee
                  </label>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {notRegistered.length > 0 && t.status !== 'finished' && (
          <div className="row">
            <select value={addId} onChange={(e) => setAddId(e.target.value)}>
              <option value="">Speler toevoegen…</option>
              {notRegistered.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              className="btn"
              disabled={!addId || busy}
              onClick={() => run(async () => {
                await adminAddPlayer(t.id, addId);
                setAddId('');
              })}
            >
              Toevoegen
            </button>
          </div>
        )}
        <div className="row wrap">
          <CopyButton text={activeEmails} label="Kopieer e-mailadressen" />
          <CopyButton text={activePhones} label="Kopieer 06-nummers" />
        </div>
        <p className="muted small">Spelers moeten eerst zelf een account hebben gemaakt.</p>
      </div>

      <div className="card form">
        <h3>Gegevens</h3>
        <label>
          Naam
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Datum
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {detailsChanged && (
          <button className="btn primary" disabled={busy} onClick={() => run(() => updateTournament(t.id, { name, date }))}>
            Opslaan
          </button>
        )}
        <button
          className="btn danger"
          disabled={busy}
          onClick={() => {
            if (!confirm(`“${t.name}” definitief verwijderen, inclusief alle uitslagen?`)) return;
            run(async () => {
              await deleteTournament(t.id);
              window.location.hash = '/';
            });
          }}
        >
          Toernooi verwijderen
        </button>
      </div>
    </div>
  );
}

function PlayerInfo({ id, data, email }: { id: string; data: TournamentData; email?: string }) {
  const d = data.details.get(id);
  return (
    <div className="pinfo">
      <b>{nameOf(data.profiles, id)}</b>
      {d ? (
        <div className="pmeta">
          <span className="chip">niv. {formatLevel(d.level)}</span>
          <span className={`chip ${d.member ? 'yes' : ''}`}>{d.member === null ? 'lid ?' : d.member ? 'lid Pim Mulier' : 'geen lid'}</span>
          {d.phone && (
            <a className="chip tel" href={`tel:${d.phone}`}>
              {formatPhone(d.phone)}
            </a>
          )}
          {email && (
            <a className="chip tel" href={`mailto:${email}`}>
              {email}
            </a>
          )}
        </div>
      ) : (
        <div className="muted small">geen gegevens ingevuld</div>
      )}
      {d?.note && <div className="pnote">“{d.note}”</div>}
    </div>
  );
}
