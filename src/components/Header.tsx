interface HeaderProps {
  onNewAttempt: () => void;
}

export function Header({ onNewAttempt }: HeaderProps) {
  return (
    <header className="border-b border-slate-800/80 bg-[#0b111e]/95">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-4">
        <a
          href="#play"
          className="font-[var(--font-display)] text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
        >
          7.77 CHRONO
        </a>

        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
          <a
            href="#play"
            className="hover:text-amber-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            타이머 도전
          </a>
          <a
            href="#leaderboard"
            className="hover:text-amber-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            공유 순위표
          </a>
          <a
            href="#rules"
            className="hover:text-amber-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            규칙 안내
          </a>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onNewAttempt}
            className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            새 도전
          </button>
        </div>
      </div>
    </header>
  );
}
