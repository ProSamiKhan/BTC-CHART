import { memo, useEffect, useRef, useState } from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

interface TradingViewChartProps {
  symbol: string;
  interval: string;
  marketLabel: string;
  isCleanMode: boolean;
}

const TV_CHART_SCRIPT_URL =
  'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';

export const TradingViewChart = memo(function TradingViewChart({
  symbol,
  interval,
  marketLabel,
  isCleanMode,
}: TradingViewChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setIsLoading(true);
    setHasError(false);

    // Tear down any previous TradingView DOM nodes cleanly for 24/7 memory stability
    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    const widgetMount = document.createElement('div');
    widgetMount.className = 'tradingview-widget-container__widget h-full w-full';
    container.appendChild(widgetMount);

    let isDisposed = false;
    let fallbackTimer: number | undefined;
    let observer: MutationObserver | undefined;

    const finishLoading = () => {
      if (!isDisposed) {
        setIsLoading(false);
      }
    };

    observer = new MutationObserver(() => {
      const iframe = container.querySelector('iframe');
      if (iframe) {
        iframe.addEventListener('load', finishLoading, { once: true });
        observer?.disconnect();
      }
    });
    observer.observe(container, { childList: true, subtree: true });

    fallbackTimer = window.setTimeout(finishLoading, 3500);

    const script = document.createElement('script');
    script.src = TV_CHART_SCRIPT_URL;
    script.type = 'text/javascript';
    script.async = true;

    const widgetConfig = {
      autosize: true,
      symbol,
      interval,
      timezone: 'America/New_York',
      theme: 'dark',
      style: '1',
      locale: 'en',
      backgroundColor: '#06090F',
      gridColor: 'rgba(26, 36, 56, 0.42)',
      allow_symbol_change: true,
      calendar: false,
      hide_top_toolbar: isCleanMode,
      hide_side_toolbar: true,
      hide_legend: false,
      withdateranges: !isCleanMode,
      save_image: false,
      details: false,
      hotlist: false,
      support_host: 'https://www.tradingview.com',
    };

    script.textContent = JSON.stringify(widgetConfig);
    script.onerror = () => {
      if (!isDisposed) {
        setIsLoading(false);
        setHasError(true);
      }
    };

    container.appendChild(script);

    return () => {
      isDisposed = true;
      if (fallbackTimer !== undefined) {
        window.clearTimeout(fallbackTimer);
      }
      observer?.disconnect();
      while (container.firstChild) {
        container.removeChild(container.firstChild);
      }
    };
  }, [symbol, interval, isCleanMode, reloadNonce]);

  return (
    <div className="relative h-full w-full bg-[#06090F] overflow-hidden">
      {/* Official TradingView Interactive Chart Mount */}
      <div
        ref={containerRef}
        className="tradingview-widget-container tv-chart-host h-full w-full"
        aria-label={`Live interactive TradingView chart for ${marketLabel}`}
      />

      {/* Subtle loading veil while TradingView iframe initializes */}
      {isLoading && !hasError && (
        <div
          className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#06090F]/85 transition-opacity duration-200"
          aria-live="polite"
        >
          <div className="flex items-center gap-3 text-sm font-medium tracking-wide text-slate-300">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#D4AF37]/30 border-t-[#D4AF37]" />
            <span>Loading {marketLabel} live chart</span>
            <span className="font-mono text-xs text-slate-500">{symbol}</span>
          </div>
        </div>
      )}

      {/* Honest unavailable state when TradingView cannot be reached */}
      {hasError && (
        <div
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#06090F] px-6 text-center"
          role="alert"
        >
          <AlertTriangle className="mb-3 h-7 w-7 text-[#D4AF37]" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-slate-100">
            Live Chart Feed Unavailable
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-slate-400">
            Unable to load TradingView market data for{' '}
            <span className="font-mono text-slate-200">{symbol}</span>. Verify internet
            connectivity or browser script permissions.
          </p>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="mt-5 inline-flex items-center gap-2 rounded-sm border border-[#D4AF37]/50 bg-[#0D1526] px-4 py-2 text-xs font-semibold tracking-wide text-[#F8FAFC] transition-colors hover:border-[#D4AF37] hover:bg-[#131F36] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37]"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
            <span>Retry Chart Feed</span>
          </button>
        </div>
      )}
    </div>
  );
});
