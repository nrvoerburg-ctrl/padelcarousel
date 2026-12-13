import { describe, expect, it } from 'vitest';
import { planRound, type PastGame, type PastRound } from './scheduler';
import { computeStandings, isValidScore, matchPoints } from './scoring';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function simulate(nPlayers: number, courts: number[], nRounds: number, seed = 1) {
  const rng = seeded(seed);
  const players = Array.from({ length: nPlayers }, (_, i) => `p${i + 1}`);
  const history: (PastGame & { score_a: number; score_b: number })[] = [];
  const rounds: PastRound[] = [];
  for (let r = 1; r <= nRounds; r++) {
    const plan = planRound({ players, courts, history, rounds, rng });
    rounds.push({ number: r, sitouts: plan.sitouts });
    for (const g of plan.games) {
      const aWins = rng() < 0.5;
      const loser = Math.floor(rng() * 21);
      history.push({ ...g, score_a: aWins ? 21 : loser, score_b: aWins ? loser : 21 });
    }
    // controles per ronde
    const seen = [...plan.sitouts, ...plan.games.flatMap((g) => [g.a1, g.a2, g.b1, g.b2])];
    expect(new Set(seen).size).toBe(nPlayers);
    expect(seen.length).toBe(nPlayers);
    expect(new Set(plan.games.map((g) => g.court)).size).toBe(plan.games.length);
    plan.games.forEach((g) => expect(courts).toContain(g.court));
  }
  return { players, history, rounds };
}

describe('puntentelling', () => {
  it('winst +10, verlies -5, nooit onder 0', () => {
    expect(matchPoints(21, 17)).toBe(31);
    expect(matchPoints(17, 21)).toBe(12);
    expect(matchPoints(4, 21)).toBe(0);
    expect(matchPoints(5, 21)).toBe(0);
    expect(matchPoints(6, 21)).toBe(1);
  });
  it('geldige scores', () => {
    expect(isValidScore(21, 20)).toBe(true);
    expect(isValidScore(0, 21)).toBe(true);
    expect(isValidScore(21, 21)).toBe(false);
    expect(isValidScore(20, 18)).toBe(false);
    expect(isValidScore(22, 20)).toBe(false);
  });
  it('uitzitter krijgt gemiddelde', () => {
    const m = [
      { a1: 'a', a2: 'b', b1: 'c', b2: 'd', score_a: 21, score_b: 15 },
      { a1: 'a', a2: 'c', b1: 'b', b2: 'e', score_a: 11, score_b: 21 },
    ];
    const s = computeStandings(['a', 'b', 'c', 'd', 'e'], m, [{ sitouts: ['e'] }, { sitouts: ['d'] }]);
    const a = s.find((r) => r.playerId === 'a')!;
    expect(a.matchPoints).toBe(31 + 6);
    expect(a.total).toBe(37);
    const d = s.find((r) => r.playerId === 'd')!;
    expect(d.matchPoints).toBe(10);
    expect(d.total).toBe(20); // 1 gespeeld (10) + 1x uitgezeten (gem. 10)
    const e = s.find((r) => r.playerId === 'e')!;
    expect(e.total).toBe(62); // 31 + 31
  });
});

describe('indeling', () => {
  it('4 spelers, 1 baan', () => {
    const { rounds } = simulate(4, [3], 3);
    rounds.forEach((r) => expect(r.sitouts).toEqual([]));
  });

  it('te weinig spelers: niemand speelt', () => {
    const p = planRound({ players: ['a', 'b', 'c'], courts: [1], history: [], rounds: [] });
    expect(p.games).toEqual([]);
  });

  it('meer spelers dan banen aankunnen: uitzitters eerlijk verdeeld', () => {
    for (const [n, courts] of [
      [23, [1, 2, 3, 4, 5]],
      [10, [1, 2, 3, 4, 5, 6, 7, 8]],
      [37, [1, 2, 3, 4, 5, 6, 7, 8]],
      [19, [2, 4, 6, 8]],
    ] as [number, number[]][]) {
      const { players, rounds } = simulate(n, courts, 9, n);
      const counts = players.map((p) => rounds.filter((r) => r.sitouts.includes(p)).length);
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
      // niemand twee keer achter elkaar uit zolang anderen nog niet uitzaten
      for (let i = 1; i < rounds.length; i++) {
        const prev = new Set(rounds[i - 1].sitouts);
        const doubles = rounds[i].sitouts.filter((p) => prev.has(p));
        if (doubles.length) {
          const before = (p: string) => rounds.slice(0, i).filter((r) => r.sitouts.includes(p)).length;
          const minOthers = Math.min(...players.map(before));
          doubles.forEach((p) => expect(before(p) - 1).toBeLessThanOrEqual(minOthers));
        }
      }
    }
  });

  it('partners herhalen zo min mogelijk', () => {
    // 16 spelers, 4 banen, 5 rondes: zonder herhaling van partners moet kunnen
    const { history } = simulate(16, [1, 2, 3, 4], 5, 7);
    const pairs = new Map<string, number>();
    const k = (x: string, y: string) => [x, y].sort().join('|');
    for (const g of history) {
      for (const pr of [k(g.a1, g.a2), k(g.b1, g.b2)]) pairs.set(pr, (pairs.get(pr) ?? 0) + 1);
    }
    expect(Math.max(...pairs.values())).toBe(1);
  });

  it('spelers die stoppen of later instromen', () => {
    const rng = seeded(3);
    let players = Array.from({ length: 14 }, (_, i) => `p${i}`);
    const history: PastGame[] = [];
    const rounds: PastRound[] = [];
    for (let r = 1; r <= 6; r++) {
      if (r === 3) players = players.filter((p) => p !== 'p0' && p !== 'p1');
      if (r === 4) players = [...players, 'laat1'];
      const plan = planRound({ players, courts: [1, 2, 3], history, rounds, rng });
      const inRound = [...plan.sitouts, ...plan.games.flatMap((g) => [g.a1, g.a2, g.b1, g.b2])];
      expect(inRound.sort()).toEqual([...players].sort());
      rounds.push({ number: r, sitouts: plan.sitouts });
      history.push(...plan.games);
    }
  });

  it('snel genoeg voor 32+ spelers', () => {
    const t = Date.now();
    simulate(40, [1, 2, 3, 4, 5, 6, 7, 8], 8, 11);
    expect(Date.now() - t).toBeLessThan(5000);
  });
});

import { formatLevel, formatPhone, isValidLevel, normalizePhone } from './profile';

describe('profiel', () => {
  it('06-nummers', () => {
    expect(normalizePhone('0612345678')).toBe('0612345678');
    expect(normalizePhone('06-1234 5678')).toBe('0612345678');
    expect(normalizePhone('+31 6 12345678')).toBe('0612345678');
    expect(normalizePhone('+31 (0)6 1234 5678')).toBe('0612345678');
    expect(normalizePhone('0031612345678')).toBe('0612345678');
    expect(normalizePhone('020 1234567')).toBeNull();
    expect(normalizePhone('06123')).toBeNull();
    expect(formatPhone('0612345678')).toBe('06 1234 5678');
  });
  it('niveau', () => {
    expect(isValidLevel(5)).toBe(true);
    expect(isValidLevel(6.5)).toBe(true);
    expect(isValidLevel(8)).toBe(true);
    expect(isValidLevel(8.5)).toBe(false);
    expect(isValidLevel(6.3)).toBe(false);
    expect(formatLevel('7.0')).toBe('7,0');
  });
});

import { contactName, toGoogleCsv } from './contacts';

describe('Google Contacten export', () => {
  it('zet PM PC achter de naam', () => {
    expect(contactName('Paul Moonen')).toEqual({ full: 'Paul Moonen PM PC', given: 'Paul', family: 'Moonen PM PC' });
    expect(contactName('Sanne')).toEqual({ full: 'Sanne PM PC', given: 'Sanne', family: 'PM PC' });
  });
  it('maakt een geldige CSV', () => {
    const csv = toGoogleCsv([
      { name: 'Eméli "E" van Dam', email: 'e@x.nl', phone: '0612345678', member: true, level: '6.5' },
      { name: 'Bob', email: 'b@x.nl', phone: null, member: null, level: null },
    ]);
    const lines = csv.replace('﻿', '').trim().split('\r\n');
    expect(lines[0]).toBe('Name,Given Name,Family Name,Group Membership,E-mail 1 - Type,E-mail 1 - Value,Phone 1 - Type,Phone 1 - Value,Notes');
    expect(lines[1]).toBe('"Eméli ""E"" van Dam PM PC",Eméli,"""E"" van Dam PM PC",Padel Carousel ::: * myContacts,Home,e@x.nl,Mobile,+31 6 1234 5678,Niveau 6,5 · lid Pim Mulier'.replace('Niveau 6,5 · lid Pim Mulier', '"Niveau 6,5 · lid Pim Mulier"'));
    expect(lines[2]).toBe('Bob PM PC,Bob,PM PC,Padel Carousel ::: * myContacts,Home,b@x.nl,,,');
  });
});
