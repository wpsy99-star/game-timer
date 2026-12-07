export type TimerMode = 'sensory' | 'blind' | 'visible';

export type GamePhase = 'IDLE' | 'RUNNING' | 'STOPPED';

export interface LeaderboardEntry {
  id: string;
  nickname: string;
  mode: TimerMode;
  elapsedMs: number;
  displaySeconds: string;
  deviationMs: number;
  absDeviationMs: number;
  isExact777: boolean;
  isPerfectZeroMs: boolean;
  createdAt: string;
  rank?: number;
}

export interface LeaderboardStats {
  totalSubmissions: number;
  exactHits: number;
  bestAbsDeviationMs: number | null;
}

export interface LeaderboardResponse {
  entries: LeaderboardEntry[];
  stats: LeaderboardStats;
}

export interface SubmitRecordPayload {
  nickname: string;
  elapsedMs: number;
  mode: TimerMode;
}

export interface SubmitRecordResponse {
  entry: LeaderboardEntry;
  rankInMode: number;
  rankOverall: number;
}

export interface LocalAttempt {
  id: string;
  mode: TimerMode;
  elapsedMs: number;
  displaySeconds: string;
  deviationMs: number;
  absDeviationMs: number;
  isExact777: boolean;
  submitted: boolean;
  createdAt: string;
}
