import { useState } from 'react';
import type { Match, Profile } from '../lib/types';

export function formatDate(iso: string): string {
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

export function nameOf(profiles: Map<string, Profile>, id: string, me?: string): string {
  if (me && id === me) return 'Jij';
  return profiles.get(id)?.name ?? 'Onbekend';
}

export function CourtPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="courts">
      {[1, 2, 3, 4, 5, 6, 7, 8].map((c) => {
        const on = value.includes(c);
        return (
          <button
            type="button"
            key={c}
            className={`court ${on ? 'on' : ''}`}
            onClick={() => onChange(on ? value.filter((x) => x !== c) : [...value, c].sort((a, b) => a - b))}
          >
            {c}
          </button>
        );
      })}
    </div>
  );
}

export function Team({ ids, profiles, me }: { ids: [string, string]; profiles: Map<string, Profile>; me?: string }) {
  const [x, y] = me && ids[1] === me ? [ids[1], ids[0]] : ids;
  return (
    <span className={`team ${me && ids.includes(me) ? 'mine' : ''}`}>
      {nameOf(profiles, x, me)} &amp; {nameOf(profiles, y, me)}
    </span>
  );
}

export function GameLine({
  m,
  profiles,
  me,
}: {
  m: Match;
  profiles: Map<string, Profile>;
  me?: string;
}) {
  const scored = m.score_a != null && m.score_b != null;
  const aWon = scored && m.score_a! > m.score_b!;
  return (
    <div className="game">
      <div className="courtno">Baan {m.court}</div>
      <div className="teams">
        <div className={scored ? (aWon ? 'win' : 'lose') : ''}>
          <Team ids={[m.a1, m.a2]} profiles={profiles} me={me} />
          {scored && <b className="sc">{m.score_a}</b>}
        </div>
        <div className={scored ? (aWon ? 'lose' : 'win') : ''}>
          <Team ids={[m.b1, m.b2]} profiles={profiles} me={me} />
          {scored && <b className="sc">{m.score_b}</b>}
        </div>
      </div>
      {!scored && <span className="badge running">bezig</span>}
    </div>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      window.prompt('Kopieer deze tekst:', text);
    }
    setDone(true);
    setTimeout(() => setDone(false), 1800);
  }
  return (
    <button type="button" className="btn" disabled={!text} onClick={copy}>
      {done ? 'Gekopieerd ✓' : label}
    </button>
  );
}
