import type { TimerMode } from '../types/timer';

export const TARGET_SECONDS = 7.77;
export const TARGET_MS = 7770;
export const SENSORY_HIDE_MS = 2000;
export const MAX_AUTO_STOP_MS = 30000;

export type ResultTier = 'PERFECT_EXACT' | 'WIN_777' | 'CLOSE' | 'GOOD' | 'MISS';

export interface ResultEvaluation {
  tier: ResultTier;
  headline: string;
  subtext: string;
  directionLabel: '정확' | '느림' | '빠름';
  signedSeconds: string;
  signedMs: string;
  absSeconds: string;
}

export function formatCentiseconds(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  return (clamped / 1000).toFixed(2);
}

export function formatMillisSeconds(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  return (clamped / 1000).toFixed(3);
}

export function formatSignedDeviation(deviationMs: number): {
  signedSeconds: string;
  signedMs: string;
  absSeconds: string;
  directionLabel: '정확' | '느림' | '빠름';
} {
  const rounded = Math.round(deviationMs);
  if (rounded === 0) {
    return {
      signedSeconds: '0.000초',
      signedMs: '0ms',
      absSeconds: '0.000초',
      directionLabel: '정확',
    };
  }
  const sign = rounded > 0 ? '+' : '-';
  const absMs = Math.abs(rounded);
  return {
    signedSeconds: `${sign}${(absMs / 1000).toFixed(3)}초`,
    signedMs: `${sign}${absMs}ms`,
    absSeconds: `${(absMs / 1000).toFixed(3)}초`,
    directionLabel: rounded > 0 ? '느림' : '빠름',
  };
}

export function evaluateTimingResult(elapsedMs: number): ResultEvaluation {
  const roundedMs = Math.round(elapsedMs);
  const display = formatCentiseconds(roundedMs);
  const deviationMs = roundedMs - TARGET_MS;
  const absMs = Math.abs(deviationMs);
  const formatted = formatSignedDeviation(deviationMs);

  if (deviationMs === 0) {
    return {
      tier: 'PERFECT_EXACT',
      headline: '7.770초 완벽 일치!',
      subtext: '단 1밀리초의 오차도 없는 완벽한 타이밍으로 승리했습니다.',
      ...formatted,
    };
  }

  if (display === '7.77') {
    return {
      tier: 'WIN_777',
      headline: '7.77초 달성! 승리!',
      subtext: `목표 7.77초에 정확히 멈췄습니다. (정밀 편차 ${formatted.signedMs})`,
      ...formatted,
    };
  }

  if (absMs <= 100) {
    return {
      tier: 'CLOSE',
      headline: '초근접 기록!',
      subtext: `7.77초까지 단 ${formatted.absSeconds} 차이였습니다.`,
      ...formatted,
    };
  }

  if (absMs <= 350) {
    return {
      tier: 'GOOD',
      headline: '감각이 좋습니다',
      subtext: `목표보다 ${formatted.absSeconds} ${formatted.directionLabel === '느림' ? '늦게' : '빨리'} 눌렀습니다.`,
      ...formatted,
    };
  }

  return {
    tier: 'MISS',
    headline: '다시 도전해 보세요',
    subtext: `목표 7.77초와 ${formatted.absSeconds} 차이가 났습니다.`,
    ...formatted,
  };
}

export function getModeLabel(mode: TimerMode): string {
  switch (mode) {
    case 'sensory':
      return '감각 모드';
    case 'blind':
      return '완전 블라인드';
    case 'visible':
      return '실시간 표시';
  }
}

export function getModeDescription(mode: TimerMode): string {
  switch (mode) {
    case 'sensory':
      return '0.00초에서 시작해 2.00초 이후 숫자가 숨겨집니다.';
    case 'blind':
      return '시작 직후부터 숫자가 보이지 않아 오직 감각으로 맞춥니다.';
    case 'visible':
      return '흘러가는 숫자를 보며 7.77초 순간에 정확히 정지합니다.';
  }
}

export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return '방금 전';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}시간 전`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}일 전`;
  return date.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
}
