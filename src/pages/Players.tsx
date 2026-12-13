import { useEffect, useMemo, useState } from 'react';
import { loadAdminEmails, loadAdminPlayers, setAdmin, type AdminPlayer } from '../lib/api';
import { errorText, supabase } from '../lib/supabase';
import { formatLevel, formatPhone } from '../logic/profile';
import { CopyButton, formatDate } from './shared';
import { toGoogleCsv } from '../logic/contacts';
import type { Registration, Tournament } from '../lib/types';

export function Players() {
  const [players, setPlayers] = useState<AdminPlayer[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [admins, setAdmins] = useState<Set<string> | null>(null);
  const [myEmail, setMyEmail] = useState('');
  const [adminError, setAdminError] = useState('');
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [regs, setRegs] = useState<Registration[]>([]);
  const [filter, setFilter] = useState('all'); // all | in:<id> | out:<id>

  const loadAdmins = () =>
    loadAdminEmails()
      .then(setAdmins)
      .catch(() => setAdmins(null));

  useEffect(() => {
    loadAdminPlayers()
      .then(setPlayers)
      .catch((e) => setError(errorText(e)));
    loadAdmins();
    Promise.all([
      supabase.from('tournaments').select('*').order('date', { ascending: false }),
      supabase.from('registrations').select('*'),
    ]).then(([t, r]) => {
      const ts = (t.data ?? []) as Tournament[];
      setTournaments(ts);
      setRegs((r.data ?? []) as Registration[]);
    });
    supabase.auth.getSession().then(({ data }) => setMyEmail((data.session?.user.email ?? '').toLowerCase()));
  }, []);

  async function toggleAdmin(p: AdminPlayer, on: boolean) {
    const verb = on ? `${p.name} beheerder maken? Diegene kan dan toernooien aanmaken en alle spelersgegevens zien.` : `Beheerrechten van ${p.name} intrekken?`;
    if (!window.confirm(verb)) return;
    setAdminError('');
    try {
      await setAdmin(p.email, on);
      await loadAdmins();
    } catch (e) {
      setAdminError(errorText(e));
    }
  }

  const shown = useMemo(() => {
    if (!players) return [];
    let list = players;
    const [kind, tid] = filter.split(':');
    if (tid) {
      const inT = new Set(regs.filter((r) => r.tournament_id === tid && r.active).map((r) => r.player_id));
      list = list.filter((p) => (kind === 'in' ? inT.has(p.id) : !inT.has(p.id)));
    }
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter((p) =>
      [p.name, p.email, p.phone ?? '', p.note ?? ''].some((x) => x.toLowerCase().includes(s)),
    );
  }, [players, q, filter, regs]);

  function download() {
    const csv = toGoogleCsv(shown);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'padel-carousel-contacten.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  if (error) {
    return (
      <div>
        <h1>Spelers</h1>
        <div className="alert error">
          {/function .*admin_players|Could not find the function/i.test(error)
            ? 'De spelerslijst staat nog niet in de database. Draai eerst update 003 in Supabase (zie README).'
            : error}
        </div>
      </div>
    );
  }
  if (!players) return <p className="muted">Laden…</p>;

  const emails = shown.map((p) => p.email).filter(Boolean);
  const phones = shown.map((p) => p.phone).filter((x): x is string => !!x);

  return (
    <div>
      <h1>Spelers</h1>
      <p className="muted small">
        {players.length} accounts. Alleen jij als beheerder ziet deze pagina.
      </p>
      <div className="card stack">
        <label>
          Toon
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">Alle accounts ({players.length})</option>
            {tournaments.map((t) => {
              const n = regs.filter((r) => r.tournament_id === t.id && r.active).length;
              return [
                <option key={`in${t.id}`} value={`in:${t.id}`}>
                  Ingeschreven voor {t.name} – {formatDate(t.date)} ({n})
                </option>,
                <option key={`out${t.id}`} value={`out:${t.id}`}>
                  Wel account, niet ingeschreven voor {t.name} ({players.length - n})
                </option>,
              ];
            })}
          </select>
        </label>
        <input
          type="search"
          placeholder="Zoek op naam, e-mail, nummer of opmerking"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="row wrap">
          <CopyButton text={emails.join(', ')} label={`Kopieer ${emails.length} e-mailadressen`} />
          <CopyButton text={phones.join('\n')} label={`Kopieer ${phones.length} 06-nummers`} />
          <button className="btn primary" disabled={!shown.length} onClick={download}>
            Download voor Google Contacten ({shown.length})
          </button>
        </div>
        <p className="hint muted small">
          Het bestand zet <b>PM PC</b> achter elke naam en het label <b>Padel Carousel</b> erbij. Importeren:
          contacts.google.com → <b>Importeren</b> → kies het bestand.
        </p>
      </div>
      {admins === null && (
        <div className="alert error">Beheerders toevoegen kan pas na update 004 in Supabase (zie README).</div>
      )}
      {adminError && <div className="alert error">{adminError}</div>}
      <div className="stack">
        {shown.map((p) => (
          <div className="card playercard" key={p.id}>
            <div className="row between wrap">
              <b>{p.name}</b>
              {p.level != null && <span className="levelbadge">{formatLevel(p.level)}</span>}
            </div>
            <div className="contact">
              <a href={`mailto:${p.email}`}>{p.email}</a>
              {p.phone ? <a href={`tel:${p.phone}`}>{formatPhone(p.phone)}</a> : <span className="muted">geen 06-nummer</span>}
            </div>
            <div className="pmeta">
              <span className={`chip ${p.member ? 'yes' : ''}`}>
                {p.member === null ? 'lid: onbekend' : p.member ? 'lid Pim Mulier' : 'geen lid'}
              </span>
            </div>
            {p.note && <div className="pnote">“{p.note}”</div>}
            {admins && (
              <div className="row">
                {admins.has(p.email.toLowerCase()) ? (
                  <>
                    <span className="badge me">beheerder</span>
                    {p.email.toLowerCase() !== myEmail && (
                      <button className="link small" onClick={() => toggleAdmin(p, false)}>
                        rechten intrekken
                      </button>
                    )}
                  </>
                ) : (
                  <button className="link small" onClick={() => toggleAdmin(p, true)}>
                    Maak beheerder
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
        {shown.length === 0 && <div className="card muted">Geen spelers gevonden.</div>}
      </div>
    </div>
  );
}
