// Speelsterkte voor de indeling.
// - Zolang er nog niets gespeeld is: op opgegeven niveau (5 = best, 8 = minst sterk).
// - Daarna: op totaal aantal punten in dit toernooi (uitzitten telt mee als gemiddelde).
//   Wie nog geen wedstrijd speelde, krijgt de gemiddelde punten van spelers met
//   (ongeveer) hetzelfde niveau, of anders het middenveld.

import { computeStandings, type MatchLike, type RoundLike } from './scoring';

export function levelStrength(level: number | null | undefined): number {
  // 5 → 3, 6,5 → 1,5, 8 → 0. Onbekend niveau = middenveld (6,5).
  const l = level == null || Number.isNaN(Number(level)) ? 6.5 : Number(level);
  return 8 - l;
}

export function computeRatings(
  players: string[],
  matches: MatchLike[],
  rounds: RoundLike[],
  levels: Map<string, number | null>,
): Record<string, number> {
  const out: Record<string, number> = {};
  const anyPlayed = matches.some((m) => m.score_a != null);
  const tieBreak = (id: string) => levelStrength(levels.get(id)) / 1000;

  if (!anyPlayed) {
    for (const id of players) out[id] = levelStrength(levels.get(id));
    return out;
  }

  const rows = new Map(computeStandings(players, matches, rounds).map((r) => [r.playerId, r]));
  const played = players.filter((id) => (rows.get(id)?.played ?? 0) > 0);
  const totals = played.map((id) => rows.get(id)!.total).sort((a, b) => a - b);
  const median = totals.length ? totals[Math.floor(totals.length / 2)] : 0;

  for (const id of players) {
    const r = rows.get(id);
    if (r && r.played > 0) {
      out[id] = r.total + tieBreak(id);
      continue;
    }
    const lvl = levels.get(id);
    const similar =
      lvl == null
        ? []
        : played.filter((o) => {
            const ol = levels.get(o);
            return ol != null && Math.abs(Number(ol) - Number(lvl)) <= 0.5;
          });
    const est = similar.length
      ? similar.reduce((s, o) => s + rows.get(o)!.total, 0) / similar.length
      : median;
    out[id] = est + tieBreak(id);
  }
  return out;
}
