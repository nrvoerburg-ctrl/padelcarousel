// Puntentelling PadelCarousel
// - elk gemaakt punt = 1 punt (spelen tot 21, hardcap)
// - winst: +10 bonus
// - verlies: -5, per wedstrijd nooit onder 0
// - uitzitten: je krijgt je gemiddelde per gespeelde wedstrijd van dit toernooi

export const WIN_BONUS = 10;
export const LOSS_PENALTY = 5;
export const TARGET = 21;

export interface MatchLike {
  a1: string;
  a2: string;
  b1: string;
  b2: string;
  score_a: number | null;
  score_b: number | null;
}

export interface RoundLike {
  sitouts: string[];
}

export function matchPoints(own: number, opp: number): number {
  return own > opp ? own + WIN_BONUS : Math.max(0, own - LOSS_PENALTY);
}

export function isValidScore(a: number, b: number): boolean {
  return (
    Number.isInteger(a) && Number.isInteger(b) &&
    a >= 0 && b >= 0 && a <= TARGET && b <= TARGET &&
    a !== b && Math.max(a, b) === TARGET
  );
}

export interface StandingRow {
  playerId: string;
  played: number;
  wins: number;
  pointsFor: number;      // gemaakte punten in wedstrijden
  matchPoints: number;    // punten uit gespeelde wedstrijden (incl. bonus/straf)
  sitouts: number;
  average: number;        // gemiddelde per gespeelde wedstrijd
  total: number;          // matchPoints + sitouts * average
}

export function computeStandings(
  playerIds: string[],
  matches: MatchLike[],
  rounds: RoundLike[],
): StandingRow[] {
  const rows = new Map<string, StandingRow>();
  const row = (id: string) => {
    let r = rows.get(id);
    if (!r) {
      r = { playerId: id, played: 0, wins: 0, pointsFor: 0, matchPoints: 0, sitouts: 0, average: 0, total: 0 };
      rows.set(id, r);
    }
    return r;
  };
  playerIds.forEach(row);

  for (const m of matches) {
    if (m.score_a == null || m.score_b == null) continue;
    for (const [id, own, opp] of [
      [m.a1, m.score_a, m.score_b],
      [m.a2, m.score_a, m.score_b],
      [m.b1, m.score_b, m.score_a],
      [m.b2, m.score_b, m.score_a],
    ] as const) {
      const r = row(id);
      r.played += 1;
      r.pointsFor += own;
      r.matchPoints += matchPoints(own, opp);
      if (own > opp) r.wins += 1;
    }
  }
  for (const rd of rounds) for (const id of rd.sitouts) row(id).sitouts += 1;

  for (const r of rows.values()) {
    r.average = r.played > 0 ? r.matchPoints / r.played : 0;
    r.total = r.matchPoints + r.sitouts * r.average;
  }
  return [...rows.values()].sort(
    (x, y) => y.total - x.total || y.average - x.average || y.wins - x.wins,
  );
}

export function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');
}
