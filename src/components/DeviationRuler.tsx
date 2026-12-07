import { formatSignedDeviation, TARGET_MS } from '../utils/timing';

interface DeviationRulerProps {
  elapsedMs: number;
}

const RANGE_MS = 1500; // Displays -1.50s to +1.50s around 7.77s

export function DeviationRuler({ elapsedMs }: DeviationRulerProps) {
  const deviationMs = Math.round(elapsedMs) - TARGET_MS;
  const clamped = Math.max(-RANGE_MS, Math.min(RANGE_MS, deviationMs));
  const percent = 50 + (clamped / RANGE_MS) * 50;
  const isOverflow = Math.abs(deviationMs) > RANGE_MS;
  const formatted = formatSignedDeviation(deviationMs);

  const isExact = deviationMs === 0;
  const isWin = Math.abs(deviationMs) <= 4 || (Math.round(elapsedMs) / 1000).toFixed(2) === '7.77';
  const isClose = Math.abs(deviationMs) <= 100;

  const markerColor = isWin
    ? 'bg-emerald-400 border-emerald-200'
    : isClose
      ? 'bg-amber-400 border-amber-200'
      : 'bg-rose-400 border-rose-200';

  const spanColor = isWin
    ? 'bg-emerald-400/50'
    : isClose
      ? 'bg-amber-400/45'
      : 'bg-rose-400/45';

  const leftEdge = Math.min(50, percent);
  const spanWidth = Math.abs(percent - 50);

  return (
    <div className="w-full pt-2">
      <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
        <span>편차 분포 막대</span>
        <span className="chrono-digits font-medium text-slate-200">
          {formatted.signedSeconds} ({formatted.signedMs} · {formatted.directionLabel})
        </span>
      </div>

      <div className="relative h-10 w-full rounded-lg border border-slate-800 bg-slate-900/80 px-3">
        {/* Track */}
        <div className="absolute inset-x-4 top-1/2 h-px -translate-y-1/2 bg-slate-700" />

        {/* Quarter ticks */}
        <div className="absolute left-4 top-1/2 h-2 w-px -translate-y-1/2 bg-slate-600" />
        <div className="absolute left-1/4 top-1/2 h-1.5 w-px -translate-y-1/2 bg-slate-700" />
        <div className="absolute left-3/4 top-1/2 h-1.5 w-px -translate-y-1/2 bg-slate-700" />
        <div className="absolute right-4 top-1/2 h-2 w-px -translate-y-1/2 bg-slate-600" />

        {/* Target center line (7.77s) */}
        <div className="absolute left-1/2 top-1.5 bottom-1.5 w-0.5 -translate-x-1/2 bg-amber-400/80" />

        {/* Span between 7.77s and user's stop */}
        {!isExact && (
          <div
            className={`absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full ${spanColor}`}
            style={{
              left: `calc(${leftEdge}% * 0.92 + 4%)`,
              width: `calc(${spanWidth}% * 0.92)`,
            }}
          />
        )}

        {/* User stop marker */}
        <div
          className={`absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-sm transition-transform duration-150 ${markerColor}`}
          style={{
            left: `calc(${percent}% * 0.92 + 4%)`,
          }}
          title={`${formatted.signedSeconds}`}
        />
      </div>

      <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400 chrono-digits">
        <span>-1.50초 빠름{isOverflow && deviationMs < 0 ? ' (범위 초과)' : ''}</span>
        <span className="font-semibold text-amber-400">7.77초 (0ms)</span>
        <span>+1.50초 느림{isOverflow && deviationMs > 0 ? ' (범위 초과)' : ''}</span>
      </div>
    </div>
  );
}
