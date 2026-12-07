import { useCallback, useEffect, useState } from 'react';
import { Header } from './components/Header';
import { LeaderboardPanel, type LeaderboardFilter } from './components/LeaderboardPanel';
import { SessionHistory } from './components/SessionHistory';
import { TimerConsole } from './components/TimerConsole';
import type {
  LeaderboardEntry,
  LeaderboardResponse,
  LeaderboardStats,
  LocalAttempt,
  SubmitRecordResponse,
  TimerMode,
} from './types/timer';
import { formatCentiseconds, TARGET_MS } from './utils/timing';

const EMPTY_STATS: LeaderboardStats = {
  totalSubmissions: 0,
  exactHits: 0,
  bestAbsDeviationMs: null,
};

export default function App() {
  const [mode, setMode] = useState<TimerMode>('sensory');
  const [resetSignal, setResetSignal] = useState<number>(0);

  const [filter, setFilter] = useState<LeaderboardFilter>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [stats, setStats] = useState<LeaderboardStats>(EMPTY_STATS);
  const [loadingBoard, setLoadingBoard] = useState<boolean>(true);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [highlightedEntryId, setHighlightedEntryId] = useState<string | null>(null);

  const [sessionAttempts, setSessionAttempts] = useState<LocalAttempt[]>([]);

  const fetchLeaderboard = useCallback(async (activeFilter: LeaderboardFilter) => {
    setLoadingBoard(true);
    setBoardError(null);
    try {
      const params = new URLSearchParams({
        mode: activeFilter,
        limit: '50',
      });
      const response = await fetch(`/api/leaderboard?${params.toString()}`);
      const rawText = await response.text();
      let parsed: LeaderboardResponse | { error?: string } | null = null;
      try {
        parsed = JSON.parse(rawText) as LeaderboardResponse | { error?: string };
      } catch {
        parsed = null;
      }

      if (!response.ok || !parsed || !('entries' in parsed)) {
        const message =
          parsed && 'error' in parsed && parsed.error
            ? parsed.error
            : response.status === 404
              ? '순위표 API(/api/leaderboard)를 찾을 수 없습니다. 최신 코드가 반영되었는지 확인해 주세요.'
              : '순위표 데이터를 불러오지 못했습니다.';
        throw new Error(message);
      }

      setEntries(parsed.entries);
      setStats(parsed.stats);
    } catch (err) {
      setBoardError(err instanceof Error ? err.message : '순위표 연결에 실패했습니다.');
    } finally {
      setLoadingBoard(false);
    }
  }, []);

  useEffect(() => {
    void fetchLeaderboard(filter);
  }, [filter, fetchLeaderboard]);

  const handleAttemptComplete = useCallback((elapsedMs: number, attemptMode: TimerMode) => {
    const roundedMs = Math.round(elapsedMs);
    const displaySeconds = formatCentiseconds(roundedMs);
    const deviationMs = roundedMs - TARGET_MS;

    const newAttempt: LocalAttempt = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      mode: attemptMode,
      elapsedMs: roundedMs,
      displaySeconds,
      deviationMs,
      absDeviationMs: Math.abs(deviationMs),
      isExact777: displaySeconds === '7.77',
      submitted: false,
      createdAt: new Date().toISOString(),
    };

    setSessionAttempts((prev) => [newAttempt, ...prev].slice(0, 6));
  }, []);

  const handleSubmitRecord = useCallback(
    async (nickname: string, elapsedMs: number, attemptMode: TimerMode) => {
      const response = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          nickname,
          elapsedMs,
          mode: attemptMode,
        }),
      });

      const rawText = await response.text();
      let payload: SubmitRecordResponse | { error?: string } | null = null;
      try {
        payload = JSON.parse(rawText) as SubmitRecordResponse | { error?: string };
      } catch {
        payload = null;
      }

      if (!response.ok || !payload || !('entry' in payload)) {
        const message =
          payload && 'error' in payload && payload.error
            ? payload.error
            : response.status === 404
              ? '순위표 API(/api/leaderboard)를 찾을 수 없습니다. 최신 코드가 GitHub와 Vercel에 반영되었는지 확인해 주세요.'
              : '기록 등록에 실패했습니다.';
        throw new Error(message);
      }

      setHighlightedEntryId(payload.entry.id);
      await fetchLeaderboard(filter);

      return {
        rankInMode: payload.rankInMode,
        rankOverall: payload.rankOverall,
      };
    },
    [filter, fetchLeaderboard]
  );

  const handleNewAttempt = () => {
    setResetSignal((prev) => prev + 1);
    const el = document.getElementById('play');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen bg-[#0b111e] text-slate-100 flex flex-col">
      <Header onNewAttempt={handleNewAttempt} />

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-6 py-8 sm:py-10">
        {/* Compact Title Lead-In */}
        <div className="mb-7 max-w-2xl">
          <h1
            className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold tracking-tight text-slate-50"
            style={{ textWrap: 'balance' }}
          >
            0.00초에서 시작해 정확히 7.77초에 멈추세요
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            자신의 시간 감각만으로 7.77초를 맞추고, 밀리초 단위의 편차를 다른 도전자들과 겨뤄보세요.
          </p>
        </div>

        {/* Main 2-Column Game & Leaderboard Grid */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          <div className="flex flex-col gap-6 lg:col-span-7">
            <TimerConsole
              mode={mode}
              onModeChange={setMode}
              resetSignal={resetSignal}
              onAttemptComplete={handleAttemptComplete}
              onSubmitRecord={handleSubmitRecord}
            />

            <SessionHistory
              attempts={sessionAttempts}
              onClearHistory={() => setSessionAttempts([])}
            />
          </div>

          <div className="lg:col-span-5">
            <LeaderboardPanel
              entries={entries}
              stats={stats}
              filter={filter}
              onFilterChange={setFilter}
              loading={loadingBoard}
              error={boardError}
              onRefresh={() => void fetchLeaderboard(filter)}
              highlightedEntryId={highlightedEntryId}
            />
          </div>
        </div>

        {/* Rules & Scoring Breakdown */}
        <section id="rules" className="mt-12 border-t border-slate-800/80 pt-10">
          <h2 className="font-[var(--font-display)] text-xl font-bold text-slate-100">
            게임 규칙과 순위 산정 방식
          </h2>
          <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-3">
            <div>
              <h3 className="text-sm font-semibold text-amber-400">
                01. 7.77초 승리 조건
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                0.00초부터 시작된 타이머를 정확히 7.77초(7,765ms ~ 7,774ms)에 정지시키면 즉시 7.77 달성 승리로 기록됩니다.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-amber-400">
                02. 정밀 편차 순위표
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                모든 기록은 목표 7.770초와의 절대 편차(|기록 - 7,770ms|)가 작은 순서대로 정렬되며, 빠름(-)과 느림(+) 방향이 함께 표시됩니다.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-amber-400">
                03. 세 가지 난이도
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">
                2초 뒤 숫자가 가려지는 감각 모드, 처음부터 가려지는 완전 블라인드, 숫자를 보고 반응하는 실시간 모드 중 선택해 기록을 공유할 수 있습니다.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-800/80 py-6">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-6 text-xs text-slate-500">
          <span>7.77 CHRONO · 0.00초 감각 타이머</span>
          <span>Space / Enter 키로 즉시 시작 및 정지 가능</span>
        </div>
      </footer>
    </div>
  );
}
