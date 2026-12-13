import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  CandlestickChart,
  Grid2x2,
  Maximize2,
  Minimize2,
  Monitor,
  PanelRight,
} from 'lucide-react';
import {
  MARKET_CATEGORIES,
  TIMEFRAMES,
  type MarketCategory,
  type MarketInstrument,
  type TimeframeOption,
} from '../config/markets';

export type ChartViewMode = 'signals' | 'tradingview';

interface MarketSelectorBarProps {
  selectedCategory: MarketCategory;
  onSelectCategory: (category: MarketCategory) => void;
  markets: MarketInstrument[];
  activeMarket: MarketInstrument;
  onSelectMarket: (market: MarketInstrument) => void;
  activeTimeframe: TimeframeOption;
  onSelectTimeframe: (timeframe: TimeframeOption) => void;
  useAltFeed: boolean;
  onToggleAltFeed: () => void;
  chartViewMode: ChartViewMode;
  onChangeChartViewMode: (mode: ChartViewMode) => void;
  showInspectorPanel: boolean;
  onToggleInspectorPanel: () => void;
  showMtfHud: boolean;
  onToggleMtfHud: () => void;
  showRecapCard: boolean;
  onToggleRecapCard: () => void;
  isFullscreen: boolean;
  onToggleCleanMode: () => void;
  onToggleFullscreen: () => void;
}

export function MarketSelectorBar({
  selectedCategory,
  onSelectCategory,
  markets,
  activeMarket,
  onSelectMarket,
  activeTimeframe,
  onSelectTimeframe,
  useAltFeed,
  onToggleAltFeed,
  chartViewMode,
  onChangeChartViewMode,
  showInspectorPanel,
  onToggleInspectorPanel,
  showMtfHud,
  onToggleMtfHud,
  showRecapCard,
  onToggleRecapCard,
  isFullscreen,
  onToggleCleanMode,
  onToggleFullscreen,
}: MarketSelectorBarProps) {
  const supportsSignals = Boolean(activeMarket.signalSymbol);

  return (
    <nav
      aria-label="Market and timeframe controls"
      className="flex h-[40px] shrink-0 items-center justify-between gap-2 border-b border-[#1A2438] bg-[#080E1A] px-3"
    >
      {/* Left: Compact Category Filter */}
      <div
        role="tablist"
        aria-label="Market categories"
        className="flex items-center gap-0.5 rounded-[3px] bg-[#06090F] p-0.5 border border-[#172135] shrink-0"
      >
        {MARKET_CATEGORIES.map((category) => {
          const isSelected = selectedCategory === category;
          return (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectCategory(category)}
              className={`px-2 py-1 text-[11px] font-semibold tracking-wide rounded-[2px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#D4AF37] ${
                isSelected
                  ? 'bg-[#172238] text-[#E8CA68]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {category}
            </button>
          );
        })}
      </div>

      {/* Center: Compact Market Instrument Switcher */}
      <div className="flex flex-1 items-center gap-0.5 overflow-x-auto no-scrollbar min-w-0 h-full">
        {markets.map((market) => {
          const isActive = market.id === activeMarket.id;
          return (
            <button
              key={market.id}
              type="button"
              onClick={() => onSelectMarket(market)}
              aria-pressed={isActive}
              title={`${market.fullName} (${market.tvSymbol})`}
              className={`relative flex h-full items-center px-2.5 text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D4AF37] ${
                isActive
                  ? 'bg-[#D4AF37]/12 text-[#F8FAFC]'
                  : 'text-slate-400 hover:bg-[#121D32]/60 hover:text-slate-100'
              }`}
            >
              <span>{market.label}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#D4AF37]"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Right: Signal Engine Mode Toggle, Timeframes & Pure Chart Action */}
      <div className="flex items-center gap-1.5 shrink-0 border-l border-[#1A2438] pl-2">
        {supportsSignals && (
          <div
            role="group"
            aria-label="Chart engine view"
            className="flex items-center gap-0.5 rounded-[3px] bg-[#06090F] p-0.5 border border-[#172135]"
          >
            <button
              type="button"
              onClick={() => onChangeChartViewMode('signals')}
              aria-pressed={chartViewMode === 'signals'}
              title="Live OHLCV candlestick chart with algorithmic BUY/SELL markers and SL/TP zones"
              className={`inline-flex items-center gap-1 rounded-[2px] px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4AF37] ${
                chartViewMode === 'signals'
                  ? 'bg-[#172238] text-[#E8CA68]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Activity className="h-3 w-3" aria-hidden="true" />
              <span>Signals</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeChartViewMode('tradingview')}
              aria-pressed={chartViewMode === 'tradingview'}
              title="Official TradingView interactive embed chart"
              className={`inline-flex items-center gap-1 rounded-[2px] px-2 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4AF37] ${
                chartViewMode === 'tradingview'
                  ? 'bg-[#172238] text-[#E8CA68]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <CandlestickChart className="h-3 w-3" aria-hidden="true" />
              <span>TV Embed</span>
            </button>
          </div>
        )}

        {activeMarket.altSymbol && (!supportsSignals || chartViewMode === 'tradingview') && (
          <button
            type="button"
            onClick={onToggleAltFeed}
            title={
              activeMarket.feedNote ??
              `Switch chart data feed between ${activeMarket.tvSymbol} and ${activeMarket.altSymbol}`
            }
            className="hidden 2xl:inline-flex items-center gap-1.5 rounded-[2px] border border-[#1E2B44] bg-[#06090F] px-2 py-1 font-mono text-[10px] text-slate-300 transition-colors hover:border-[#D4AF37]/60 hover:text-[#E8CA68] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#D4AF37]"
          >
            <ArrowLeftRight className="h-3 w-3 text-[#D4AF37]" aria-hidden="true" />
            <span>{useAltFeed ? activeMarket.altLabel ?? 'Alt Feed' : 'Primary Feed'}</span>
          </button>
        )}

        <div
          role="group"
          aria-label="Chart timeframe"
          className="flex items-center gap-0.5 rounded-[3px] bg-[#06090F] p-0.5 border border-[#172135]"
        >
          {TIMEFRAMES.map((tf) => {
            const isSelected = tf.id === activeTimeframe.id;
            return (
              <button
                key={tf.id}
                type="button"
                onClick={() => onSelectTimeframe(tf)}
                aria-pressed={isSelected}
                className={`px-1.5 py-1 font-mono text-[11px] font-medium tabular-nums rounded-[2px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#D4AF37] ${
                  isSelected
                    ? 'bg-[#D4AF37] text-[#06090F] font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tf.label}
              </button>
            );
          })}
        </div>

        {supportsSignals && chartViewMode === 'signals' && (
          <>
            <button
              type="button"
              onClick={onToggleRecapCard}
              aria-pressed={showRecapCard}
              title="Show / Hide 24H Win Rate Box in Pure Chart Mode"
              className={`inline-flex h-7 items-center gap-1 rounded-[2px] border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4AF37] ${
                showRecapCard
                  ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#E8CA68]'
                  : 'border-[#1E2B44] bg-[#06090F] text-slate-400 hover:text-white'
              }`}
            >
              <BarChart3 className="h-3 w-3" aria-hidden="true" />
              <span className="hidden xl:inline">Stats</span>
            </button>

            <button
              type="button"
              onClick={onToggleMtfHud}
              aria-pressed={showMtfHud}
              title="Show / Hide 10-Timeframe Trend Box"
              className={`inline-flex h-7 items-center gap-1 rounded-[2px] border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4AF37] ${
                showMtfHud
                  ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#E8CA68]'
                  : 'border-[#1E2B44] bg-[#06090F] text-slate-400 hover:text-white'
              }`}
            >
              <Grid2x2 className="h-3 w-3" aria-hidden="true" />
              <span className="hidden xl:inline">MTF</span>
            </button>

            <button
              type="button"
              onClick={onToggleInspectorPanel}
              aria-pressed={showInspectorPanel}
              title="Toggle Signals Panel (Shortcut: S)"
              className={`inline-flex h-7 items-center gap-1 rounded-[2px] border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4AF37] ${
                showInspectorPanel
                  ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#E8CA68]'
                  : 'border-[#1E2B44] bg-[#06090F] text-slate-300 hover:text-white'
              }`}
            >
              <PanelRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Panel</span>
            </button>
          </>
        )}

        {/* Prominent 1-Click Pure Chart Button — hides everything except the live chart + signals + SL/TP zones */}
        <button
          type="button"
          onClick={onToggleCleanMode}
          title="Show ONLY the clean candlestick chart with BUY/SELL & SL/TP zones (Shortcut: B / Esc)"
          className="inline-flex h-7 items-center gap-1.5 rounded-[2px] bg-[#D4AF37] px-2.5 text-[11px] font-bold text-[#06090F] transition-colors hover:bg-[#E8CA68] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#D4AF37]"
        >
          <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Pure Chart</span>
        </button>

        <button
          type="button"
          onClick={onToggleFullscreen}
          title="Toggle Fullscreen (Shortcut: F)"
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          className="flex h-7 w-7 items-center justify-center rounded-[2px] border border-[#1E2B44] bg-[#06090F] text-slate-300 transition-colors hover:border-[#D4AF37]/60 hover:text-[#E8CA68] shrink-0 focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
        >
          {isFullscreen ? (
            <Minimize2 className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
          ) : (
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>
    </nav>
  );
}
