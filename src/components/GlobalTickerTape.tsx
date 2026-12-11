import { memo, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { MARKETS } from '../config/markets';

const TV_TICKER_SCRIPT_URL =
  'https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js';

export const GlobalTickerTape = memo(function GlobalTickerTape() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hasError, setHasError] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    setHasError(false);

    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }

    const widgetMount = document.createElement('div');
    widgetMount.className = 'tradingview-widget-container__widget h-full w-full';
    container.appendChild(widgetMount);

    let isDisposed = false;

    const script = document.createElement('script');
    script.src = TV_TICKER_SCRIPT_URL;
    script.type = 'text/javascript';
    script.async = true;

    const tickerConfig = {
      symbols: MARKETS.map((market) => ({
        proName: market.tickerSymbol,
        title: market.tickerTitle,
      })),
      showSymbolLogo: true,
      isTransparent: true,
      displayMode: 'regular',
      colorTheme: 'dark',
      locale: 'en',
    };

    script.textContent = JSON.stringify(tickerConfig);
    script.onerror = () => {
      if (!isDisposed) {
        setHasError(true);
      }
    };

    container.appendChild(script);

    return () => {
      isDisposed = true;
      while (container.firstChild) {
        container.removeChild(container.firstChild);
      }
    };
  }, [reloadNonce]);

  return (
    <section
      aria-label="Global market prices ticker"
      className="relative flex h-[46px] shrink-0 items-center border-b border-[#1A2438] bg-[#080E1A]"
    >
      {/* Broadcast channel section label */}
      <div className="flex h-full shrink-0 items-center border-r border-[#1A2438] bg-[#0B1324] px-4">
        <span className="font-display text-[11px] font-bold tracking-[0.16em] text-[#D4AF37] whitespace-nowrap">
          GLOBAL MARKETS
        </span>
      </div>

      {/* Live TradingView Ticker Tape */}
      <div className="relative h-full flex-1 overflow-hidden">
        {!hasError ? (
          <div
            ref={containerRef}
            className="tradingview-widget-container h-full w-full flex items-center"
          />
        ) : (
          <div className="flex h-full items-center justify-between px-4 text-xs text-slate-400">
            <span>Global market ticker feed unavailable</span>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="inline-flex items-center gap-1.5 text-[#D4AF37] hover:text-[#E8CA68] transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
});
