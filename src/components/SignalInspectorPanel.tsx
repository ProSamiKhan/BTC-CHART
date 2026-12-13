import { useMemo, useState } from 'react';
import {
  Activity,
  Download,
  History,
  Sliders,
  RotateCcw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_STRATEGY_CONFIG,
  type SignalOutcomeStatus,
  type StrategyConfig,
  type TechnicalAnalysisResult,
} from '../engine/taEngine';
import {
  buildSignalHistoryCsv,
  type PersistedSignalEntry,
} from '../services/signalHistoryStore';

type InspectorTab = 'signal' | 'history' | 'strategy';
type HistoryScope = 'current' | 'all';

interface SignalInspectorPanelProps {
  symbol: string;
  analysis: TechnicalAnalysisResult;
  persistedHistory: PersistedSignalEntry[];
  config: StrategyConfig;
  isDataUnavailable: boolean;
  onUpdateConfig: (next: StrategyConfig) => void;
  onClearHistory: () => void;
  onClose: () => void;
}

function fmtPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '--';
  if (value >= 1000) {
    return value.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  if (value >= 10) {
    return value.toLocaleString('en-US', {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    });
  }
  return value.toLocaleString('en-US', {
    minimumFractionDigits: 4,
    maximumFractionDigits: 4,
  });
}

function fmtUsEasternTimestamp(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'America/New_York',
  }).format(d);
}

function getOutcomeDisplay(status: SignalOutcomeStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'ACTIVE':
      return { label: 'Open', className: 'text-[#E8CA68]' };
    case 'TP1_HIT':
      return { label: 'TP1 Hit', className: 'text-emerald-400' };
    case 'TP2_HIT':
      return { label: 'TP2 Hit', className: 'text-emerald-400' };
    case 'TP3_HIT':
      return { label: 'TP3 Hit', className: 'text-emerald-300 font-semibold' };
    case 'SL_HIT':
      return { label: 'SL Hit', className: 'text-red-400' };
    case 'REVERSED':
      return { label: 'Reversed', className: 'text-slate-400' };
  }
}

export function SignalInspectorPanel({
  symbol,
  analysis,
  persistedHistory,
  config,
  isDataUnavailable,
  onUpdateConfig,
  onClearHistory,
  onClose,
}: SignalInspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('signal');
  const [historyScope, setHistoryScope] = useState<HistoryScope>('current');

  const scopedHistory = useMemo(() => {
    if (historyScope === 'all') return persistedHistory;
    return persistedHistory.filter(
      (item) => item.symbol === symbol && item.timeframe === analysis.timeframe
    );
  }, [persistedHistory, historyScope, symbol, analysis.timeframe]);

  const historySummary = useMemo(() => {
    let tpHit = 0;
    let slHit = 0;
    let open = 0;
    for (const item of scopedHistory) {
      if (
        item.status === 'TP1_HIT' ||
        item.status === 'TP2_HIT' ||
        item.status === 'TP3_HIT'
      ) {
        tpHit += 1;
      } else if (item.status === 'SL_HIT') {
        slHit += 1;
      } else if (item.status === 'ACTIVE') {
        open += 1;
      }
    }
    return { total: scopedHistory.length, tpHit, slHit, open };
  }, [scopedHistory]);

  const handleExportCsv = () => {
    if (scopedHistory.length === 0) return;
    const csv = buildSignalHistoryCsv(scopedHistory);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `btc-market-pulse-signals-${symbol.toLowerCase()}-${analysis.timeframe}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateNumericField = (
    field: keyof StrategyConfig,
    rawValue: string,
    min: number,
    max: number
  ) => {
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.min(max, Math.max(min, parsed));
    onUpdateConfig({ ...config, [field]: clamped });
  };

  const activeSetup = isDataUnavailable ? null : analysis.activeSetup;
  const hitSet = new Set(activeSetup?.targetEvents.map((e) => e.label) ?? []);

  return (
    <aside
      aria-label="Algorithmic technical analysis panel"
      className="flex h-full w-[308px] shrink-0 flex-col border-l border-[#1A2438] bg-[#080E1B]"
    >
      {/* Panel Top Header & Tabs */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#1A2438] px-3 py-2">
        <div className="min-w-0">
          <div className="font-display text-[11px] font-extrabold tracking-[0.14em] text-[#D4AF37] uppercase">
            TA Signal Engine
          </div>
          <div className="truncate font-mono text-[10.5px] text-slate-400">
            {symbol} · {analysis.timeframe.toUpperCase()} · {analysis.strategyName}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Hide analysis panel"
          title="Hide analysis panel"
          className="flex h-7 w-7 items-center justify-center rounded-[2px] text-slate-400 transition-colors hover:bg-[#131E33] hover:text-white focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Compact 3-Tab Segmented Bar */}
      <div
        role="tablist"
        aria-label="Technical analysis sections"
        className="grid shrink-0 grid-cols-3 gap-0.5 border-b border-[#1A2438] bg-[#060A14] p-1"
      >
        {(
          [
            { id: 'signal', label: 'Signal', Icon: Activity },
            {
              id: 'history',
              label: `History (${scopedHistory.length})`,
              Icon: History,
            },
            { id: 'strategy', label: 'Rules', Icon: Sliders },
          ] as const
        ).map(({ id, label, Icon }) => {
          const isSelected = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center justify-center gap-1 rounded-[2px] py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#D4AF37] ${
                isSelected
                  ? 'bg-[#152138] text-[#E8CA68]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Tab Body */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-3.5">
        {activeTab === 'signal' && (
          <>
            {/* Active Signal Banner */}
            <div className="border-b border-[#1A2438] pb-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-400">
                  Algorithmic Signal
                </span>
                <span className="font-mono text-[10.5px] text-slate-400">
                  TF {analysis.timeframe.toUpperCase()} ·{' '}
                  {analysis.confirmOnClose ? 'Close Confirmed' : 'Intrabar'}
                </span>
              </div>

              <div className="mt-2 flex items-center justify-between gap-2">
                {isDataUnavailable ? (
                  <span className="font-display text-base font-extrabold tracking-wider text-red-400">
                    SIGNAL UNAVAILABLE
                  </span>
                ) : analysis.currentSignal === 'BUY' ? (
                  <span className="inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-wide text-emerald-400">
                    BUY SIGNAL
                  </span>
                ) : analysis.currentSignal === 'SELL' ? (
                  <span className="inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-wide text-red-400">
                    SELL SIGNAL
                  </span>
                ) : (
                  <span className="font-display text-base font-bold tracking-wide text-slate-300">
                    NEUTRAL · NO SIGNAL
                  </span>
                )}

                {activeSetup && (
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {fmtUsEasternTimestamp(activeSetup.time)} ET
                  </span>
                )}
              </div>
            </div>

            {/* ATR-Based Trade Levels */}
            <div className="border-b border-[#1A2438] pb-3">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-display text-[11px] font-bold tracking-[0.1em] text-slate-200 uppercase">
                  ATR Trade Levels
                </h3>
                {activeSetup && (
                  <span className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                    ATR {fmtPrice(activeSetup.levels.atrAtSignal)}
                  </span>
                )}
              </div>

              {activeSetup ? (
                <div className="space-y-1.5 font-mono text-xs tabular-nums">
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-slate-300">Entry</span>
                    <span className="font-semibold text-[#F8FAFC]">
                      ${fmtPrice(activeSetup.levels.entry)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-red-400">Stop Loss (SL)</span>
                    <span className="font-semibold text-red-400">
                      ${fmtPrice(activeSetup.levels.stopLoss)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-emerald-400">
                      TP1 ({activeSetup.levels.rrTp1}R){hitSet.has('TP1') ? ' · Hit' : ''}
                    </span>
                    <span className="font-semibold text-emerald-400">
                      ${fmtPrice(activeSetup.levels.tp1)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-emerald-400">
                      TP2 ({activeSetup.levels.rrTp2}R){hitSet.has('TP2') ? ' · Hit' : ''}
                    </span>
                    <span className="font-semibold text-emerald-400">
                      ${fmtPrice(activeSetup.levels.tp2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-0.5">
                    <span className="text-emerald-300">
                      TP3 ({activeSetup.levels.rrTp3}R){hitSet.has('TP3') ? ' · Hit' : ''}
                    </span>
                    <span className="font-semibold text-emerald-300">
                      ${fmtPrice(activeSetup.levels.tp3)}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-xs leading-relaxed text-slate-400">
                  {isDataUnavailable
                    ? 'Trade levels suspended while live OHLCV market data is unavailable.'
                    : 'No active trade levels. Levels automatically plot when confirmed BUY or SELL criteria align and invalidate on SL/TP3/reversal.'}
                </p>
              )}
            </div>

            {/* Signal Rationale */}
            <div className="border-b border-[#1A2438] pb-3">
              <h3 className="mb-1.5 font-display text-[11px] font-bold tracking-[0.1em] text-slate-200 uppercase">
                Calculation Rationale
              </h3>
              <p className="text-xs leading-relaxed text-slate-300">
                {isDataUnavailable
                  ? 'Live market OHLCV data is unavailable. No indicators or signals can be computed.'
                  : analysis.explanation}
              </p>
            </div>

            {/* Live Indicator Snapshot */}
            <div>
              <h3 className="mb-2 font-display text-[11px] font-bold tracking-[0.1em] text-slate-200 uppercase">
                Live Indicators ({analysis.timeframe.toUpperCase()})
              </h3>
              <div className="grid grid-cols-2 gap-x-3 gap-y-2 font-mono text-[11px] tabular-nums">
                <div>
                  <div className="text-[10px] text-slate-500">
                    EMA {config.emaFastPeriod} / {config.emaSlowPeriod}
                  </div>
                  <div className="text-slate-200">
                    {fmtPrice(analysis.indicators.emaFast)} /{' '}
                    {fmtPrice(analysis.indicators.emaSlow)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">
                    EMA Trend ({config.emaTrendPeriod})
                  </div>
                  <div className="text-slate-200">
                    {fmtPrice(analysis.indicators.emaTrend)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">RSI ({config.rsiPeriod})</div>
                  <div
                    className={
                      analysis.indicators.rsi !== null
                        ? analysis.indicators.rsi >= config.rsiBullMin
                          ? 'text-emerald-400'
                          : analysis.indicators.rsi <= config.rsiBearMax
                            ? 'text-red-400'
                            : 'text-slate-200'
                        : 'text-slate-400'
                    }
                  >
                    {analysis.indicators.rsi !== null ? analysis.indicators.rsi.toFixed(1) : '--'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">MACD Histogram</div>
                  <div
                    className={
                      analysis.indicators.macdHistogram !== null
                        ? analysis.indicators.macdHistogram >= 0
                          ? 'text-emerald-400'
                          : 'text-red-400'
                        : 'text-slate-400'
                    }
                  >
                    {analysis.indicators.macdHistogram !== null
                      ? `${analysis.indicators.macdHistogram >= 0 ? '+' : ''}${analysis.indicators.macdHistogram.toFixed(2)}`
                      : '--'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">ATR ({config.atrPeriod})</div>
                  <div className="text-[#E8CA68]">
                    {fmtPrice(analysis.indicators.atr)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">Trend Bias</div>
                  <div
                    className={
                      analysis.currentTrend === 'BULLISH'
                        ? 'text-emerald-400'
                        : analysis.currentTrend === 'BEARISH'
                          ? 'text-red-400'
                          : 'text-slate-300'
                    }
                  >
                    {analysis.currentTrend}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === 'history' && (
          <div className="space-y-2.5">
            {/* Scope Switcher + Export / Clear Controls */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-0.5 rounded-[2px] border border-[#172135] bg-[#060A14] p-0.5">
                <button
                  type="button"
                  onClick={() => setHistoryScope('current')}
                  className={`rounded-[2px] px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                    historyScope === 'current'
                      ? 'bg-[#172238] text-[#E8CA68]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {symbol} {analysis.timeframe.toUpperCase()}
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryScope('all')}
                  className={`rounded-[2px] px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                    historyScope === 'all'
                      ? 'bg-[#172238] text-[#E8CA68]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  All Saved ({persistedHistory.length})
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={scopedHistory.length === 0}
                  title="Download recorded signal history as CSV"
                  className="inline-flex h-6 items-center gap-1 rounded-[2px] border border-[#1E2B44] bg-[#060A14] px-1.5 text-[10px] font-medium text-slate-300 transition-colors hover:border-[#D4AF37]/60 hover:text-[#E8CA68] disabled:opacity-40"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={onClearHistory}
                  disabled={persistedHistory.length === 0}
                  title="Clear saved signal history"
                  aria-label="Clear saved signal history"
                  className="flex h-6 w-6 items-center justify-center rounded-[2px] border border-[#1E2B44] bg-[#060A14] text-slate-400 transition-colors hover:border-red-500/60 hover:text-red-400 disabled:opacity-40"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Factual Recorded Outcome Counters */}
            <div className="grid grid-cols-4 gap-1 border-y border-[#1A2438] py-2 text-center font-mono tabular-nums">
              <div>
                <div className="text-[9.5px] text-slate-500">LOGGED</div>
                <div className="text-xs font-semibold text-slate-200">
                  {historySummary.total}
                </div>
              </div>
              <div>
                <div className="text-[9.5px] text-slate-500">TP HIT</div>
                <div className="text-xs font-semibold text-emerald-400">
                  {historySummary.tpHit}
                </div>
              </div>
              <div>
                <div className="text-[9.5px] text-slate-500">SL HIT</div>
                <div className="text-xs font-semibold text-red-400">
                  {historySummary.slHit}
                </div>
              </div>
              <div>
                <div className="text-[9.5px] text-slate-500">OPEN</div>
                <div className="text-xs font-semibold text-[#E8CA68]">
                  {historySummary.open}
                </div>
              </div>
            </div>

            {isDataUnavailable && scopedHistory.length === 0 ? (
              <p className="text-xs text-slate-400">
                SIGNAL UNAVAILABLE — live OHLCV history cannot be loaded.
              </p>
            ) : scopedHistory.length === 0 ? (
              <p className="text-xs text-slate-400">
                No confirmed BUY or SELL signals recorded yet for this selection.
              </p>
            ) : (
              <div className="divide-y divide-[#1A2438]">
                {scopedHistory.slice(0, 40).map((item) => {
                  const outcome = getOutcomeDisplay(item.status);
                  const isBuy = item.direction === 'BUY';
                  return (
                    <div key={item.id} className="py-2 first:pt-0">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`font-display text-[11px] font-extrabold tracking-wider ${
                              isBuy ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {item.direction}
                          </span>
                          {historyScope === 'all' && (
                            <span className="font-mono text-[10px] text-slate-300">
                              {item.symbol} {item.timeframe.toUpperCase()}
                            </span>
                          )}
                          <span className="font-mono text-[10px] text-slate-400 tabular-nums truncate">
                            {fmtUsEasternTimestamp(item.time)} ET
                          </span>
                        </div>
                        <span className={`font-mono text-[11px] shrink-0 ${outcome.className}`}>
                          {outcome.label}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center justify-between font-mono text-[10.5px] text-slate-400 tabular-nums">
                        <span>E ${fmtPrice(item.entry)}</span>
                        <span className="text-red-400/90">SL ${fmtPrice(item.stopLoss)}</span>
                        <span className="text-emerald-400/90">TP1 ${fmtPrice(item.tp1)}</span>
                      </div>

                      {item.targetEvents.length > 0 && (
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-slate-400 tabular-nums">
                          {item.targetEvents.map((ev, idx) => (
                            <span
                              key={`${item.id}-${ev.label}-${idx}`}
                              className={
                                ev.label === 'SL' ? 'text-red-400' : 'text-emerald-400'
                              }
                            >
                              {ev.label} @ {fmtUsEasternTimestamp(ev.time)} ET
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'strategy' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                Signal Parameters
              </span>
              <button
                type="button"
                onClick={() => onUpdateConfig(DEFAULT_STRATEGY_CONFIG)}
                className="inline-flex items-center gap-1 text-[11px] text-[#D4AF37] hover:text-[#E8CA68]"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>

            {/* Anti-Repaint Candle Close Toggle */}
            <label className="flex cursor-pointer items-start justify-between gap-3 border-b border-[#1A2438] pb-3">
              <div>
                <div className="text-xs font-medium text-slate-200">
                  Confirm on Candle Close
                </div>
                <div className="mt-0.5 text-[10.5px] leading-snug text-slate-400">
                  Prevents repainting by waiting for candle close before issuing signals.
                </div>
              </div>
              <input
                type="checkbox"
                checked={config.confirmOnClose}
                onChange={(e) =>
                  onUpdateConfig({ ...config, confirmOnClose: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 accent-[#D4AF37]"
              />
            </label>

            {/* Indicator & ATR Multipliers Grid */}
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {(
                [
                  { label: 'EMA Fast', key: 'emaFastPeriod', min: 3, max: 50, step: 1 },
                  { label: 'EMA Slow', key: 'emaSlowPeriod', min: 8, max: 100, step: 1 },
                  { label: 'EMA Trend', key: 'emaTrendPeriod', min: 20, max: 200, step: 5 },
                  { label: 'RSI Period', key: 'rsiPeriod', min: 5, max: 30, step: 1 },
                  { label: 'RSI Bull Min', key: 'rsiBullMin', min: 40, max: 65, step: 1 },
                  { label: 'RSI Bear Max', key: 'rsiBearMax', min: 35, max: 60, step: 1 },
                  { label: 'ATR Period', key: 'atrPeriod', min: 5, max: 30, step: 1 },
                  { label: 'SL ATR Mult', key: 'slAtrMult', min: 0.5, max: 5, step: 0.25 },
                  { label: 'TP1 ATR Mult', key: 'tp1AtrMult', min: 0.5, max: 6, step: 0.25 },
                  { label: 'TP2 ATR Mult', key: 'tp2AtrMult', min: 1.0, max: 8, step: 0.25 },
                  { label: 'TP3 ATR Mult', key: 'tp3AtrMult', min: 1.5, max: 12, step: 0.5 },
                ] as const
              ).map(({ label, key, min, max, step }) => (
                <label key={key} className="flex flex-col gap-1">
                  <span className="text-[10.5px] text-slate-400">{label}</span>
                  <input
                    type="number"
                    min={min}
                    max={max}
                    step={step}
                    value={config[key]}
                    onChange={(e) => updateNumericField(key, e.target.value, min, max)}
                    className="h-7 rounded-[2px] border border-[#1E2B44] bg-[#060A14] px-2 font-mono text-xs text-slate-100 tabular-nums focus:border-[#D4AF37] focus:outline-none"
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Permanent Educational & Algorithmic Transparency Footer */}
      <div className="shrink-0 border-t border-[#1A2438] bg-[#060A14] px-3 py-2.5">
        <div className="flex items-start gap-2">
          <ShieldAlert
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D4AF37]"
            aria-hidden="true"
          />
          <p className="text-[10.5px] leading-snug text-slate-400">
            Algorithmic technical-analysis output for educational use only. Not financial
            advice or a guaranteed prediction.
          </p>
        </div>
      </div>
    </aside>
  );
}
