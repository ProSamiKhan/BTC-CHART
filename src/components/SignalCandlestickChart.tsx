import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineSeries,
  TickMarkType,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import { AlertTriangle, Layers, RefreshCw, RotateCcw } from 'lucide-react';
import { MTF_INTERVALS, type MtfInterval, type OhlcvCandle } from '../services/ohlcvService';
import type {
  MtfTrendItem,
  TechnicalAnalysisResult,
} from '../engine/taEngine';
import { TradeZonePrimitive } from './TradeZonePrimitive';
import { CandleCountdownPrimitive } from './CandleCountdownPrimitive';
import { MtfTrendHud } from './MtfTrendHud';

const USA_TIMEZONE = 'America/New_York';

const usTickTimeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: USA_TIMEZONE,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const usTickTimeSecFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: USA_TIMEZONE,
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

const usTickDayFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: USA_TIMEZONE,
  month: 'short',
  day: 'numeric',
});

const usTickMonthFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: USA_TIMEZONE,
  month: 'short',
});

const usTickYearFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: USA_TIMEZONE,
  year: 'numeric',
});

const usCrosshairTimeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: USA_TIMEZONE,
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZoneName: 'short',
});

const usHourMin24Formatter = new Intl.DateTimeFormat('en-US', {
  timeZone: USA_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function getCurrentUsTzShortLabel(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: USA_TIMEZONE,
      timeZoneName: 'short',
    }).formatToParts(new Date());
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? 'ET';
  } catch {
    return 'ET';
  }
}

function formatUsChartTick(time: Time, tickMarkType: TickMarkType): string {
  const unixSec = typeof time === 'number' ? time : Number(time);
  if (!Number.isFinite(unixSec)) return '';
  const date = new Date(unixSec * 1000);

  if (tickMarkType === TickMarkType.Year) {
    return usTickYearFormatter.format(date);
  }
  if (tickMarkType === TickMarkType.Month) {
    return usTickMonthFormatter.format(date);
  }
  if (tickMarkType === TickMarkType.DayOfMonth) {
    return usTickDayFormatter.format(date);
  }

  // Highlight New York midnight cleanly as a US calendar date tick
  const hm = usHourMin24Formatter.format(date);
  if (hm === '00:00' || hm === '24:00') {
    return usTickDayFormatter.format(date);
  }

  if (tickMarkType === TickMarkType.TimeWithSeconds) {
    return usTickTimeSecFormatter.format(date);
  }
  return usTickTimeFormatter.format(date);
}

function formatUsCrosshairTime(time: Time): string {
  const unixSec = typeof time === 'number' ? time : Number(time);
  if (!Number.isFinite(unixSec)) return '';
  return usCrosshairTimeFormatter.format(new Date(unixSec * 1000));
}

function getRecapWindowConfig(interval: MtfInterval): {
  label: string;
  windowSeconds: number;
} {
  if (interval === '2h' || interval === '4h') {
    return { label: 'LAST 7D', windowSeconds: 7 * 86400 };
  }
  if (interval === '8h' || interval === '1d') {
    return { label: 'LAST 30D', windowSeconds: 30 * 86400 };
  }
  return { label: 'LAST 24H', windowSeconds: 86400 };
}

interface SignalCandlestickChartProps {
  symbol: string;
  marketLabel: string;
  interval: MtfInterval;
  candles: OhlcvCandle[];
  dataSource: 'Binance' | 'OKX' | null;
  isLiveStreamConnected: boolean;
  isLoading: boolean;
  error: string | null;
  analysis: TechnicalAnalysisResult;
  mtfTrends: MtfTrendItem[];
  isLoadingMtf: boolean;
  isPureChartMode: boolean;
  showMtfHud: boolean;
  showRecapCard: boolean;
  onSelectInterval: (interval: MtfInterval) => void;
  onRetry: () => void;
}

interface CrosshairReadout {
  open: number;
  high: number;
  low: number;
  close: number;
  time: number;
}

function formatPrice(value: number | null | undefined): string {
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

export function SignalCandlestickChart({
  symbol,
  marketLabel,
  interval,
  candles,
  isLoading,
  error,
  analysis,
  mtfTrends,
  isLoadingMtf,
  isPureChartMode,
  showMtfHud,
  showRecapCard,
  onSelectInterval,
  onRetry,
}: SignalCandlestickChartProps) {
  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartApiRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick', Time> | null>(null);
  const emaFastSeriesRef = useRef<ISeriesApi<'Line', Time> | null>(null);
  const emaSlowSeriesRef = useRef<ISeriesApi<'Line', Time> | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const tradeZonePrimitiveRef = useRef<TradeZonePrimitive | null>(null);
  const countdownPrimitiveRef = useRef<CandleCountdownPrimitive | null>(null);
  const RIGHT_OFFSET_RATIO = 0.38;
  const DEFAULT_VISIBLE_SPAN = 105;
  const RIGHT_OFFSET_BARS = Math.round(DEFAULT_VISIBLE_SPAN * RIGHT_OFFSET_RATIO); // ~40 bars (~38% right breathing room)

  const activePriceLinesRef = useRef<IPriceLine[]>([]);
  const activeSetupBoundsRef = useRef<{ min: number; max: number } | null>(null);
  const hasFittedInitialRangeRef = useRef(false);
  const isAutoFollowRef = useRef(true);
  const isProgrammaticRangeRef = useRef(false);
  const visibleSpanRef = useRef(DEFAULT_VISIBLE_SPAN);
  const candleCountRef = useRef(0);
  const lastAnchoredBarTimeRef = useRef<number | null>(null);
  const isPureChartModeRef = useRef(isPureChartMode);

  const [showEmas, setShowEmas] = useState(true);
  const [hoveredBar, setHoveredBar] = useState<CrosshairReadout | null>(null);

  useEffect(() => {
    isPureChartModeRef.current = isPureChartMode;
  }, [isPureChartMode]);

  // Reset initial viewport fit and re-lock auto-follow when switching symbol or timeframe
  useEffect(() => {
    hasFittedInitialRangeRef.current = false;
    isAutoFollowRef.current = true;
    lastAnchoredBarTimeRef.current = null;
  }, [symbol, interval]);

  // Initialize Lightweight Charts v5 instance once
  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container) return;

    const chart = createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: '#06090F' },
        textColor: '#CBD5E1',
        fontFamily: '"IBM Plex Mono", monospace',
        fontSize: 14,
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: 'rgba(26, 36, 56, 0.35)' },
        horzLines: { color: 'rgba(26, 36, 56, 0.42)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: 'rgba(212, 175, 55, 0.45)',
          labelBackgroundColor: '#162033',
        },
        horzLine: {
          color: 'rgba(212, 175, 55, 0.45)',
          labelBackgroundColor: '#162033',
        },
      },
      rightPriceScale: {
        borderColor: '#1A2438',
        autoScale: true,
        minimumWidth: 98,
        scaleMargins: { top: 0.18, bottom: 0.24 },
      },
      localization: {
        locale: 'en-US',
        timeFormatter: formatUsCrosshairTime,
      },
      timeScale: {
        borderColor: '#1A2438',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: RIGHT_OFFSET_BARS,
        barSpacing: 8,
        shiftVisibleRangeOnNewBar: true,
        tickMarkFormatter: formatUsChartTick,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#10B981',
      downColor: '#EF4444',
      borderUpColor: '#10B981',
      borderDownColor: '#EF4444',
      wickUpColor: '#10B981',
      wickDownColor: '#EF4444',
      autoscaleInfoProvider: (original: () => { priceRange: { minValue: number; maxValue: number } } | null) => {
        const res = original();
        const bounds = activeSetupBoundsRef.current;
        if (!res || !bounds) return res;
        return {
          ...res,
          priceRange: {
            minValue: Math.min(res.priceRange.minValue, bounds.min),
            maxValue: Math.max(res.priceRange.maxValue, bounds.max),
          },
        };
      },
    });

    const emaFastSeries = chart.addSeries(LineSeries, {
      color: 'rgba(212, 175, 55, 0.72)',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    const emaSlowSeries = chart.addSeries(LineSeries, {
      color: 'rgba(56, 189, 248, 0.58)',
      lineWidth: 1,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    const markersPlugin = createSeriesMarkers(candleSeries, []);
    const zonePrimitive = new TradeZonePrimitive();
    const countdownPrimitive = new CandleCountdownPrimitive();
    candleSeries.attachPrimitive(zonePrimitive);
    candleSeries.attachPrimitive(countdownPrimitive);

    chartApiRef.current = chart;
    candleSeriesRef.current = candleSeries;
    emaFastSeriesRef.current = emaFastSeries;
    emaSlowSeriesRef.current = emaSlowSeries;
    markersPluginRef.current = markersPlugin;
    tradeZonePrimitiveRef.current = zonePrimitive;
    countdownPrimitiveRef.current = countdownPrimitive;

    const handleCrosshairMove = (
      param: Parameters<Parameters<IChartApi['subscribeCrosshairMove']>[0]>[0]
    ) => {
      if (!param.time) {
        setHoveredBar(null);
        return;
      }
      const data = param.seriesData.get(candleSeries) as
        | { open?: number; high?: number; low?: number; close?: number }
        | undefined;
      if (
        data &&
        typeof data.open === 'number' &&
        typeof data.high === 'number' &&
        typeof data.low === 'number' &&
        typeof data.close === 'number'
      ) {
        setHoveredBar({
          open: data.open,
          high: data.high,
          low: data.low,
          close: data.close,
          time: Number(param.time),
        });
      } else {
        setHoveredBar(null);
      }
    };

    chart.subscribeCrosshairMove(handleCrosshairMove);

    const handleVisibleLogicalRangeChange = (
      range: { from: number; to: number } | null
    ) => {
      if (isProgrammaticRangeRef.current || !range) return;
      const totalBars = candleCountRef.current;
      if (totalBars === 0) return;

      const span = range.to - range.from;
      if (Number.isFinite(span) && span >= 20 && span <= 260) {
        visibleSpanRef.current = span;
      }

      // In Pure Chart broadcast mode keep auto-follow locked; in normal mode pause only if user scrolls left into history
      if (isPureChartModeRef.current) {
        isAutoFollowRef.current = true;
      } else {
        isAutoFollowRef.current = range.to >= totalBars - 3;
      }
    };

    chart
      .timeScale()
      .subscribeVisibleLogicalRangeChange(handleVisibleLogicalRangeChange);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        chart.applyOptions({ width: Math.floor(width), height: Math.floor(height) });
        zonePrimitive.updateAllViews();
        countdownPrimitive.updateAllViews();
      }
    });
    resizeObserver.observe(container);

    const countdownTimer = window.setInterval(() => {
      countdownPrimitive.tick();
    }, 1000);

    return () => {
      window.clearInterval(countdownTimer);
      resizeObserver.disconnect();
      chart.unsubscribeCrosshairMove(handleCrosshairMove);
      chart
        .timeScale()
        .unsubscribeVisibleLogicalRangeChange(handleVisibleLogicalRangeChange);
      candleSeries.detachPrimitive(zonePrimitive);
      candleSeries.detachPrimitive(countdownPrimitive);
      chart.remove();
      chartApiRef.current = null;
      candleSeriesRef.current = null;
      emaFastSeriesRef.current = null;
      emaSlowSeriesRef.current = null;
      markersPluginRef.current = null;
      tradeZonePrimitiveRef.current = null;
      countdownPrimitiveRef.current = null;
      activePriceLinesRef.current = [];
    };
  }, []);

  // Sync live OHLCV candles, EMA lines, historical BUY/SELL & TP markers, and active SL/Entry/TP1-3 zones
  useEffect(() => {
    const candleSeries = candleSeriesRef.current;
    const emaFastSeries = emaFastSeriesRef.current;
    const emaSlowSeries = emaSlowSeriesRef.current;
    const markersPlugin = markersPluginRef.current;
    const zonePrimitive = tradeZonePrimitiveRef.current;
    const chart = chartApiRef.current;

    if (
      !candleSeries ||
      !emaFastSeries ||
      !emaSlowSeries ||
      !markersPlugin ||
      !zonePrimitive ||
      !chart
    ) {
      return;
    }

    if (candles.length === 0) {
      candleSeries.setData([]);
      emaFastSeries.setData([]);
      emaSlowSeries.setData([]);
      markersPlugin.setMarkers([]);
      zonePrimitive.setSetup(null, null);
      for (const line of activePriceLinesRef.current) {
        candleSeries.removePriceLine(line);
      }
      activePriceLinesRef.current = [];
      return;
    }

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    emaFastSeries.setData(
      showEmas
        ? analysis.emaFastSeries.map((pt) => ({
            time: pt.time as UTCTimestamp,
            value: pt.value,
          }))
        : []
    );

    emaSlowSeries.setData(
      showEmas
        ? analysis.emaSlowSeries.map((pt) => ({
            time: pt.time as UTCTimestamp,
            value: pt.value,
          }))
        : []
    );

    // Build chronological on-chart BUY/SELL & measurable TP/SL markers
    const rawMarkers: Array<SeriesMarker<Time> & { sortTime: number }> = [];

    const chronologicalSignals = [...analysis.history].reverse();
    for (const sig of chronologicalSignals) {
      const isBuy = sig.direction === 'BUY';
      rawMarkers.push({
        sortTime: sig.time,
        time: sig.time as UTCTimestamp,
        position: isBuy ? 'belowBar' : 'aboveBar',
        color: isBuy ? '#10B981' : '#EF4444',
        shape: isBuy ? 'arrowUp' : 'arrowDown',
        text: isBuy ? 'BUY' : 'SELL',
        size: 1.3,
      });

      for (const evt of sig.targetEvents) {
        const isSl = evt.label === 'SL';
        rawMarkers.push({
          sortTime: evt.time + 0.1,
          time: evt.time as UTCTimestamp,
          position: isBuy
            ? isSl
              ? 'belowBar'
              : 'aboveBar'
            : isSl
              ? 'aboveBar'
              : 'belowBar',
          color: isSl ? '#F87171' : '#34D399',
          shape: 'circle',
          text: evt.label,
          size: 0.7,
        });
      }
    }

    rawMarkers.sort((a, b) => a.sortTime - b.sortTime);
    markersPlugin.setMarkers(
      rawMarkers.map(({ sortTime: _sortTime, ...marker }) => marker)
    );

    // Update active Trade Levels & Risk/Reward shaded zone
    for (const line of activePriceLinesRef.current) {
      candleSeries.removePriceLine(line);
    }
    activePriceLinesRef.current = [];

    const latestBar = candles[candles.length - 1] ?? null;
    const latestTime = latestBar?.time ?? null;
    const intervalSeconds =
      MTF_INTERVALS.find((m) => m.interval === interval)?.seconds ?? 900;

    if (analysis.activeSetup) {
      const { levels } = analysis.activeSetup;
      activeSetupBoundsRef.current = {
        min: Math.min(levels.stopLoss, levels.tp3, levels.entry),
        max: Math.max(levels.stopLoss, levels.tp3, levels.entry),
      };
    } else {
      activeSetupBoundsRef.current = null;
    }

    const activeLevelPrices = analysis.activeSetup
      ? [
          analysis.activeSetup.levels.stopLoss,
          analysis.activeSetup.levels.entry,
          analysis.activeSetup.levels.tp1,
          analysis.activeSetup.levels.tp2,
          analysis.activeSetup.levels.tp3,
        ]
      : [];

    zonePrimitive.setSetup(analysis.activeSetup, latestTime);
    countdownPrimitiveRef.current?.setCandle(
      latestBar
        ? { time: latestBar.time, open: latestBar.open, close: latestBar.close }
        : null,
      intervalSeconds,
      activeLevelPrices
    );

    if (analysis.activeSetup) {
      const { levels } = analysis.activeSetup;
      // Show crisp colored price numbers on the right axis without duplicating canvas tag titles
      const axisLevels: Array<{ price: number; color: string }> = [
        { price: levels.stopLoss, color: '#DC2626' },
        { price: levels.entry, color: '#64748B' },
        { price: levels.tp1, color: '#059669' },
        { price: levels.tp2, color: '#059669' },
        { price: levels.tp3, color: '#047857' },
      ];

      for (const lvl of axisLevels) {
        const created = candleSeries.createPriceLine({
          price: lvl.price,
          color: lvl.color,
          lineVisible: false,
          axisLabelVisible: true,
          title: '',
        });
        activePriceLinesRef.current.push(created);
      }
    }

    const prevCandleCount = candleCountRef.current;
    candleCountRef.current = candles.length;

    const isNewCandle =
      latestTime !== null && latestTime !== lastAnchoredBarTimeRef.current;
    const shouldAnchorLiveEdge =
      candles.length > 10 &&
      (!hasFittedInitialRangeRef.current ||
        ((isAutoFollowRef.current || isPureChartMode) &&
          (isNewCandle || candles.length !== prevCandleCount)));

    if (shouldAnchorLiveEdge) {
      const span = Math.min(
        Math.max(visibleSpanRef.current, 30),
        Math.max(candles.length + RIGHT_OFFSET_BARS, DEFAULT_VISIBLE_SPAN)
      );
      const rightSpace = Math.max(24, Math.round(span * RIGHT_OFFSET_RATIO));
      const to = candles.length - 1 + rightSpace;
      const from = to - span;

      isProgrammaticRangeRef.current = true;
      chart.timeScale().setVisibleLogicalRange({ from, to });
      chart.priceScale('right').applyOptions({ autoScale: true });
      isProgrammaticRangeRef.current = false;

      hasFittedInitialRangeRef.current = true;
      lastAnchoredBarTimeRef.current = latestTime;
      zonePrimitive.updateAllViews();
      countdownPrimitiveRef.current?.updateAllViews();
    }
  }, [candles, analysis, showEmas, interval, isPureChartMode]);

  // Whenever Pure Chart mode is enabled, re-lock auto-follow and align live edge immediately
  useEffect(() => {
    if (!isPureChartMode) return;
    const chart = chartApiRef.current;
    if (!chart || candles.length <= 10) return;

    isAutoFollowRef.current = true;
    const span = Math.min(
      Math.max(visibleSpanRef.current, 30),
      Math.max(candles.length + RIGHT_OFFSET_BARS, DEFAULT_VISIBLE_SPAN)
    );
    const rightSpace = Math.max(24, Math.round(span * RIGHT_OFFSET_RATIO));
    const to = candles.length - 1 + rightSpace;
    const from = to - span;

    isProgrammaticRangeRef.current = true;
    chart.timeScale().setVisibleLogicalRange({ from, to });
    chart.priceScale('right').applyOptions({ autoScale: true });
    isProgrammaticRangeRef.current = false;
    lastAnchoredBarTimeRef.current = candles[candles.length - 1]?.time ?? null;
  }, [isPureChartMode, candles.length]);

  const latestCandle = candles[candles.length - 1] ?? null;
  const prevCandle = candles.length >= 2 ? candles[candles.length - 2] : null;
  const activeReadout = hoveredBar ?? latestCandle;
  const delta =
    latestCandle && prevCandle ? latestCandle.close - prevCandle.close : null;
  const deltaPct =
    delta !== null && prevCandle && prevCandle.close !== 0
      ? (delta / prevCandle.close) * 100
      : null;

  const isUnavailable = !isLoading && (Boolean(error) || candles.length === 0);

  const usTzShortLabel = useMemo(() => getCurrentUsTzShortLabel(), []);

  const recapSummary = useMemo(() => {
    const windowCfg = getRecapWindowConfig(interval);
    const referenceSec = latestCandle ? latestCandle.time : Math.floor(Date.now() / 1000);
    const cutoffSec = referenceSec - windowCfg.windowSeconds;

    // Verify actual candle coverage (e.g., if a fallback exchange capped bars) so the label is always truthful
    const warmupOffset = Math.min(52, Math.max(0, candles.length - 1));
    const earliestEvalSec = candles[warmupOffset]?.time ?? referenceSec;
    const actualCoveredSec = Math.max(0, referenceSec - earliestEvalSec);
    let windowLabel = windowCfg.label;
    if (windowCfg.windowSeconds === 86400 && actualCoveredSec > 0 && actualCoveredSec < 22 * 3600) {
      windowLabel = `LAST ${Math.max(1, Math.round(actualCoveredSec / 3600))}H`;
    }

    // Use live deterministic analysis.history directly so counts match on-chart markers 1-to-1 on every timeframe
    const inWindow = analysis.history.filter((sig) => sig.time >= cutoffSec);

    let tpWins = 0;
    let tp1 = 0;
    let tp2 = 0;
    let tp3 = 0;
    let slLosses = 0;
    let liveOpen = 0;
    let winStreak = 0;
    let streakBroken = false;

    for (const sig of inWindow) {
      const hitTp1 =
        sig.highestTargetHit === 'TP1' ||
        sig.highestTargetHit === 'TP2' ||
        sig.highestTargetHit === 'TP3';
      const hitTp2 = sig.highestTargetHit === 'TP2' || sig.highestTargetHit === 'TP3';
      const hitTp3 = sig.highestTargetHit === 'TP3';
      const isSl = sig.status === 'SL_HIT';
      const isOpen = sig.status === 'ACTIVE';

      if (hitTp1) {
        tpWins += 1;
        tp1 += 1;
      }
      if (hitTp2) tp2 += 1;
      if (hitTp3) tp3 += 1;
      if (isSl) slLosses += 1;
      if (isOpen) liveOpen += 1;

      if (!streakBroken) {
        if (hitTp1) {
          winStreak += 1;
        } else if (isSl) {
          streakBroken = true;
        }
      }
    }

    const resolved = tpWins + slLosses;
    const rawRate = resolved > 0 ? (tpWins / resolved) * 100 : null;
    const winRatePct = rawRate !== null ? Math.round(rawRate * 10) / 10 : null;
    const winRateLabel =
      winRatePct === null
        ? '--'
        : Number.isInteger(winRatePct)
          ? `${winRatePct}%`
          : `${winRatePct.toFixed(1)}%`;

    return {
      windowLabel,
      resolved,
      liveOpen,
      tpWins,
      slLosses,
      tp1,
      tp2,
      tp3,
      winRatePct,
      winRateLabel,
      winStreak,
    };
  }, [analysis.history, candles, interval, latestCandle]);

  const handleResetView = () => {
    const chart = chartApiRef.current;
    if (!chart || candles.length === 0) return;
    isAutoFollowRef.current = true;
    visibleSpanRef.current = DEFAULT_VISIBLE_SPAN;
    const span = Math.min(DEFAULT_VISIBLE_SPAN, candles.length + RIGHT_OFFSET_BARS);
    const rightSpace = Math.max(24, Math.round(span * RIGHT_OFFSET_RATIO));
    const to = candles.length - 1 + rightSpace;
    const from = to - span;

    isProgrammaticRangeRef.current = true;
    chart.timeScale().setVisibleLogicalRange({ from, to });
    chart.priceScale('right').applyOptions({ autoScale: true });
    isProgrammaticRangeRef.current = false;
    lastAnchoredBarTimeRef.current = candles[candles.length - 1]?.time ?? null;
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#06090F]">
      {/* Lightweight Charts Canvas Host */}
      <div
        ref={chartContainerRef}
        className="h-full w-full"
        aria-label={`Interactive algorithmic technical analysis chart for ${marketLabel}`}
      />

      {/* Pure Chart Broadcast Mode: Large High-Contrast Top-Left Last 24H Win Rate, Total TP/SL & Targets Breakdown */}
      {!isUnavailable && isPureChartMode && showRecapCard && candles.length > 0 && (
        <div
          aria-label={`${recapSummary.windowLabel} win rate and signal results for ${symbol}`}
          className="pointer-events-none absolute top-4 left-4 z-20 w-[520px] max-w-[calc(100vw-24px)] overflow-hidden rounded-[6px] border border-[#243759] bg-[#080F1E]/92 shadow-[0_12px_36px_rgba(0,0,0,0.62)] backdrop-blur-sm"
        >
          {/* Header: Symbol, TF, Rolling Window, Streak & Closed Trade Count */}
          <div className="flex items-center justify-between border-b border-[#1D2B44] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <span className="font-display text-[17px] font-extrabold tracking-wide text-[#F8FAFC]">
                {marketLabel.toUpperCase() === 'GOLD' ||
                marketLabel.toUpperCase() === 'OIL' ||
                marketLabel.toUpperCase() === 'SILVER'
                  ? `${marketLabel.toUpperCase()} (${symbol})`
                  : symbol}
              </span>
              <span className="font-mono text-[14px] font-bold text-[#D4AF37]">
                {interval.toUpperCase()}
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="font-display text-[14px] font-extrabold tracking-[0.12em] text-[#E8CA68] uppercase">
                {recapSummary.windowLabel}
              </span>
            </div>
            <div className="flex items-center gap-3 font-mono text-[13px] tabular-nums">
              {recapSummary.winStreak >= 2 && (
                <span className="font-bold text-emerald-400">
                  {recapSummary.winStreak}W STREAK
                </span>
              )}
              <span className="font-semibold text-slate-300">
                {recapSummary.resolved} CLOSED
              </span>
            </div>
          </div>

          {/* Primary 3-Column Scorecard: exact WIN RATE = TP WINS / (TP WINS + SL LOSS) */}
          <div className="grid grid-cols-3 divide-x divide-[#1D2B44]">
            <div className="flex flex-col items-center bg-[#0C172D]/80 px-3 py-3.5">
              <span className="font-mono text-[12px] font-bold tracking-[0.10em] text-[#E8CA68] uppercase">
                WIN RATE
              </span>
              <span
                className={`mt-1.5 font-mono text-[38px] leading-none font-extrabold tabular-nums ${
                  recapSummary.winRatePct === null
                    ? 'text-slate-400'
                    : recapSummary.winRatePct >= 50
                      ? 'text-emerald-300'
                      : recapSummary.winRatePct >= 40
                        ? 'text-[#E8CA68]'
                        : 'text-red-400'
                }`}
              >
                {recapSummary.winRateLabel}
              </span>
            </div>

            <div className="flex flex-col items-center px-3 py-3.5">
              <span className="font-mono text-[12px] font-bold tracking-[0.10em] text-emerald-400 uppercase">
                TP WINS
              </span>
              <span className="mt-1.5 font-mono text-[38px] leading-none font-extrabold text-emerald-400 tabular-nums">
                {recapSummary.tpWins}
              </span>
            </div>

            <div className="flex flex-col items-center px-3 py-3.5">
              <span className="font-mono text-[12px] font-bold tracking-[0.10em] text-red-400 uppercase">
                SL LOSS
              </span>
              <span className="mt-1.5 font-mono text-[38px] leading-none font-extrabold text-red-400 tabular-nums">
                {recapSummary.slLosses}
              </span>
            </div>
          </div>

          {/* Secondary Targets Breakdown (clearly separated from Win Rate denominator) */}
          <div className="flex items-center justify-between border-t border-[#1D2B44] bg-[#060C18]/80 px-4 py-2 font-mono text-[13px] tabular-nums">
            <span className="font-semibold tracking-wider text-slate-400 uppercase">
              Targets Hit
            </span>
            <div className="flex items-center gap-4">
              <span className="text-slate-300">
                TP1 <strong className="text-[15px] font-bold text-emerald-400">{recapSummary.tp1}</strong>
              </span>
              <span className="text-slate-300">
                TP2 <strong className="text-[15px] font-bold text-emerald-400">{recapSummary.tp2}</strong>
              </span>
              <span className="text-slate-300">
                TP3 <strong className="text-[15px] font-bold text-emerald-300">{recapSummary.tp3}</strong>
              </span>
            </div>
          </div>

          {/* Crisp 4px visual Win/SL ratio bar */}
          {recapSummary.winRatePct !== null && (
            <svg
              viewBox="0 0 100 4"
              preserveAspectRatio="none"
              className="block h-[4px] w-full"
              aria-hidden="true"
            >
              <rect x="0" y="0" width="100" height="4" fill="#EF4444" fillOpacity="0.7" />
              <rect
                x="0"
                y="0"
                width={recapSummary.winRatePct}
                height="4"
                fill="#10B981"
              />
            </svg>
          )}
        </div>
      )}

      {/* Subtle US Eastern Timezone tag aligned with the bottom axis */}
      {!isUnavailable && candles.length > 0 && (
        <div
          aria-label={`Chart time zone: New York ${usTzShortLabel}`}
          className="pointer-events-none absolute right-2 bottom-[6px] z-20 rounded-[2px] bg-[#06090F]/95 px-2 py-0.5 font-mono text-[11.5px] font-bold tracking-wider text-slate-300"
        >
          NY · {usTzShortLabel}
        </div>
      )}

      {/* Minimal Top-Left On-Chart Symbol & Price Readout (hidden in Pure Chart Mode) */}
      {!isUnavailable && !isPureChartMode && (
        <div className="pointer-events-none absolute top-3 left-4 z-10 flex flex-col gap-1">
          <div className="pointer-events-auto flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="font-display text-sm font-extrabold tracking-wide text-[#F8FAFC]">
              {symbol}
            </span>
            <span className="font-mono text-xs font-semibold text-[#D4AF37]">
              {interval.toUpperCase()}
            </span>
            <span aria-hidden="true" className="text-slate-600">
              ·
            </span>
            <span className="text-slate-400 font-medium">{analysis.strategyName}</span>

            <div className="ml-1 flex items-center gap-1 opacity-75 hover:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={() => setShowEmas((prev) => !prev)}
                aria-pressed={showEmas}
                title="Toggle EMA 9 / EMA 21 overlay lines"
                className={`inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                  showEmas
                    ? 'border-[#D4AF37]/50 bg-[#0D1526]/90 text-[#E8CA68]'
                    : 'border-[#1A2438] bg-[#0A101D]/80 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="h-2.5 w-2.5" aria-hidden="true" />
                <span>EMA</span>
              </button>
              <button
                type="button"
                onClick={handleResetView}
                title="Reset chart zoom to latest candles"
                className="inline-flex items-center gap-1 rounded-[2px] border border-[#1A2438] bg-[#0A101D]/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 transition-colors hover:border-slate-600 hover:text-white"
              >
                <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Live Price & OHLC Tabular Readout */}
          {activeReadout && (
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 font-mono text-[11px] tabular-nums">
              <span className="text-base font-semibold text-[#F8FAFC]">
                ${formatPrice(latestCandle?.close)}
              </span>
              {delta !== null && deltaPct !== null && (
                <span
                  className={`text-xs font-medium ${
                    delta >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {delta >= 0 ? '+' : ''}
                  {formatPrice(delta)} ({deltaPct >= 0 ? '+' : ''}
                  {deltaPct.toFixed(2)}%)
                </span>
              )}
              <span className="hidden md:inline text-slate-400">
                O <span className="text-slate-200">{formatPrice(activeReadout.open)}</span>
              </span>
              <span className="hidden md:inline text-slate-400">
                H <span className="text-emerald-400">{formatPrice(activeReadout.high)}</span>
              </span>
              <span className="hidden md:inline text-slate-400">
                L <span className="text-red-400">{formatPrice(activeReadout.low)}</span>
              </span>
              <span className="hidden md:inline text-slate-400">
                C <span className="text-slate-200">{formatPrice(activeReadout.close)}</span>
              </span>
            </div>
          )}
        </div>
      )}

      {/* Bottom-Left Transparency Notice (hidden in Pure Chart Mode) */}
      {!isPureChartMode && (
        <div className="pointer-events-none absolute bottom-9 left-4 z-10 hidden sm:block">
          <p className="font-sans text-[10.5px] text-slate-500">
            Algorithmic technical-analysis output · Educational content only — not financial
            advice or guaranteed predictions.
          </p>
        </div>
      )}

      {/* Optional Floating 10-Timeframe Trend Matrix HUD (hidden by default & in Pure Chart Mode) */}
      {showMtfHud && !isPureChartMode && (
        <MtfTrendHud
          strategyName={analysis.strategyName}
          activeInterval={interval}
          currentSignal={analysis.currentSignal}
          currentTrend={analysis.currentTrend}
          isDataUnavailable={isUnavailable}
          trends={mtfTrends}
          isLoadingMtf={isLoadingMtf}
          onSelectInterval={onSelectInterval}
        />
      )}

      {/* Loading Veil */}
      {isLoading && candles.length === 0 && (
        <div
          className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#06090F]/92"
          aria-live="polite"
        >
          <div className="flex items-center gap-3 text-sm font-medium text-slate-200">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#D4AF37]/30 border-t-[#D4AF37]" />
            <span>Loading live {symbol} OHLCV & calculating signals</span>
            <span className="font-mono text-xs text-[#D4AF37]">{interval}</span>
          </div>
        </div>
      )}

      {/* Honest SIGNAL UNAVAILABLE state if live OHLCV feeds fail */}
      {isUnavailable && (
        <div
          className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#06090F] px-6 text-center"
          role="alert"
        >
          <AlertTriangle className="mb-3 h-7 w-7 text-[#D4AF37]" aria-hidden="true" />
          <div className="font-display text-sm font-extrabold tracking-[0.16em] text-red-400 uppercase">
            SIGNAL UNAVAILABLE
          </div>
          <h2 className="mt-1 font-display text-lg font-bold text-slate-100">
            Live Market OHLCV Feed Unreachable
          </h2>
          <p className="mt-1.5 max-w-md text-xs text-slate-400">
            {error ??
              `Unable to retrieve live OHLCV candles for ${symbol} (${interval}). Algorithmic signals are suspended rather than displaying fabricated prices.`}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-5 inline-flex items-center gap-2 rounded-[3px] border border-[#D4AF37]/60 bg-[#0D1526] px-4 py-2 text-xs font-semibold text-[#F8FAFC] transition-colors hover:border-[#D4AF37] hover:bg-[#131F36] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37]"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
            <span>Retry Live OHLCV Feed</span>
          </button>
        </div>
      )}
    </div>
  );
}
