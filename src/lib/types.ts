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
  created_at: string;
}

export interface Round {
  id: string;
  tournament_id: string;
  number: number;
  sitouts: string[];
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
