import { useEffect, useMemo, useState } from 'react';
import { loadAdminEmails, loadAdminPlayers, setAdmin, type AdminPlayer } from '../lib/api';
import { errorText, supabase } from '../lib/supabase';
import { formatLevel, formatPhone } from '../logic/profile';
import { CopyButton } from './shared';

export function Players() {
  const [players, setPlayers] = useState<AdminPlayer[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [admins, setAdmins] = useState<Set<string> | null>(null);
  const [myEmail, setMyEmail] = useState('');
  const [adminError, setAdminError] = useState('');

  const loadAdmins = () =>
    loadAdminEmails()
      .then(setAdmins)
      .catch(() => setAdmins(null));

  useEffect(() => {
    loadAdminPlayers()
      .then(setPlayers)
      .catch((e) => setError(errorText(e)));
    loadAdmins();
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
    const s = q.trim().toLowerCase();
    if (!s) return players;
    return players.filter((p) =>
      [p.name, p.email, p.phone ?? '', p.note ?? ''].some((x) => x.toLowerCase().includes(s)),
    );
  }, [players, q]);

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
        <input
          type="search"
          placeholder="Zoek op naam, e-mail, nummer of opmerking"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="row wrap">
          <CopyButton text={emails.join(', ')} label={`Kopieer ${emails.length} e-mailadressen`} />
          <CopyButton text={phones.join('\n')} label={`Kopieer ${phones.length} 06-nummers`} />
        </div>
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
