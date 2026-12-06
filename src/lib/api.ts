import { supabase } from './supabase';
import type { Match, PlayerDetails, Profile, Registration, Round, Tournament } from './types';
import { planRound } from '../logic/scheduler';

function must<T>(res: { data: T | null; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data as T;
}

export interface TournamentData {
  tournament: Tournament | null;
  registrations: Registration[];
  rounds: Round[];
  matches: Match[];
  profiles: Map<string, Profile>;
  details: Map<string, PlayerDetails>; // alleen eigen gegevens, of alles voor de beheerder
}

export async function loadTournament(id: string): Promise<TournamentData> {
  const [t, regs, rounds, matches, profiles, details] = await Promise.all([
    supabase.from('tournaments').select('*').eq('id', id).maybeSingle(),
    supabase.from('registrations').select('*').eq('tournament_id', id).order('created_at'),
    supabase.from('rounds').select('*').eq('tournament_id', id).order('number'),
    supabase.from('matches').select('*').eq('tournament_id', id).order('court'),
    supabase.from('profiles').select('id,name'),
    supabase.from('player_details').select('*'),
  ]);
  return {
    tournament: must(t) as Tournament | null,
    registrations: must(regs) as Registration[],
    rounds: must(rounds) as Round[],
    matches: must(matches) as Match[],
    profiles: new Map((must(profiles) as Profile[]).map((p) => [p.id, p])),
    // Als de profiel-update nog niet in de database staat, gewoon doorgaan zonder.
    details: new Map(((details.error ? [] : details.data) as PlayerDetails[]).map((d) => [d.id, d])),
  };
}

export async function setRegistration(tournamentId: string, want: boolean) {
  must(await supabase.rpc('set_registration', { t: tournamentId, want }));
}

export async function submitScore(matchId: string, a: number | null, b: number | null) {
  must(await supabase.rpc('submit_score', { m: matchId, sa: a, sb: b }));
}

/** Maakt de volgende ronde aan. Geeft false terug als iemand anders hem al maakte. */
export async function generateNextRound(d: TournamentData): Promise<boolean> {
  const t = d.tournament;
  if (!t || t.status !== 'running') return false;
  const players = d.registrations.filter((r) => r.active).map((r) => r.player_id);
  const plan = planRound({
    players,
    courts: t.courts,
    history: d.matches,
    rounds: d.rounds,
  });
  if (plan.games.length === 0) return false;
  const next = d.rounds.reduce((m, r) => Math.max(m, r.number), 0) + 1;
  const res = await supabase.rpc('create_round', {
    t: t.id,
    num: next,
    sitouts: plan.sitouts,
    games: plan.games,
  });
  if (res.error) throw res.error;
  return res.data !== null;
}

// ---------- Beheer ----------------------------------------------------

export async function createTournament(name: string, date: string, courts: number[]) {
  return must(
    await supabase.from('tournaments').insert({ name, date, courts }).select().single(),
  ) as Tournament;
}

export async function updateTournament(id: string, patch: Partial<Tournament>) {
  must(await supabase.from('tournaments').update(patch).eq('id', id));
}

export async function deleteTournament(id: string) {
  must(await supabase.from('tournaments').delete().eq('id', id));
}

export async function adminUpdateRegistration(
  tournamentId: string,
  playerId: string,
  patch: Partial<Pick<Registration, 'paid' | 'active'>>,
) {
  must(
    await supabase
      .from('registrations')
      .update(patch)
      .eq('tournament_id', tournamentId)
      .eq('player_id', playerId),
  );
}

export async function adminAddPlayer(tournamentId: string, playerId: string) {
  must(
    await supabase
      .from('registrations')
      .upsert({ tournament_id: tournamentId, player_id: playerId, active: true }),
  );
}

export async function deleteRound(roundId: string) {
  must(await supabase.from('rounds').delete().eq('id', roundId));
}

/** Sluit het toernooi af en ruimt rondes op waarin nog niets gespeeld is. */
export async function finishTournament(d: TournamentData) {
  const t = d.tournament!;
  await updateTournament(t.id, { status: 'finished' });
  const unplayed = d.rounds.filter((r) => {
    const ms = d.matches.filter((m) => m.round_id === r.id);
    return ms.every((m) => m.score_a == null);
  });
  for (const r of unplayed) await deleteRound(r.id);
}

export async function updateMyName(userId: string, name: string) {
  must(await supabase.from('profiles').update({ name }).eq('id', userId));
}

export async function loadMyDetails(userId: string): Promise<PlayerDetails | null | 'unavailable'> {
  const res = await supabase.from('player_details').select('*').eq('id', userId).maybeSingle();
  if (res.error) return 'unavailable';
  return res.data as PlayerDetails | null;
}

export async function saveMyDetails(d: PlayerDetails) {
  must(await supabase.from('player_details').upsert({ ...d, updated_at: new Date().toISOString() }));
}

export interface AdminPlayer {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  member: boolean | null;
  level: number | string | null;
  note: string | null;
  created_at: string;
}

/** Alle spelers met e-mail en gegevens. Alleen voor de beheerder. */
export async function loadAdminPlayers(): Promise<AdminPlayer[]> {
  return must(await supabase.rpc('admin_players')) as AdminPlayer[];
}

export async function loadAdminEmails(): Promise<Set<string>> {
  const res = await supabase.from('admins').select('email');
  if (res.error) throw res.error;
  return new Set((res.data as { email: string }[]).map((a) => a.email.toLowerCase()));
}

export async function setAdmin(email: string, on: boolean) {
  const e = email.trim().toLowerCase();
  if (on) must(await supabase.from('admins').insert({ email: e }));
  else must(await supabase.from('admins').delete().eq('email', e));
}
