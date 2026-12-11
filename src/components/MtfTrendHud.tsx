import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { MtfInterval } from '../services/ohlcvService';
import type { MtfTrendItem, SignalDirection, TrendBias } from '../engine/taEngine';

interface MtfTrendHudProps {
  strategyName: string;
  activeInterval: MtfInterval;
  currentSignal: SignalDirection;
  currentTrend: TrendBias;
  isDataUnavailable: boolean;
  trends: MtfTrendItem[];
  isLoadingMtf: boolean;
  onSelectInterval: (interval: MtfInterval) => void;
}

function getTrendBadgeClasses(trend: TrendBias): string {
  switch (trend) {
    case 'BULLISH':
      return 'bg-[#059669] text-white';
    case 'BEARISH':
      return 'bg-[#DC2626] text-white';
    case 'NEUTRAL':
      return 'bg-[#334155] text-slate-200';
    case 'UNAVAILABLE':
      return 'bg-[#1E293B] text-slate-400';
  }
}

function getTrendLabel(trend: TrendBias): string {
  switch (trend) {
    case 'BULLISH':
      return 'Bullish';
    case 'BEARISH':
      return 'Bearish';
    case 'NEUTRAL':
      return 'Neutral';
    case 'UNAVAILABLE':
      return 'N/A';
  }
}

function getSignalBadgeClasses(
  signal: SignalDirection,
  isUnavailable: boolean
): string {
  if (isUnavailable) return 'bg-[#334155] text-slate-300';
  switch (signal) {
    case 'BUY':
      return 'bg-[#059669] text-white';
    case 'SELL':
      return 'bg-[#DC2626] text-white';
    case 'NEUTRAL':
      return 'bg-[#334155] text-slate-200';
  }
}

export function MtfTrendHud({
  strategyName,
  activeInterval,
  currentSignal,
  currentTrend,
  isDataUnavailable,
  trends,
  isLoadingMtf,
  onSelectInterval,
}: MtfTrendHudProps) {
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <aside
      aria-label="Multi-timeframe trend matrix"
      className="pointer-events-auto absolute right-[84px] bottom-[38px] z-20 w-[206px] rounded-[4px] border border-[#1E2C45] bg-[#070D19]/92 backdrop-blur-md shadow-xl"
    >
      {/* Matrix Header */}
      <button
        type="button"
        onClick={() => setIsCollapsed((prev) => !prev)}
        aria-expanded={!isCollapsed}
        className="flex w-full items-center justify-between gap-2 border-b border-[#1A2438] px-2.5 py-1.5 text-left transition-colors hover:bg-[#0E172A]/80 focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
      >
        <div className="min-w-0">
          <div className="truncate font-display text-[10px] font-extrabold tracking-[0.12em] text-[#D4AF37] uppercase">
            {strategyName}
          </div>
        </div>
        {isCollapsed ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        )}
      </button>

      {!isCollapsed && (
        <div className="px-2.5 py-2 space-y-1.5">
          {/* Active Signal & Current Trend Summary */}
          <div className="space-y-1 border-b border-[#1A2438] pb-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-medium text-slate-300">Signal ({activeInterval})</span>
              <span
                className={`inline-flex min-w-[68px] items-center justify-center rounded-[2px] px-1.5 py-[2px] font-display text-[10px] font-bold tracking-wider ${getSignalBadgeClasses(
                  currentSignal,
                  isDataUnavailable
                )}`}
              >
                {isDataUnavailable ? 'UNAVAIL' : currentSignal}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-medium text-slate-300">Current Trend</span>
              <span
                className={`inline-flex min-w-[68px] items-center justify-center rounded-[2px] px-1.5 py-[2px] font-sans text-[10px] font-semibold ${getTrendBadgeClasses(
                  isDataUnavailable ? 'UNAVAILABLE' : currentTrend
                )}`}
              >
                {getTrendLabel(isDataUnavailable ? 'UNAVAILABLE' : currentTrend)}
              </span>
            </div>
          </div>

          {/* 10-Timeframe Trend Matrix */}
          <div className="space-y-[3px]">
            {trends.map((item) => {
              const isSelected = item.interval === activeInterval;
              return (
                <button
                  key={item.interval}
                  type="button"
                  onClick={() => onSelectInterval(item.interval)}
                  title={`Switch chart to ${item.label}${
                    item.rsi !== null ? ` · RSI ${item.rsi}` : ''
                  }`}
                  className={`flex w-full items-center justify-between gap-2 rounded-[2px] px-1 py-[2px] text-[11px] transition-colors focus-visible:outline-1 focus-visible:outline-[#D4AF37] ${
                    isSelected
                      ? 'bg-[#D4AF37]/14 text-white'
                      : 'text-slate-300 hover:bg-[#121D32]'
                  }`}
                >
                  <span
                    className={`font-mono text-[10.5px] tabular-nums ${
                      isSelected ? 'font-semibold text-[#E8CA68]' : 'text-slate-300'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span
                    className={`inline-flex min-w-[68px] items-center justify-center rounded-[2px] px-1.5 py-[1.5px] text-[10px] font-semibold leading-tight ${
                      isLoadingMtf && item.trend === 'UNAVAILABLE'
                        ? 'bg-[#1A2438] text-slate-400'
                        : getTrendBadgeClasses(item.trend)
                    }`}
                  >
                    {isLoadingMtf && item.trend === 'UNAVAILABLE'
                      ? '...'
                      : getTrendLabel(item.trend)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </aside>
  );
}
