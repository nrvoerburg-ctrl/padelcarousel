export type Status = 'open' | 'running' | 'finished';

export interface Profile {
  id: string;
  name: string;
}

export interface Tournament {
  id: string;
  name: string;
  date: string;
  courts: number[];
  status: Status;
  created_at: string;
}

export interface Registration {
  tournament_id: string;
  player_id: string;
  active: boolean;
  paid: boolean;
  paused?: boolean; // slaat de volgende ronde over (update 005)
  created_at: string;
}

export interface Round {
  id: string;
  tournament_id: string;
  number: number;
  sitouts: string[];
  rested?: string[]; // vrijwillig overgeslagen (update 005)
}

export interface Match {
  id: string;
  round_id: string;
  tournament_id: string;
  court: number;
  a1: string;
  a2: string;
  b1: string;
  b2: string;
  score_a: number | null;
  score_b: number | null;
  entered_by: string | null;
}

export const STATUS_LABEL: Record<Status, string> = {
  open: 'Inschrijving open',
  running: 'Bezig',
  finished: 'Afgelopen',
};

export interface PlayerDetails {
  id: string;
  phone: string | null;
  member: boolean | null;
  level: number | string | null;
  note: string | null;
}

export function detailsComplete(d: PlayerDetails | null | undefined): boolean {
  return !!d && !!d.phone && d.member !== null && d.level !== null && d.level !== undefined;
}
