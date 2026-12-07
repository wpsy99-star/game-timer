import type { LocalAttempt } from '../types/timer';
import { formatRelativeTime, formatSignedDeviation, getModeLabel } from '../utils/timing';

interface SessionHistoryProps {
  attempts: LocalAttempt[];
  onClearHistory: () => void;
}

export function SessionHistory({ attempts, onClearHistory }: SessionHistoryProps) {
  if (attempts.length === 0) {
    return null;
  }

  const bestAttempt = attempts.reduce((best, curr) =>
    curr.absDeviationMs < best.absDeviationMs ? curr : best
  );
  const bestDev = formatSignedDeviation(bestAttempt.deviationMs);

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#131b2e] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div>
          <h3 className="font-[var(--font-display)] text-base font-bold text-slate-100">
            내 최근 시도
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            이번 세션 {attempts.length}회 시도 · 최고 편차{' '}
            <span className="chrono-digits font-semibold text-amber-400">
              {bestDev.signedSeconds} ({bestDev.signedMs})
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onClearHistory}
          className="text-xs font-medium text-slate-400 hover:text-slate-200 hover:underline underline-offset-4 cursor-pointer"
        >
          목록 비우기
        </button>
      </div>

      <div className="mt-3 divide-y divide-slate-800/70">
        {attempts.map((item) => {
          const dev = formatSignedDeviation(item.deviationMs);
          return (
            <div
              key={item.id}
              className="flex items-center justify-between gap-4 py-2.5 text-xs"
            >
              <div className="flex items-center gap-2 text-slate-300">
                <span className="chrono-digits text-sm font-bold text-slate-100">
                  {item.displaySeconds}초
                </span>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-slate-400">{getModeLabel(item.mode)}</span>
                {item.isExact777 && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="font-semibold text-emerald-400">7.77 승리</span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-3 text-right">
                <span
                  className={`chrono-digits font-semibold ${
                    item.isExact777
                      ? 'text-emerald-400'
                      : item.absDeviationMs <= 100
                        ? 'text-amber-300'
                        : 'text-slate-300'
                  }`}
                >
                  {dev.signedSeconds} ({dev.directionLabel})
                </span>
                <span className="hidden sm:inline text-slate-500">
                  {formatRelativeTime(item.createdAt)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
