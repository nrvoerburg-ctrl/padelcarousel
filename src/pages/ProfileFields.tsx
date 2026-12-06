import { useState, type FormEvent } from 'react';
import { saveMyDetails } from '../lib/api';
import { errorText } from '../lib/supabase';
import type { PlayerDetails } from '../lib/types';
import {
  formatLevel,
  isValidLevel,
  LEVEL_DEFAULT,
  LEVEL_MAX,
  LEVEL_MIN,
  LEVEL_STEP,
  normalizePhone,
} from '../logic/profile';
import { APP_NAME, PHOTOS } from '../lib/brand';

export interface ProfileForm {
  phone: string;
  member: boolean | null;
  level: number;
  note: string;
}

export function emptyForm(d?: PlayerDetails | null): ProfileForm {
  return {
    phone: d?.phone ?? '',
    member: d?.member ?? null,
    level: d?.level != null && d.level !== '' ? Number(d.level) : LEVEL_DEFAULT,
    note: d?.note ?? '',
  };
}

/** Geeft een foutmelding terug, of null als alles klopt. */
export function validateForm(f: ProfileForm): string | null {
  if (!normalizePhone(f.phone)) return 'Vul een geldig 06-nummer in, bijv. 06 1234 5678.';
  if (f.member === null) return 'Geef aan of je lid bent bij Pim Mulier.';
  if (!isValidLevel(f.level)) return 'Kies je niveau tussen 5 en 8.';
  return null;
}

export function ProfileFields({ value, onChange }: { value: ProfileForm; onChange: (v: ProfileForm) => void }) {
  const set = (patch: Partial<ProfileForm>) => onChange({ ...value, ...patch });
  const ticks: number[] = [];
  for (let x = LEVEL_MIN; x <= LEVEL_MAX; x += 1) ticks.push(x);
  return (
    <>
      <label>
        06-nummer
        <input
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="06 1234 5678"
          value={value.phone}
          onChange={(e) => set({ phone: e.target.value })}
          required
        />
        <small className="muted">Alleen zichtbaar voor de organisator, voor als er iets verandert.</small>
      </label>

      <div className="label">
        Lid bij Pim Mulier?
        <div className="segmented yesno">
          <button type="button" className={value.member === true ? 'on' : ''} onClick={() => set({ member: true })}>
            Ja
          </button>
          <button type="button" className={value.member === false ? 'on' : ''} onClick={() => set({ member: false })}>
            Nee
          </button>
        </div>
      </div>

      <div className="label">
        <div className="row between">
          <span>Niveau</span>
          <span className="levelvalue">{formatLevel(value.level)}</span>
        </div>
        <input
          className="slider"
          type="range"
          min={LEVEL_MIN}
          max={LEVEL_MAX}
          step={LEVEL_STEP}
          value={value.level}
          onChange={(e) => set({ level: Number(e.target.value) })}
          aria-label="Niveau"
        />
        <div className="ticks" aria-hidden>
          {ticks.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      </div>

      <label>
        <span>
          Opmerkingen <span className="muted small">(optioneel)</span>
        </span>
        <textarea
          rows={3}
          maxLength={500}
          value={value.note}
          onChange={(e) => set({ note: e.target.value })}
          placeholder="Bijv. een blessure, voorkeur voor links of rechts, of iets anders dat de organisator moet weten."
        />
      </label>
    </>
  );
}

export function toDetails(id: string, f: ProfileForm): PlayerDetails {
  return {
    id,
    phone: normalizePhone(f.phone),
    member: f.member,
    level: f.level,
    note: f.note.trim() || null,
  };
}

/** Scherm voor spelers die hun gegevens nog niet hebben ingevuld (bijv. accounts van vóór deze update). */
export function CompleteProfileScreen({
  me,
  current,
  onDone,
}: {
  me: string;
  current: PlayerDetails | null;
  onDone: () => void;
}) {
  const [form, setForm] = useState<ProfileForm>(emptyForm(current));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = validateForm(form);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await saveMyDetails(toDetails(me, form));
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page narrow">
      <div className="photohead small" style={{ backgroundImage: `url(${PHOTOS.net})` }}>
        <div>
          <div className="eyebrow">{APP_NAME}</div>
          <h1>Welkom! Nog een paar vragen</h1>
        </div>
      </div>
      <form className="card form" onSubmit={submit}>
        <p className="muted">Zo kan de organisator de middag goed indelen en je bereiken als er iets verandert.</p>
        <ProfileFields value={form} onChange={setForm} />
        {error && <div className="alert error">{error}</div>}
        <button className="btn primary block" disabled={busy}>
          Opslaan en verder
        </button>
      </form>
    </div>
  );
}
