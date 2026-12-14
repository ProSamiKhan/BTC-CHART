import { useCallback, useEffect, useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import {
  DEFAULT_MARKET,
  DEFAULT_TIMEFRAME,
  MARKETS,
  TIMEFRAMES,
  type MarketCategory,
  type MarketInstrument,
  type TimeframeOption,
} from './config/markets';
import type { MtfInterval } from './services/ohlcvService';
import { DEFAULT_STRATEGY_CONFIG, type StrategyConfig } from './engine/taEngine';
import { useSignalEngine } from './hooks/useSignalEngine';
import { MarketSelectorBar, type ChartViewMode } from './components/MarketSelectorBar';
import { TradingViewChart } from './components/TradingViewChart';
import { SignalCandlestickChart } from './components/SignalCandlestickChart';
import { SignalInspectorPanel } from './components/SignalInspectorPanel';

function readInitialUrlParams(): {
  market: MarketInstrument;
  timeframe: TimeframeOption;
  pure: boolean;
  stats: boolean;
} {
  try {
    const params = new URLSearchParams(window.location.search);
    const symbolParam = params.get('symbol')?.toLowerCase();
    const tfParam = params.get('tf')?.toLowerCase();
    const pureParam = params.get('pure');
    const statsParam = params.get('stats');

    const market =
      (symbolParam &&
        MARKETS.find(
          (m) =>
            m.id.toLowerCase() === symbolParam ||
            m.label.toLowerCase() === symbolParam ||
            m.shortLabel.toLowerCase() === symbolParam ||
            m.signalSymbol?.toLowerCase() === symbolParam ||
            (symbolParam === 'wti' && m.id === 'oil')
        )) ||
      DEFAULT_MARKET;

    const timeframe =
      (tfParam &&
        TIMEFRAMES.find(
          (tf) =>
            tf.id.toLowerCase() === tfParam ||
            tf.label.toLowerCase() === tfParam ||
            tf.mtfInterval?.toLowerCase() === tfParam
        )) ||
      DEFAULT_TIMEFRAME;

    const pure = pureParam === '1' || pureParam === 'true';
    const stats = statsParam !== '0' && statsParam !== 'false';
    return { market, timeframe, pure, stats };
  } catch {
    return { market: DEFAULT_MARKET, timeframe: DEFAULT_TIMEFRAME, pure: false, stats: true };
  }
}

export default function App() {
  const initialParams = useMemo(() => readInitialUrlParams(), []);
  const [selectedCategory, setSelectedCategory] = useState<MarketCategory>('All');
  const [activeMarket, setActiveMarket] = useState<MarketInstrument>(initialParams.market);
  const [activeTimeframe, setActiveTimeframe] = useState<TimeframeOption>(
    initialParams.timeframe
  );
  const [useAltFeed, setUseAltFeed] = useState(false);
  const [chartViewMode, setChartViewMode] = useState<ChartViewMode>('signals');
  const [showInspectorPanel, setShowInspectorPanel] = useState(true);
  const [showMtfHud, setShowMtfHud] = useState(false);
  const [showRecapCard, setShowRecapCard] = useState(initialParams.stats);
  const [strategyConfig, setStrategyConfig] = useState<StrategyConfig>(
    DEFAULT_STRATEGY_CONFIG
  );
  const [isCleanMode, setIsCleanMode] = useState(initialParams.pure);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const visibleMarkets = useMemo(() => {
    if (selectedCategory === 'All') return MARKETS;
    return MARKETS.filter((market) => market.category === selectedCategory);
  }, [selectedCategory]);

  const activeSymbol =
    useAltFeed && activeMarket.altSymbol ? activeMarket.altSymbol : activeMarket.tvSymbol;

  const isSignalChartActive =
    Boolean(activeMarket.signalSymbol) && chartViewMode === 'signals';

  const activeMtfInterval: MtfInterval = activeTimeframe.mtfInterval ?? '15m';

  const signalEngine = useSignalEngine({
    symbol: activeMarket.signalSymbol ?? null,
    interval: activeMtfInterval,
    config: strategyConfig,
    enabled: isSignalChartActive,
  });

  const handleSelectCategory = useCallback(
    (category: MarketCategory) => {
      setSelectedCategory(category);
      if (category !== 'All' && activeMarket.category !== category) {
        const firstInCategory = MARKETS.find((m) => m.category === category);
        if (firstInCategory) {
          setActiveMarket(firstInCategory);
          setUseAltFeed(false);
        }
      }
    },
    [activeMarket.category]
  );

  const handleSelectMarket = useCallback((market: MarketInstrument) => {
    setActiveMarket(market);
    setUseAltFeed(false);
  }, []);

  const handleSelectMtfInterval = useCallback((interval: MtfInterval) => {
    const matched = TIMEFRAMES.find((tf) => tf.mtfInterval === interval);
    if (matched) {
      setActiveTimeframe(matched);
    }
  }, []);

  const handleToggleCleanMode = useCallback(() => {
    setIsCleanMode((prev) => !prev);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsCleanMode((prev) => !prev);
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === 'Escape' && isCleanMode) {
        event.preventDefault();
        setIsCleanMode(false);
        return;
      }

      const key = event.key.toLowerCase();

      if (key === 'b') {
        event.preventDefault();
        setIsCleanMode((prev) => !prev);
        return;
      }

      if (key === 's' && isSignalChartActive) {
        event.preventDefault();
        setShowInspectorPanel((prev) => !prev);
        return;
      }

      if (key === 'f') {
        event.preventDefault();
        void handleToggleFullscreen();
        return;
      }

      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        if (visibleMarkets.length === 0) return;
        event.preventDefault();
        const currentIdx = visibleMarkets.findIndex((m) => m.id === activeMarket.id);
        const safeIdx = currentIdx === -1 ? 0 : currentIdx;
        const nextIdx =
          event.key === 'ArrowRight'
            ? (safeIdx + 1) % visibleMarkets.length
            : (safeIdx - 1 + visibleMarkets.length) % visibleMarkets.length;
        setActiveMarket(visibleMarkets[nextIdx]);
        setUseAltFeed(false);
        return;
      }

      if (event.key >= '1' && event.key <= '9') {
        const idx = Number.parseInt(event.key, 10) - 1;
        if (idx < TIMEFRAMES.length) {
          event.preventDefault();
          setActiveTimeframe(TIMEFRAMES[idx]);
        }
        return;
      }

      if (event.key === '0' && TIMEFRAMES.length >= 10) {
        event.preventDefault();
        setActiveTimeframe(TIMEFRAMES[9]);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMarket.id, visibleMarkets, handleToggleFullscreen, isSignalChartActive, isCleanMode]);

  const isSignalUnavailable =
    !signalEngine.isLoading &&
    (Boolean(signalEngine.error) || signalEngine.candles.length === 0);

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#06090F] text-[#F8FAFC] select-none">
      {/* Compact Market, Signal Engine & Timeframe Bar (hidden completely in Pure Chart Mode) */}
      {!isCleanMode && (
        <MarketSelectorBar
          selectedCategory={selectedCategory}
          onSelectCategory={handleSelectCategory}
          markets={visibleMarkets}
          activeMarket={activeMarket}
          onSelectMarket={handleSelectMarket}
          activeTimeframe={activeTimeframe}
          onSelectTimeframe={setActiveTimeframe}
          useAltFeed={useAltFeed}
          onToggleAltFeed={() => setUseAltFeed((prev) => !prev)}
          chartViewMode={chartViewMode}
          onChangeChartViewMode={setChartViewMode}
          showInspectorPanel={showInspectorPanel}
          onToggleInspectorPanel={() => setShowInspectorPanel((prev) => !prev)}
          showMtfHud={showMtfHud}
          onToggleMtfHud={() => setShowMtfHud((prev) => !prev)}
          showRecapCard={showRecapCard}
          onToggleRecapCard={() => setShowRecapCard((prev) => !prev)}
          isFullscreen={isFullscreen}
          onToggleCleanMode={handleToggleCleanMode}
          onToggleFullscreen={() => void handleToggleFullscreen()}
        />
      )}

      {/* Invisible until hovered button to exit Pure Chart Mode (or press B / Esc) */}
      {isCleanMode && (
        <button
          type="button"
          onClick={handleToggleCleanMode}
          title="Exit Pure Chart Mode (Shortcut: B or Esc)"
          aria-label="Exit pure chart mode"
          className="fixed top-2.5 right-24 z-40 inline-flex h-7 items-center gap-1.5 rounded-[3px] border border-[#1E2B44] bg-[#080E1A]/95 px-2.5 text-[11px] font-medium text-slate-200 opacity-0 transition-opacity duration-200 hover:opacity-100 hover:border-[#D4AF37]/70 hover:text-[#E8CA68] focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
        >
          <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
          <span>Show Controls</span>
        </button>
      )}

      {/* Full-Viewport Live Chart Stage + Optional Collapsible Signal Inspector Rail */}
      <main className="relative flex flex-1 min-h-0 w-full overflow-hidden bg-[#06090F]">
        <div className="relative flex-1 min-w-0 h-full">
          {isSignalChartActive && activeMarket.signalSymbol ? (
            <SignalCandlestickChart
              symbol={activeMarket.signalSymbol}
              marketLabel={activeMarket.label}
              interval={activeMtfInterval}
              candles={signalEngine.candles}
              dataSource={signalEngine.dataSource}
              isLiveStreamConnected={signalEngine.isLiveStreamConnected}
              isLoading={signalEngine.isLoading}
              error={signalEngine.error}
              analysis={signalEngine.analysis}
              mtfTrends={signalEngine.mtfTrends}
              isLoadingMtf={signalEngine.isLoadingMtf}
              isPureChartMode={isCleanMode}
              showMtfHud={showMtfHud}
              showRecapCard={showRecapCard}
              onSelectInterval={handleSelectMtfInterval}
              onRetry={signalEngine.retry}
            />
          ) : (
            <TradingViewChart
              symbol={activeSymbol}
              interval={activeTimeframe.tvInterval}
              marketLabel={activeMarket.label}
              isCleanMode={isCleanMode}
            />
          )}
        </div>

        {/* Collapsible Signal Levels, History & Strategy Rail (hidden in Pure Chart Mode) */}
        {isSignalChartActive &&
          activeMarket.signalSymbol &&
          showInspectorPanel &&
          !isCleanMode && (
            <SignalInspectorPanel
              symbol={activeMarket.signalSymbol}
              analysis={signalEngine.analysis}
              persistedHistory={signalEngine.persistedHistory}
              config={strategyConfig}
              isDataUnavailable={isSignalUnavailable}
              onUpdateConfig={setStrategyConfig}
              onClearHistory={signalEngine.clearHistory}
              onClose={() => setShowInspectorPanel(false)}
            />
          )}
      </main>
    </div>
  );
}
