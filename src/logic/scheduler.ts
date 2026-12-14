// Indeling van een nieuwe ronde (wisselende partners).
// 1. Kies uitzitters eerlijk: wie het minst heeft uitgezeten (en het langst geleden) zit uit.
// 2. Deel de overige spelers in groepjes van 4 en kies per groepje de teams,
//    zodat je zo min mogelijk met dezelfde partner en tegen dezelfde tegenstanders speelt.

export interface Game {
  court: number;
  a1: string;
  a2: string;
  b1: string;
  b2: string;
}

export interface PastGame {
  a1: string;
  a2: string;
  b1: string;
  b2: string;
}

export interface PastRound {
  number: number;
  sitouts: string[];
}

export interface PlanInput {
  players: string[];          // actieve deelnemers
  courts: number[];           // beschikbare baannummers
  history: PastGame[];        // eerdere wedstrijden in dit toernooi
  rounds: PastRound[];        // eerdere rondes (voor uitzitters)
  rng?: () => number;
  restarts?: number;
  /** Speelsterkte per speler (hoger = sterker). Als gegeven, spelen gelijkwaardige spelers tegen elkaar. */
  ratings?: Record<string, number>;
}

export interface Plan {
  games: Game[];
  sitouts: string[];
}

const PARTNER_WEIGHT = 100;
const OPPONENT_WEIGHT = 10;
const SPREAD_WEIGHT = 25; // straf per plek dat een groepje verder uit elkaar ligt dan 4 opeenvolgende plekken
const BALANCE_WEIGHT = 2; // straf voor ongelijke teams binnen een wedstrijd

const key = (x: string, y: string) => (x < y ? `${x}|${y}` : `${y}|${x}`);

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function gamesPossible(playerCount: number, courtCount: number): number {
  return Math.max(0, Math.min(courtCount, Math.floor(playerCount / 4)));
}

export function chooseSitouts(
  players: string[],
  count: number,
  rounds: PastRound[],
  rng: () => number,
): string[] {
  if (count <= 0) return [];
  const times = new Map<string, number>();
  const last = new Map<string, number>();
  for (const r of rounds) {
    for (const id of r.sitouts) {
      times.set(id, (times.get(id) ?? 0) + 1);
      last.set(id, Math.max(last.get(id) ?? 0, r.number));
    }
  }
  // Eerst schudden zodat gelijke gevallen willekeurig worden beslist (sort is stabiel).
  const sorted = shuffle(players, rng).sort(
    (x, y) =>
      (times.get(x) ?? 0) - (times.get(y) ?? 0) ||
      (last.get(x) ?? 0) - (last.get(y) ?? 0),
  );
  return sorted.slice(0, count);
}

type Split = [string, string, string, string]; // a1, a2, b1, b2

export function planRound(input: PlanInput): Plan {
  const rng = input.rng ?? Math.random;
  const courts = [...new Set(input.courts)].sort((a, b) => a - b);
  const nGames = gamesPossible(input.players.length, courts.length);
  if (nGames === 0) return { games: [], sitouts: [...input.players] };

  const sitouts = chooseSitouts(
    input.players,
    input.players.length - nGames * 4,
    input.rounds,
    rng,
  );
  const sitSet = new Set(sitouts);
  const playing = input.players.filter((p) => !sitSet.has(p));

  const partner = new Map<string, number>();
  const opponent = new Map<string, number>();
  const inc = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const g of input.history) {
    inc(partner, key(g.a1, g.a2));
    inc(partner, key(g.b1, g.b2));
    for (const x of [g.a1, g.a2]) for (const y of [g.b1, g.b2]) inc(opponent, key(x, y));
  }
  const pc = (x: string, y: string) => partner.get(key(x, y)) ?? 0;
  const oc = (x: string, y: string) => opponent.get(key(x, y)) ?? 0;

  // Rangorde op sterkte (0 = sterkst). Gelijke sterkte: willekeurige volgorde.
  const ratings = input.ratings;
  const rank = new Map<string, number>();
  if (ratings) {
    shuffle(playing, rng)
      .sort((x, y) => (ratings[y] ?? 0) - (ratings[x] ?? 0))
      .forEach((id, i) => rank.set(id, i));
  }
  const rk = (id: string) => rank.get(id) ?? 0;

  const splitCost = ([a1, a2, b1, b2]: Split) =>
    PARTNER_WEIGHT * (pc(a1, a2) + pc(b1, b2)) +
    OPPONENT_WEIGHT * (oc(a1, b1) + oc(a1, b2) + oc(a2, b1) + oc(a2, b2)) +
    (ratings ? BALANCE_WEIGHT * Math.abs(rk(a1) + rk(a2) - rk(b1) - rk(b2)) : 0);

  const spreadCost = (g: string[]) => {
    if (!ratings) return 0;
    const rs = g.map(rk);
    return SPREAD_WEIGHT * Math.max(0, Math.max(...rs) - Math.min(...rs) - 3);
  };

  const bestSplit = (g: string[]): { split: Split; cost: number } => {
    const [p, q, r, s] = g;
    const options: Split[] = [
      [p, q, r, s],
      [p, r, q, s],
      [p, s, q, r],
    ];
    let best = options[0];
    let bestCost = splitCost(best);
    for (const o of options.slice(1)) {
      const c = splitCost(o);
      if (c < bestCost) {
        best = o;
        bestCost = c;
      }
    }
    return { split: best, cost: bestCost + spreadCost(g) };
  };

  const restarts = input.restarts ?? 40;
  let bestGroups: string[][] = [];
  let bestTotal = Infinity;

  for (let r = 0; r < restarts; r++) {
    // Met sterkte: begin bij de rangorde (met een klein beetje variatie per poging).
    let order: string[];
    if (ratings) {
      const jit = new Map(playing.map((id) => [id, rk(id) + (r ? rng() * 1.5 : 0)]));
      order = [...playing].sort((x, y) => jit.get(x)! - jit.get(y)!);
    } else {
      order = shuffle(playing, rng);
    }
    const groups: string[][] = [];
    for (let i = 0; i < nGames; i++) groups.push(order.slice(i * 4, i * 4 + 4));
    const costs = groups.map((g) => bestSplit(g).cost);

    // Lokale verbetering: wissel spelers tussen groepjes zolang het beter wordt.
    let improved = true;
    let passes = 0;
    while (improved && passes < 20) {
      improved = false;
      passes++;
      for (let gi = 0; gi < groups.length; gi++) {
        for (let gj = gi + 1; gj < groups.length; gj++) {
          for (let i = 0; i < 4; i++) {
            for (let j = 0; j < 4; j++) {
              const A = [...groups[gi]];
              const B = [...groups[gj]];
              [A[i], B[j]] = [B[j], A[i]];
              const ca = bestSplit(A).cost;
              const cb = bestSplit(B).cost;
              if (ca + cb < costs[gi] + costs[gj]) {
                groups[gi] = A;
                groups[gj] = B;
                costs[gi] = ca;
                costs[gj] = cb;
                improved = true;
              }
            }
          }
        }
      }
    }
    const total = costs.reduce((s, c) => s + c, 0);
    if (total < bestTotal) {
      bestTotal = total;
      bestGroups = groups;
      if (total === 0 && !ratings) break;
    }
  }

  const courtOrder = shuffle(courts.slice(0, nGames), rng);
  const games: Game[] = bestGroups.map((g, i) => {
    const [a1, a2, b1, b2] = bestSplit(g).split;
    return { court: courtOrder[i], a1, a2, b1, b2 };
  });
  games.sort((x, y) => x.court - y.court);
  return { games, sitouts };
}
