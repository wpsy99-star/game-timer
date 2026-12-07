import { useEffect, useRef, useState } from 'react';
import { Check, Copy, RotateCcw, Send, Volume2, VolumeX } from 'lucide-react';
import type { GamePhase, TimerMode } from '../types/timer';
import { chronoAudio } from '../utils/sound';
import {
  evaluateTimingResult,
  formatCentiseconds,
  formatMillisSeconds,
  getModeDescription,
  getModeLabel,
  MAX_AUTO_STOP_MS,
  SENSORY_HIDE_MS,
  TARGET_MS,
} from '../utils/timing';
import { DeviationRuler } from './DeviationRuler';

interface TimerConsoleProps {
  mode: TimerMode;
  onModeChange: (mode: TimerMode) => void;
  resetSignal: number;
  onAttemptComplete: (elapsedMs: number, mode: TimerMode) => void;
  onSubmitRecord: (nickname: string, elapsedMs: number, mode: TimerMode) => Promise<{
    rankInMode: number;
    rankOverall: number;
  }>;
}

const NICKNAME_STORAGE_KEY = 'chrono777_nickname';

export function TimerConsole({
  mode,
  onModeChange,
  resetSignal,
  onAttemptComplete,
  onSubmitRecord,
}: TimerConsoleProps) {
  const [phase, setPhase] = useState<GamePhase>('IDLE');
  const [displayMs, setDisplayMs] = useState<number>(0);
  const [stoppedMs, setStoppedMs] = useState<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const [nickname, setNickname] = useState<string>(() => {
    try {
      return localStorage.getItem(NICKNAME_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedRank, setSubmittedRank] = useState<{ rankInMode: number; rankOverall: number } | null>(null);
  const [copiedShare, setCopiedShare] = useState<boolean>(false);

  const startPerfRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const hideCuePlayedRef = useRef<boolean>(false);
  const phaseRef = useRef<GamePhase>('IDLE');
  const modeRef = useRef<TimerMode>(mode);

  phaseRef.current = phase;
  modeRef.current = mode;

  useEffect(() => {
    chronoAudio.setEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    if (resetSignal > 0) {
      resetToIdle();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const stopLoop = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  const resetToIdle = () => {
    stopLoop();
    setPhase('IDLE');
    setDisplayMs(0);
    setStoppedMs(null);
    setSubmitError(null);
    setSubmittedRank(null);
    setCopiedShare(false);
    hideCuePlayedRef.current = false;
  };

  const handleStop = () => {
    if (phaseRef.current !== 'RUNNING') return;
    const exactElapsed = Math.max(0, performance.now() - startPerfRef.current);
    stopLoop();
    setPhase('STOPPED');
    setStoppedMs(exactElapsed);
    setDisplayMs(exactElapsed);

    const evaluation = evaluateTimingResult(exactElapsed);
    if (evaluation.tier === 'PERFECT_EXACT' || evaluation.tier === 'WIN_777') {
      chronoAudio.playWin();
    } else if (evaluation.tier === 'CLOSE') {
      chronoAudio.playClose();
    } else {
      chronoAudio.playStop();
    }

    onAttemptComplete(exactElapsed, modeRef.current);
  };

  const tick = () => {
    if (phaseRef.current !== 'RUNNING') return;
    const elapsed = performance.now() - startPerfRef.current;

    if (modeRef.current === 'sensory' && elapsed >= SENSORY_HIDE_MS && !hideCuePlayedRef.current) {
      hideCuePlayedRef.current = true;
      chronoAudio.playHideCue();
    }

    if (elapsed >= MAX_AUTO_STOP_MS) {
      handleStop();
      return;
    }

    setDisplayMs(elapsed);
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleStart = () => {
    stopLoop();
    hideCuePlayedRef.current = false;
    setStoppedMs(null);
    setSubmitError(null);
    setSubmittedRank(null);
    setCopiedShare(false);
    setDisplayMs(0);
    startPerfRef.current = performance.now();
    setPhase('RUNNING');
    phaseRef.current = 'RUNNING';
    chronoAudio.playStart();
    rafRef.current = requestAnimationFrame(tick);
  };

  // Keyboard shortcut: Space / Enter to Start, Stop, or Restart
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (phaseRef.current === 'IDLE') {
          handleStart();
        } else if (phaseRef.current === 'RUNNING') {
          handleStop();
        } else if (phaseRef.current === 'STOPPED') {
          handleStart();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleModeSelect = (nextMode: TimerMode) => {
    if (phase === 'RUNNING') return;
    onModeChange(nextMode);
    if (phase === 'STOPPED') {
      resetToIdle();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (stoppedMs === null || submitting || submittedRank) return;

    const trimmed = nickname.trim();
    if (!trimmed) {
      setSubmitError('닉네임을 입력해 주세요.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      try {
        localStorage.setItem(NICKNAME_STORAGE_KEY, trimmed);
      } catch {
        // Ignore storage restrictions
      }
      const res = await onSubmitRecord(trimmed, stoppedMs, mode);
      setSubmittedRank(res);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '기록 등록에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyShare = async () => {
    if (stoppedMs === null) return;
    const evaluation = evaluateTimingResult(stoppedMs);
    const displayStr = formatCentiseconds(stoppedMs);
    const rankText = submittedRank ? ` · ${getModeLabel(mode)} ${submittedRank.rankInMode}위` : '';
    const shareText = `[7.77 감각 타이머] ${displayStr}초 기록! (편차 ${evaluation.signedSeconds}${rankText}) — ${window.location.href}`;

    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    } catch {
      setSubmitError('클립보드 복사에 실패했습니다.');
    }
  };

  const isConcealed =
    phase === 'RUNNING' &&
    ((mode === 'sensory' && displayMs >= SENSORY_HIDE_MS) || mode === 'blind');

  const evaluation = stoppedMs !== null ? evaluateTimingResult(stoppedMs) : null;

  const progressRatio =
    phase === 'IDLE'
      ? 0
      : phase === 'STOPPED' && stoppedMs !== null
        ? Math.min(1, stoppedMs / TARGET_MS)
        : isConcealed
          ? 0
          : Math.min(1, displayMs / TARGET_MS);

  const readoutText =
    phase === 'IDLE'
      ? '0.00'
      : phase === 'STOPPED' && stoppedMs !== null
        ? formatCentiseconds(stoppedMs)
        : isConcealed
          ? '?.??'
          : formatCentiseconds(displayMs);

  const readoutColorClass =
    phase === 'STOPPED' && evaluation
      ? evaluation.tier === 'PERFECT_EXACT' || evaluation.tier === 'WIN_777'
        ? 'text-emerald-400'
        : evaluation.tier === 'CLOSE'
          ? 'text-amber-300'
          : 'text-slate-50'
      : isConcealed
        ? 'text-slate-400'
        : 'text-slate-50';

  return (
    <section
      id="play"
      className="flex flex-col rounded-2xl border border-slate-800 bg-[#131b2e] p-6 sm:p-8"
    >
      {/* Toolbar: Mode Segmented Control & Sound Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div
          role="tablist"
          aria-label="타이머 모드 선택"
          className="inline-flex items-center gap-1 rounded-lg bg-slate-900/90 p-1 border border-slate-800"
        >
          {(['sensory', 'blind', 'visible'] as TimerMode[]).map((item) => {
            const active = mode === item;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={phase === 'RUNNING'}
                onClick={() => handleModeSelect(item)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-slate-800 text-amber-400'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {getModeLabel(item)}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setSoundEnabled((prev) => !prev)}
          aria-label={soundEnabled ? '효과음 끄기' : '효과음 켜기'}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-amber-400" /> : <VolumeX className="h-3.5 w-3.5 text-slate-500" />}
          <span>{soundEnabled ? '효과음 켜짐' : '음소거'}</span>
        </button>
      </div>

      {/* Unboxed Mode Metadata Line */}
      <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
        <span className="font-medium text-slate-200">목표 7.77초</span>
        <span aria-hidden="true">·</span>
        <span>{getModeDescription(mode)}</span>
        <span aria-hidden="true">·</span>
        <span>Space 키 지원</span>
      </div>

      {/* Central Chronograph Instrument */}
      <div className="my-7 flex flex-col items-center justify-center rounded-xl border border-slate-800/90 bg-[#0b111e] px-5 py-9 sm:py-11">
        {/* Precision Dial Progress Track */}
        <div className="mb-5 w-full max-w-md">
          <div className="mb-2 flex items-center justify-between text-[11px] text-slate-400 chrono-digits">
            <span>0.00초</span>
            <span className="text-amber-400 font-semibold">목표 7.77초</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-opacity duration-200 ${
                phase === 'STOPPED' && evaluation && (evaluation.tier === 'WIN_777' || evaluation.tier === 'PERFECT_EXACT')
                  ? 'bg-emerald-400'
                  : 'bg-amber-400'
              } ${isConcealed ? 'opacity-0' : 'opacity-100'}`}
              style={{
                width: `${Math.min(100, progressRatio * 100)}%`,
              }}
            />
          </div>
        </div>

        {/* Main Chronograph Readout */}
        <div className="relative flex flex-col items-center">
          <div
            className={`chrono-digits text-[4.25rem] sm:text-[5.75rem] leading-none font-bold tracking-tight select-none transition-colors duration-150 ${readoutColorClass}`}
            aria-live="off"
          >
            {readoutText}
            <span className="ml-1.5 text-2xl sm:text-3xl font-semibold text-slate-500">초</span>
          </div>

          {/* Sub-status & Exact Millisecond / Deviation Display */}
          <div className="mt-4 min-h-[2.75rem] text-center">
            {phase === 'IDLE' && (
              <p className="text-sm text-slate-400">
                시작 버튼을 누른 뒤 <strong className="font-semibold text-amber-400">7.77초</strong>에 맞춰 정지하세요
              </p>
            )}

            {phase === 'RUNNING' && (
              <p className="text-sm font-medium text-slate-300">
                {isConcealed
                  ? '숫자가 숨겨졌습니다 · 마음속으로 7.77초를 세어보세요'
                  : '카운트 진행 중 · 7.77초가 되는 순간 멈추세요'}
              </p>
            )}

            {phase === 'STOPPED' && stoppedMs !== null && evaluation && (
              <div className="flex flex-col items-center gap-1">
                <div className="flex flex-wrap items-center justify-center gap-2 text-base font-semibold">
                  <span
                    className={
                      evaluation.tier === 'PERFECT_EXACT' || evaluation.tier === 'WIN_777'
                        ? 'text-emerald-400'
                        : evaluation.tier === 'CLOSE'
                          ? 'text-amber-400'
                          : 'text-rose-400'
                    }
                  >
                    {evaluation.headline}
                  </span>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="chrono-digits text-sm text-slate-300">
                    정밀 {formatMillisSeconds(stoppedMs)}초
                  </span>
                </div>
                <p className="text-xs text-slate-400">{evaluation.subtext}</p>
              </div>
            )}
          </div>
        </div>

        {/* Deviation Breakdown Grid & Visual Ruler (Only when stopped) */}
        {phase === 'STOPPED' && stoppedMs !== null && evaluation && (
          <div className="mt-6 w-full max-w-lg border-t border-slate-800/90 pt-5">
            <div className="mb-4 grid grid-cols-3 divide-x divide-slate-800 text-center">
              <div className="px-2">
                <div className="text-[11px] text-slate-400">내 기록</div>
                <div className="mt-1 chrono-digits text-lg font-bold text-slate-100">
                  {formatCentiseconds(stoppedMs)}초
                </div>
              </div>
              <div className="px-2">
                <div className="text-[11px] text-slate-400">편차 (초)</div>
                <div
                  className={`mt-1 chrono-digits text-lg font-bold ${
                    evaluation.tier === 'PERFECT_EXACT' || evaluation.tier === 'WIN_777'
                      ? 'text-emerald-400'
                      : evaluation.tier === 'CLOSE'
                        ? 'text-amber-400'
                        : 'text-rose-400'
                  }`}
                >
                  {evaluation.signedSeconds}
                </div>
              </div>
              <div className="px-2">
                <div className="text-[11px] text-slate-400">오차 방향</div>
                <div className="mt-1 chrono-digits text-lg font-bold text-slate-100">
                  {evaluation.signedMs} ({evaluation.directionLabel})
                </div>
              </div>
            </div>

            <DeviationRuler elapsedMs={stoppedMs} />
          </div>
        )}
      </div>

      {/* Primary Action Controls */}
      <div className="flex flex-col gap-3 sm:flex-row">
        {phase === 'IDLE' && (
          <button
            type="button"
            onClick={handleStart}
            className="flex-1 rounded-xl bg-amber-500 px-6 py-4 text-base font-bold text-slate-950 transition-colors hover:bg-amber-400 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer"
          >
            0.00초 시작하기 (Space)
          </button>
        )}

        {phase === 'RUNNING' && (
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              handleStop();
            }}
            onKeyDown={(e) => {
              if (e.code === 'Space' || e.code === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                handleStop();
              }
            }}
            className="flex-1 rounded-xl bg-rose-500 px-6 py-4 text-base font-bold text-white transition-colors hover:bg-rose-400 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-400 cursor-pointer"
          >
            7.77초 정지! (누르기 / Space)
          </button>
        )}

        {phase === 'STOPPED' && (
          <>
            <button
              type="button"
              onClick={handleStart}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-3.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>바로 다시 도전 (Space)</span>
            </button>

            <button
              type="button"
              onClick={handleCopyShare}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-5 py-3.5 text-sm font-semibold text-slate-100 transition-colors hover:border-slate-600 hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedShare ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  <span className="text-emerald-400">결과 복사됨</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-slate-300" />
                  <span>결과 공유하기</span>
                </>
              )}
            </button>
          </>
        )}
      </div>

      {/* Leaderboard Submission Bar (Shown when stopped) */}
      {phase === 'STOPPED' && stoppedMs !== null && (
        <div className="mt-5 border-t border-slate-800/80 pt-5">
          {submittedRank ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm">
              <div className="flex items-center gap-2 text-emerald-300 font-medium">
                <Check className="h-4 w-4 shrink-0" />
                <span>
                  <strong className="text-emerald-200">{nickname.trim()}</strong>님의 기록이 순위표에 등록되었습니다
                </span>
              </div>
              <div className="chrono-digits text-xs font-semibold text-emerald-200">
                {getModeLabel(mode)} {submittedRank.rankInMode}위 · 전체 {submittedRank.rankOverall}위
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <label htmlFor="player-nickname" className="sr-only">
                순위표 닉네임
              </label>
              <input
                id="player-nickname"
                type="text"
                value={nickname}
                maxLength={20}
                onChange={(e) => {
                  setNickname(e.target.value);
                  if (submitError) setSubmitError(null);
                }}
                placeholder="순위표에 남길 닉네임 (최대 20자)"
                className="flex-1 rounded-xl border border-slate-700 bg-[#0b111e] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-5 py-3 text-sm font-semibold text-amber-300 transition-colors hover:bg-amber-500/25 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Send className="h-4 w-4" />
                <span>{submitting ? '등록 중...' : '순위표에 기록 공유'}</span>
              </button>
            </form>
          )}
          {submitError && (
            <p className="mt-2 text-xs text-rose-400">{submitError}</p>
          )}
        </div>
      )}
    </section>
  );
}
