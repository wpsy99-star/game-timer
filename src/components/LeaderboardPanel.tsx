import { RefreshCw, Trophy } from 'lucide-react';
import type { LeaderboardEntry, LeaderboardStats, TimerMode } from '../types/timer';
import {
  formatRelativeTime,
  formatSignedDeviation,
  getModeLabel,
} from '../utils/timing';

export type LeaderboardFilter = 'all' | TimerMode;

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  stats: LeaderboardStats;
  filter: LeaderboardFilter;
  onFilterChange: (filter: LeaderboardFilter) => void;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  highlightedEntryId: string | null;
}

const FILTER_OPTIONS: { value: LeaderboardFilter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'sensory', label: '감각' },
  { value: 'blind', label: '블라인드' },
  { value: 'visible', label: '실시간' },
];

function getShortModeLabel(mode: TimerMode): string {
  switch (mode) {
    case 'sensory':
      return '감각';
    case 'blind':
      return '블라인드';
    case 'visible':
      return '실시간';
  }
}

export function LeaderboardPanel({
  entries,
  stats,
  filter,
  onFilterChange,
  loading,
  error,
  onRefresh,
  highlightedEntryId,
}: LeaderboardPanelProps) {
  const bestDeviationText =
    stats.bestAbsDeviationMs !== null
      ? `±${(stats.bestAbsDeviationMs / 1000).toFixed(3)}초`
      : '—';

  return (
    <section
      id="leaderboard"
      className="flex flex-col rounded-2xl border border-slate-800 bg-[#131b2e] p-6 sm:p-8"
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div className="flex items-center gap-2.5">
          <Trophy className="h-4 w-4 text-amber-400 shrink-0" />
          <h2 className="font-[var(--font-display)] text-lg font-bold tracking-tight text-slate-50">
            공유 순위표
          </h2>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-slate-100 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>새로고침</span>
        </button>
      </div>

      {/* Mode Filter Tabs */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="순위표 모드 필터"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 p-1"
        >
          {FILTER_OPTIONS.map((option) => {
            const active = filter === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFilterChange(option.value)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-800 text-amber-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <span className="text-xs text-slate-400">
          {filter === 'all' ? '전체 모드 합산' : getModeLabel(filter)} · 편차 순
        </span>
      </div>

      {/* Unboxed Summary Metrics Strip */}
      <div className="mt-5 grid grid-cols-3 divide-x divide-slate-800 border-y border-slate-800/80 py-3.5">
        <div className="pr-3">
          <div className="text-[11px] text-slate-400">등록 기록</div>
          <div className="mt-0.5 chrono-digits text-base font-bold text-slate-100">
            {stats.totalSubmissions}건
          </div>
        </div>
        <div className="px-3">
          <div className="text-[11px] text-slate-400">7.77 달성</div>
          <div className="mt-0.5 chrono-digits text-base font-bold text-emerald-400">
            {stats.exactHits}회
          </div>
        </div>
        <div className="pl-3">
          <div className="text-[11px] text-slate-400">최소 편차</div>
          <div className="mt-0.5 chrono-digits text-base font-bold text-amber-400">
            {bestDeviationText}
          </div>
        </div>
      </div>

      {/* Leaderboard Table Content */}
      <div className="mt-4 flex-1">
        {error ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/5 px-4 py-10 text-center">
            <p className="text-sm text-rose-300">{error}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="mt-3 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              다시 불러오기
            </button>
          </div>
        ) : loading && entries.length === 0 ? (
          <div className="space-y-2.5 py-4" aria-label="순위표 불러오는 중">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="h-11 w-full rounded-lg bg-slate-800/60"
              />
            ))}
          </div>
        ) : entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 px-4 py-12 text-center">
            <p className="text-sm font-medium text-slate-300">
              아직 등록된 기록이 없습니다
            </p>
            <p className="mt-1 text-xs text-slate-500">
              7.77초에 도전한 뒤 닉네임을 입력해 첫 번째 기록을 공유해 보세요.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400">
                  <th className="py-2.5 pr-2 font-medium">순위</th>
                  <th className="py-2.5 px-2 font-medium">플레이어</th>
                  <th className="py-2.5 px-2 text-right font-medium">기록</th>
                  <th className="py-2.5 px-2 text-right font-medium">편차</th>
                  <th className="py-2.5 pl-2 text-right font-medium">등록</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {entries.map((entry, idx) => {
                  const rank = entry.rank ?? idx + 1;
                  const dev = formatSignedDeviation(entry.deviationMs);
                  const isHighlighted = entry.id === highlightedEntryId;

                  const rankTextClass =
                    rank === 1
                      ? 'text-amber-400 font-bold'
                      : rank === 2
                        ? 'text-slate-200 font-bold'
                        : rank === 3
                          ? 'text-amber-600 font-bold'
                          : 'text-slate-400 font-medium';

                  const deviationColorClass = entry.isExact777
                    ? 'text-emerald-400'
                    : entry.absDeviationMs <= 100
                      ? 'text-amber-300'
                      : 'text-slate-300';

                  return (
                    <tr
                      key={entry.id}
                      className={`transition-colors ${
                        isHighlighted
                          ? 'bg-amber-500/10'
                          : 'hover:bg-slate-800/35'
                      }`}
                    >
                      <td className={`py-3 pr-2 chrono-digits text-xs ${rankTextClass}`}>
                        {rank}위
                      </td>
                      <td className="py-3 px-2 max-w-[140px]">
                        <div className="truncate font-medium text-slate-100">
                          {entry.nickname}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                          <span>{getShortModeLabel(entry.mode)}</span>
                          {entry.isExact777 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-emerald-400">
                                {entry.isPerfectZeroMs ? '0ms 완벽' : '7.77 달성'}
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-2 text-right chrono-digits font-semibold text-slate-100 whitespace-nowrap">
                        {entry.displaySeconds}초
                      </td>
                      <td className="py-3 px-2 text-right whitespace-nowrap">
                        <div className={`chrono-digits text-xs font-semibold ${deviationColorClass}`}>
                          {dev.signedSeconds}
                        </div>
                        <div className="chrono-digits text-[11px] text-slate-500">
                          {dev.signedMs} · {dev.directionLabel}
                        </div>
                      </td>
                      <td className="py-3 pl-2 text-right text-[11px] text-slate-500 whitespace-nowrap">
                        {formatRelativeTime(entry.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
