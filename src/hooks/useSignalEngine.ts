import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MTF_INTERVALS,
  fetchOhlcvCandles,
  getPrimaryFetchLimit,
  subscribeLiveKline,
  type MtfInterval,
  type OhlcvCandle,
} from '../services/ohlcvService';
import {
  clearPersistedHistory,
  loadPersistedHistory,
  syncSignalsToHistory,
  type PersistedSignalEntry,
} from '../services/signalHistoryStore';
import {
  evaluateTimeframeTrend,
  runTechnicalAnalysis,
  type MtfTrendItem,
  type StrategyConfig,
  type TechnicalAnalysisResult,
} from '../engine/taEngine';

interface UseSignalEngineParams {
  symbol: string | null;
  interval: MtfInterval;
  config: StrategyConfig;
  enabled: boolean;
}

export interface SignalEngineState {
  candles: OhlcvCandle[];
  dataSource: 'Binance' | 'OKX' | null;
  isLiveStreamConnected: boolean;
  isLoading: boolean;
  error: string | null;
  analysis: TechnicalAnalysisResult;
  persistedHistory: PersistedSignalEntry[];
  mtfTrends: MtfTrendItem[];
  isLoadingMtf: boolean;
  retry: () => void;
  clearHistory: () => void;
}

const INITIAL_MTF_TRENDS: MtfTrendItem[] = MTF_INTERVALS.map((m) => ({
  interval: m.interval,
  label: m.label,
  trend: 'UNAVAILABLE',
  rsi: null,
  emaSpreadPct: null,
  close: null,
}));

export function useSignalEngine({
  symbol,
  interval,
  config,
  enabled,
}: UseSignalEngineParams): SignalEngineState {
  const [candles, setCandles] = useState<OhlcvCandle[]>([]);
  const [dataSource, setDataSource] = useState<'Binance' | 'OKX' | null>(null);
  const [isLiveStreamConnected, setIsLiveStreamConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [persistedHistory, setPersistedHistory] = useState<PersistedSignalEntry[]>(
    () => loadPersistedHistory()
  );

  // Cache MTF raw candles per timeframe so changing StrategyConfig updates all 10 trends instantly
  const [mtfCandleMap, setMtfCandleMap] = useState<
    Partial<Record<MtfInterval, OhlcvCandle[]>>
  >({});
  const [isLoadingMtf, setIsLoadingMtf] = useState(false);

  const isWsConnectedRef = useRef(false);

  const retry = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  const clearHistory = useCallback(() => {
    clearPersistedHistory();
    setPersistedHistory([]);
  }, []);

  // 1. Primary active chart OHLCV load + real-time WebSocket stream + resilient REST fallback poll
  useEffect(() => {
    if (!enabled || !symbol) {
      setCandles([]);
      setError(null);
      setIsLoading(false);
      setIsLiveStreamConnected(false);
      return;
    }

    let isDisposed = false;
    setIsLoading(true);
    setError(null);

    const primaryLimit = getPrimaryFetchLimit(interval);
    const maxRetainedBars = Math.max(320, primaryLimit + 90);

    const loadPrimary = async (showSpinner: boolean) => {
      if (showSpinner && !isDisposed) setIsLoading(true);
      const result = await fetchOhlcvCandles(symbol, interval, primaryLimit);
      if (isDisposed) return;

      if (result.candles.length > 0) {
        setCandles(result.candles);
        setDataSource(result.source);
        setError(null);
        setMtfCandleMap((prev) => ({ ...prev, [interval]: result.candles }));
      } else {
        setCandles([]);
        setDataSource(null);
        setError(result.error ?? `OHLCV data unavailable for ${symbol}`);
      }
      setIsLoading(false);
    };

    void loadPrimary(true);

    const unsubscribeWs = subscribeLiveKline(
      symbol,
      interval,
      (incoming) => {
        if (isDisposed) return;
        setCandles((prev) => {
          if (prev.length === 0) return [incoming];
          const last = prev[prev.length - 1];
          if (incoming.time === last.time) {
            const next = prev.slice();
            next[next.length - 1] = incoming;
            return next;
          }
          if (incoming.time > last.time) {
            const next = prev.slice();
            next[next.length - 1] = { ...last, isClosed: true };
            next.push(incoming);
            return next.length > maxRetainedBars
              ? next.slice(next.length - maxRetainedBars)
              : next;
          }
          return prev;
        });
      },
      (connected) => {
        isWsConnectedRef.current = connected;
        if (!isDisposed) setIsLiveStreamConnected(connected);
      }
    );

    const pollTimer = window.setInterval(() => {
      if (!isWsConnectedRef.current) {
        void loadPrimary(false);
      }
    }, 15000);

    const driftSyncTimer = window.setInterval(() => {
      void loadPrimary(false);
    }, 90000);

    return () => {
      isDisposed = true;
      unsubscribeWs();
      window.clearInterval(pollTimer);
      window.clearInterval(driftSyncTimer);
    };
  }, [symbol, interval, enabled, reloadNonce]);

  // 2. Multi-Timeframe 10-interval OHLCV fetch (refreshes every 45 seconds for 24/7 broadcast accuracy)
  useEffect(() => {
    if (!enabled || !symbol) {
      setMtfCandleMap({});
      setIsLoadingMtf(false);
      return;
    }

    let isDisposed = false;

    const loadAllTimeframes = async (initial: boolean) => {
      if (initial && !isDisposed) setIsLoadingMtf(true);

      const results = await Promise.allSettled(
        MTF_INTERVALS.map(async (meta) => {
          const res = await fetchOhlcvCandles(symbol, meta.interval, 110);
          return { interval: meta.interval, candles: res.candles };
        })
      );

      if (isDisposed) return;

      setMtfCandleMap((prev) => {
        const next: Partial<Record<MtfInterval, OhlcvCandle[]>> = { ...prev };
        for (const r of results) {
          if (r.status === 'fulfilled' && r.value.candles.length > 0) {
            next[r.value.interval] = r.value.candles;
          }
        }
        return next;
      });
      setIsLoadingMtf(false);
    };

    void loadAllTimeframes(true);
    const mtfTimer = window.setInterval(() => {
      void loadAllTimeframes(false);
    }, 45000);

    return () => {
      isDisposed = true;
      window.clearInterval(mtfTimer);
    };
  }, [symbol, enabled, reloadNonce]);

  // 3. Deterministic Technical Analysis computation on live OHLCV candles
  const analysis = useMemo(
    () => runTechnicalAnalysis(candles, interval, config),
    [candles, interval, config]
  );

  // 4. Maintain persistent Signal History ledger & live TP/SL outcome updates
  useEffect(() => {
    if (!enabled || !symbol || candles.length === 0) return;
    const latestCandle = candles[candles.length - 1] ?? null;
    setPersistedHistory((prev) =>
      syncSignalsToHistory(prev, symbol, interval, analysis.history, latestCandle)
    );
  }, [enabled, symbol, interval, analysis.history, candles]);

  // 5. Live 10-Timeframe Trend Matrix (synchronizes active timeframe with live candle array)
  const mtfTrends = useMemo<MtfTrendItem[]>(() => {
    if (!enabled || !symbol) return INITIAL_MTF_TRENDS;

    return MTF_INTERVALS.map((meta) => {
      const tfCandles =
        meta.interval === interval && candles.length > 0
          ? candles
          : mtfCandleMap[meta.interval] ?? [];

      if (tfCandles.length === 0) {
        return {
          interval: meta.interval,
          label: meta.label,
          trend: 'UNAVAILABLE',
          rsi: null,
          emaSpreadPct: null,
          close: null,
        };
      }

      return evaluateTimeframeTrend(tfCandles, meta.interval, meta.label, config);
    });
  }, [enabled, symbol, interval, candles, mtfCandleMap, config]);

  return {
    candles,
    dataSource,
    isLiveStreamConnected,
    isLoading,
    error,
    analysis,
    persistedHistory,
    mtfTrends,
    isLoadingMtf,
    retry,
    clearHistory,
  };
}
