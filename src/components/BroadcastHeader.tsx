import { useEffect, useState } from 'react';
import { Maximize2, Minimize2, Tv, SlidersHorizontal } from 'lucide-react';
import type { MarketInstrument, TimeframeOption } from '../config/markets';

interface BroadcastHeaderProps {
  activeMarket: MarketInstrument;
  activeSymbol: string;
  activeTimeframe: TimeframeOption;
  isCleanMode: boolean;
  isFullscreen: boolean;
  onToggleCleanMode: () => void;
  onToggleFullscreen: () => void;
}

function formatClock(date: Date, use24Hour: boolean, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: !use24Hour,
    timeZone,
  }).format(date);
}

function formatBroadcastDate(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
    .format(date)
    .toUpperCase();
}

export function BroadcastHeader({
  activeMarket,
  activeSymbol,
  activeTimeframe,
  isCleanMode,
  isFullscreen,
  onToggleCleanMode,
  onToggleFullscreen,
}: BroadcastHeaderProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [use24Hour, setUse24Hour] = useState(true);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const utcTime = formatClock(now, use24Hour, 'UTC');
  const localTime = formatClock(now, use24Hour);
  const dateLabel = formatBroadcastDate(now);

  return (
    <header className="flex h-[54px] shrink-0 items-center justify-between gap-6 border-t-2 border-t-[#D4AF37] border-b border-b-[#1A2438] bg-[#0A101D] px-5">
      {/* Zone 1: Broadcast Brand Lockup & LIVE Bug */}
      <div className="flex items-center gap-4 shrink-0">
        <div className="flex items-center gap-2.5">
          {/* Minimal architectural gold pulse emblem */}
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="1.5"
              y="1.5"
              width="21"
              height="21"
              rx="2"
              stroke="#D4AF37"
              strokeWidth="1.5"
            />
            <path
              d="M4.5 14.5H8L10.2 8.5L13.4 16L15.8 11H19.5"
              stroke="#E8CA68"
              strokeWidth="1.8"
              strokeLinecap="square"
              strokeLinejoin="miter"
            />
          </svg>
          <h1 className="font-display text-[17px] font-extrabold tracking-[0.08em] text-[#F8FAFC] whitespace-nowrap shrink-0">
            <span className="text-[#D4AF37]">BTC</span> MARKET PULSE
          </h1>
        </div>

        {/* Authentic Broadcast LIVE Indicator */}
        <div
          className="flex items-center gap-1.5 rounded-[2px] bg-[#DC2626] px-2 py-[3px] shrink-0"
          aria-label="Live broadcast active"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
          <span className="font-display text-[11px] font-extrabold tracking-[0.14em] text-white leading-none">
            LIVE
          </span>
        </div>
      </div>

      {/* Zone 2: Quiet Active Instrument Context (clean unboxed metadata) */}
      <div className="hidden lg:flex items-center gap-2.5 min-w-0 text-xs text-slate-400">
        <span className="font-display text-sm font-bold tracking-wide text-[#F8FAFC] whitespace-nowrap">
          {activeMarket.label}
        </span>
        <span aria-hidden="true" className="text-slate-600">
          ·
        </span>
        <span className="truncate text-slate-300">{activeMarket.fullName}</span>
        <span aria-hidden="true" className="text-slate-600">
          ·
        </span>
        <span className="font-mono text-[11px] text-[#D4AF37] whitespace-nowrap">
          {activeSymbol}
        </span>
        <span aria-hidden="true" className="text-slate-600">
          ·
        </span>
        <span className="font-mono text-[11px] text-slate-300 whitespace-nowrap">
          {activeTimeframe.label}
        </span>
      </div>

      {/* Zone 3: Digital Broadcast Clock & Mode Controls */}
      <div className="flex items-center gap-4 shrink-0">
        {/* Dual UTC / Local Broadcast Digital Clock */}
        <button
          type="button"
          onClick={() => setUse24Hour((prev) => !prev)}
          title="Click to toggle 24-hour / 12-hour clock format"
          className="flex items-center gap-3.5 text-right transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37]"
        >
          <span className="hidden xl:inline font-mono text-[11px] tracking-[0.06em] text-slate-400 whitespace-nowrap">
            {dateLabel}
          </span>
          <div className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="font-mono text-[15px] font-semibold tracking-tight text-[#F8FAFC] tabular-nums">
              {utcTime}
            </span>
            <span className="font-mono text-[10px] font-medium tracking-[0.08em] text-[#D4AF37]">
              UTC
            </span>
          </div>
          <div className="hidden sm:flex items-baseline gap-1.5 border-l border-[#1A2438] pl-3.5 whitespace-nowrap">
            <span className="font-mono text-[13px] font-medium text-slate-300 tabular-nums">
              {localTime}
            </span>
            <span className="font-mono text-[10px] tracking-[0.08em] text-slate-500">
              LOC
            </span>
          </div>
        </button>

        {/* Functional Broadcast Controls */}
        <div className="flex items-center gap-1.5 border-l border-[#1A2438] pl-4">
          <button
            type="button"
            onClick={onToggleCleanMode}
            title="Toggle Clean Broadcast Mode (Shortcut: B)"
            aria-pressed={isCleanMode}
            className={`inline-flex h-8 items-center gap-1.5 rounded-[3px] border px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37] ${
              isCleanMode
                ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#E8CA68]'
                : 'border-[#1E2A42] bg-[#0D1526] text-slate-300 hover:border-slate-600 hover:text-white'
            }`}
          >
            {isCleanMode ? (
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Tv className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
            )}
            <span className="hidden md:inline">
              {isCleanMode ? 'Show Controls' : 'Broadcast Mode'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleFullscreen}
            title="Toggle Fullscreen (Shortcut: F)"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="inline-flex h-8 items-center gap-1.5 rounded-[3px] border border-[#1E2A42] bg-[#0D1526] px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37]"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden xl:inline">
              {isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
