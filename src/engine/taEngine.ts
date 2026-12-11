import type { MtfInterval, OhlcvCandle } from '../services/ohlcvService';

export type SignalDirection = 'BUY' | 'SELL' | 'NEUTRAL';
export type TrendBias = 'BULLISH' | 'BEARISH' | 'NEUTRAL' | 'UNAVAILABLE';

export type SignalOutcomeStatus =
  | 'ACTIVE'
  | 'TP1_HIT'
  | 'TP2_HIT'
  | 'TP3_HIT'
  | 'SL_HIT'
  | 'REVERSED';

export interface StrategyConfig {
  strategyName: string;
  emaFastPeriod: number;
  emaSlowPeriod: number;
  emaTrendPeriod: number;
  rsiPeriod: number;
  rsiBullMin: number;
  rsiOverbought: number;
  rsiBearMax: number;
  rsiOversold: number;
  macdFastPeriod: number;
  macdSlowPeriod: number;
  macdSignalPeriod: number;
  atrPeriod: number;
  slAtrMult: number;
  tp1AtrMult: number;
  tp2AtrMult: number;
  tp3AtrMult: number;
  /** When true, only finalized closed candles trigger signals (prevents repainting) */
  confirmOnClose: boolean;
}

export const DEFAULT_STRATEGY_CONFIG: StrategyConfig = {
  strategyName: 'Pulse EMA-MACD-ATR',
  emaFastPeriod: 9,
  emaSlowPeriod: 21,
  emaTrendPeriod: 50,
  rsiPeriod: 14,
  rsiBullMin: 50,
  rsiOverbought: 74,
  rsiBearMax: 50,
  rsiOversold: 26,
  macdFastPeriod: 12,
  macdSlowPeriod: 26,
  macdSignalPeriod: 9,
  atrPeriod: 14,
  slAtrMult: 1.5,
  tp1AtrMult: 1.5,
  tp2AtrMult: 2.5,
  tp3AtrMult: 4.0,
  confirmOnClose: true,
};

export interface TradeLevels {
  entry: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  atrAtSignal: number;
  riskAmount: number;
  rrTp1: number;
  rrTp2: number;
  rrTp3: number;
}

export interface TargetHitEvent {
  label: 'TP1' | 'TP2' | 'TP3' | 'SL';
  time: number;
  price: number;
}

export interface TradingSignalRecord {
  id: string;
  direction: 'BUY' | 'SELL';
  timeframe: MtfInterval;
  time: number;
  candleIndex: number;
  levels: TradeLevels;
  status: SignalOutcomeStatus;
  highestTargetHit: 'NONE' | 'TP1' | 'TP2' | 'TP3';
  targetEvents: TargetHitEvent[];
  invalidationTime: number | null;
  reason: string;
  indicatorsAtSignal: {
    emaFast: number;
    emaSlow: number;
    emaTrend: number;
    rsi: number;
    macdHistogram: number;
    atr: number;
  };
}

export interface IndicatorSnapshot {
  emaFast: number | null;
  emaSlow: number | null;
  emaTrend: number | null;
  rsi: number | null;
  macdLine: number | null;
  macdSignal: number | null;
  macdHistogram: number | null;
  atr: number | null;
  close: number | null;
}

export interface TechnicalAnalysisResult {
  strategyName: string;
  timeframe: MtfInterval;
  confirmOnClose: boolean;
  currentSignal: SignalDirection;
  currentTrend: TrendBias;
  activeSetup: TradingSignalRecord | null;
  history: TradingSignalRecord[];
  indicators: IndicatorSnapshot;
  emaFastSeries: Array<{ time: number; value: number }>;
  emaSlowSeries: Array<{ time: number; value: number }>;
  explanation: string;
  evaluatedCandleTime: number | null;
}

export interface MtfTrendItem {
  interval: MtfInterval;
  label: string;
  trend: TrendBias;
  rsi: number | null;
  emaSpreadPct: number | null;
  close: number | null;
}

function computeEma(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(values.length).fill(null);
  if (period < 1 || values.length < period) return out;

  let sum = 0;
  for (let i = 0; i < period; i += 1) {
    sum += values[i];
  }
  let prev = sum / period;
  out[period - 1] = prev;

  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i += 1) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function computeRsi(closes: number[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(closes.length).fill(null);
  if (period < 1 || closes.length <= period) return out;

  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i <= period; i += 1) {
    const change = closes[i] - closes[i - 1];
    if (change > 0) avgGain += change;
    else avgLoss += Math.abs(change);
  }
  avgGain /= period;
  avgLoss /= period;

  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i += 1) {
    const change = closes[i] - closes[i - 1];
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? Math.abs(change) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

function computeMacd(
  closes: number[],
  fastPeriod: number,
  slowPeriod: number,
  signalPeriod: number
): {
  macdLine: Array<number | null>;
  signalLine: Array<number | null>;
  histogram: Array<number | null>;
} {
  const fast = computeEma(closes, fastPeriod);
  const slow = computeEma(closes, slowPeriod);
  const macdLine: Array<number | null> = closes.map((_, i) =>
    fast[i] !== null && slow[i] !== null ? fast[i]! - slow[i]! : null
  );

  const signalLine: Array<number | null> = new Array(closes.length).fill(null);
  const histogram: Array<number | null> = new Array(closes.length).fill(null);

  const validMacdIndices: number[] = [];
  const validMacdValues: number[] = [];
  for (let i = 0; i < macdLine.length; i += 1) {
    if (macdLine[i] !== null) {
      validMacdIndices.push(i);
      validMacdValues.push(macdLine[i]!);
    }
  }

  const rawSignal = computeEma(validMacdValues, signalPeriod);
  for (let j = 0; j < validMacdIndices.length; j += 1) {
    const idx = validMacdIndices[j];
    const sig = rawSignal[j];
    if (sig !== null && macdLine[idx] !== null) {
      signalLine[idx] = sig;
      histogram[idx] = macdLine[idx]! - sig;
    }
  }

  return { macdLine, signalLine, histogram };
}

function computeAtr(candles: OhlcvCandle[], period: number): Array<number | null> {
  const out: Array<number | null> = new Array(candles.length).fill(null);
  if (period < 1 || candles.length <= period) return out;

  const trueRanges: number[] = new Array(candles.length).fill(0);
  trueRanges[0] = candles[0].high - candles[0].low;

  for (let i = 1; i < candles.length; i += 1) {
    const h = candles[i].high;
    const l = candles[i].low;
    const prevClose = candles[i - 1].close;
    trueRanges[i] = Math.max(h - l, Math.abs(h - prevClose), Math.abs(l - prevClose));
  }

  let sum = 0;
  for (let i = 1; i <= period; i += 1) {
    sum += trueRanges[i];
  }
  let atr = sum / period;
  out[period] = atr;

  for (let i = period + 1; i < candles.length; i += 1) {
    atr = (atr * (period - 1) + trueRanges[i]) / period;
    out[i] = atr;
  }
  return out;
}

function roundPrice(value: number): number {
  if (value >= 1000) return Number(value.toFixed(2));
  if (value >= 10) return Number(value.toFixed(3));
  return Number(value.toFixed(4));
}

function buildTradeLevels(
  direction: 'BUY' | 'SELL',
  entry: number,
  atr: number,
  config: StrategyConfig
): TradeLevels {
  const riskAmount = Math.max(atr * config.slAtrMult, entry * 0.0005);
  const isBuy = direction === 'BUY';

  const stopLoss = isBuy ? entry - riskAmount : entry + riskAmount;
  const tp1 = isBuy
    ? entry + atr * config.tp1AtrMult
    : entry - atr * config.tp1AtrMult;
  const tp2 = isBuy
    ? entry + atr * config.tp2AtrMult
    : entry - atr * config.tp2AtrMult;
  const tp3 = isBuy
    ? entry + atr * config.tp3AtrMult
    : entry - atr * config.tp3AtrMult;

  const rrTp1 = Number((Math.abs(tp1 - entry) / riskAmount).toFixed(2));
  const rrTp2 = Number((Math.abs(tp2 - entry) / riskAmount).toFixed(2));
  const rrTp3 = Number((Math.abs(tp3 - entry) / riskAmount).toFixed(2));

  return {
    entry: roundPrice(entry),
    stopLoss: roundPrice(stopLoss),
    tp1: roundPrice(tp1),
    tp2: roundPrice(tp2),
    tp3: roundPrice(tp3),
    atrAtSignal: roundPrice(atr),
    riskAmount: roundPrice(riskAmount),
    rrTp1,
    rrTp2,
    rrTp3,
  };
}

function classifyTrend(
  close: number | null,
  emaFast: number | null,
  emaSlow: number | null,
  emaTrend: number | null,
  rsi: number | null,
  macdHist: number | null
): TrendBias {
  if (
    close === null ||
    emaFast === null ||
    emaSlow === null ||
    rsi === null ||
    macdHist === null
  ) {
    return 'NEUTRAL';
  }

  let score = 0;
  score += emaFast > emaSlow ? 1 : -1;
  if (emaTrend !== null) {
    score += close > emaTrend ? 1 : -1;
  }
  score += macdHist > 0 ? 1 : macdHist < 0 ? -1 : 0;
  if (rsi >= 52) score += 1;
  else if (rsi <= 48) score -= 1;

  if (score >= 2) return 'BULLISH';
  if (score <= -2) return 'BEARISH';
  return 'NEUTRAL';
}

/**
 * Evaluates a single timeframe's candles for the compact Multi-Timeframe Trend Panel.
 */
export function evaluateTimeframeTrend(
  candles: OhlcvCandle[],
  interval: MtfInterval,
  label: string,
  config: StrategyConfig = DEFAULT_STRATEGY_CONFIG
): MtfTrendItem {
  if (candles.length < Math.max(config.emaTrendPeriod, config.macdSlowPeriod + config.macdSignalPeriod) + 2) {
    return {
      interval,
      label,
      trend: 'UNAVAILABLE',
      rsi: null,
      emaSpreadPct: null,
      close: null,
    };
  }

  // Prefer the last closed candle for non-repainting trend readout
  const lastIdx =
    config.confirmOnClose && candles.length >= 2 && !candles[candles.length - 1].isClosed
      ? candles.length - 2
      : candles.length - 1;

  const closes = candles.map((c) => c.close);
  const emaFast = computeEma(closes, config.emaFastPeriod);
  const emaSlow = computeEma(closes, config.emaSlowPeriod);
  const emaTrend = computeEma(closes, config.emaTrendPeriod);
  const rsi = computeRsi(closes, config.rsiPeriod);
  const { histogram } = computeMacd(
    closes,
    config.macdFastPeriod,
    config.macdSlowPeriod,
    config.macdSignalPeriod
  );

  const ef = emaFast[lastIdx];
  const es = emaSlow[lastIdx];
  const et = emaTrend[lastIdx];
  const r = rsi[lastIdx];
  const mh = histogram[lastIdx];
  const close = closes[lastIdx];

  const trend = classifyTrend(close, ef, es, et, r, mh);
  const emaSpreadPct =
    ef !== null && es !== null && es !== 0 ? Number((((ef - es) / es) * 100).toFixed(3)) : null;

  return {
    interval,
    label,
    trend,
    rsi: r !== null ? Number(r.toFixed(1)) : null,
    emaSpreadPct,
    close: roundPrice(close),
  };
}

/**
 * Full deterministic technical-analysis engine:
 * Computes EMA crossovers, RSI momentum bounds, MACD histogram confirmation, and ATR levels.
 * Walks candles chronologically without look-ahead bias so historical markers match live rules.
 */
export function runTechnicalAnalysis(
  candles: OhlcvCandle[],
  timeframe: MtfInterval,
  config: StrategyConfig = DEFAULT_STRATEGY_CONFIG
): TechnicalAnalysisResult {
  const minRequired =
    Math.max(
      config.emaTrendPeriod,
      config.macdSlowPeriod + config.macdSignalPeriod,
      config.atrPeriod + 1,
      config.rsiPeriod + 1
    ) + 2;

  if (candles.length < minRequired) {
    return {
      strategyName: config.strategyName,
      timeframe,
      confirmOnClose: config.confirmOnClose,
      currentSignal: 'NEUTRAL',
      currentTrend: 'UNAVAILABLE',
      activeSetup: null,
      history: [],
      indicators: {
        emaFast: null,
        emaSlow: null,
        emaTrend: null,
        rsi: null,
        macdLine: null,
        macdSignal: null,
        macdHistogram: null,
        atr: null,
        close: candles[candles.length - 1]?.close ?? null,
      },
      emaFastSeries: [],
      emaSlowSeries: [],
      explanation: `Insufficient OHLCV candles (${candles.length}/${minRequired}) to compute confirmed indicators.`,
      evaluatedCandleTime: null,
    };
  }

  const closes = candles.map((c) => c.close);
  const emaFast = computeEma(closes, config.emaFastPeriod);
  const emaSlow = computeEma(closes, config.emaSlowPeriod);
  const emaTrend = computeEma(closes, config.emaTrendPeriod);
  const rsi = computeRsi(closes, config.rsiPeriod);
  const { macdLine, signalLine, histogram } = computeMacd(
    closes,
    config.macdFastPeriod,
    config.macdSlowPeriod,
    config.macdSignalPeriod
  );
  const atr = computeAtr(candles, config.atrPeriod);

  // Stop signal evaluation at the last CLOSED candle when confirmOnClose is enabled (zero repainting)
  const lastSignalEvalIdx =
    config.confirmOnClose && !candles[candles.length - 1].isClosed
      ? candles.length - 2
      : candles.length - 1;

  const history: TradingSignalRecord[] = [];
  let openSignal: TradingSignalRecord | null = null;
  const COOLDOWN_BARS = 3;

  for (let i = minRequired - 1; i < candles.length; i += 1) {
    const bar = candles[i];

    // 1. Evaluate outcome on any currently active signal using real candle high/low
    if (openSignal && i > openSignal.candleIndex) {
      const { levels, direction } = openSignal;
      const isBuy = direction === 'BUY';

      const slHit = isBuy ? bar.low <= levels.stopLoss : bar.high >= levels.stopLoss;
      const tp1Hit = isBuy ? bar.high >= levels.tp1 : bar.low <= levels.tp1;
      const tp2Hit = isBuy ? bar.high >= levels.tp2 : bar.low <= levels.tp2;
      const tp3Hit = isBuy ? bar.high >= levels.tp3 : bar.low <= levels.tp3;

      // Conservative ordering: if SL is hit on the same candle before any TP was previously reached, mark SL first
      if (slHit && openSignal.highestTargetHit === 'NONE') {
        openSignal.status = 'SL_HIT';
        openSignal.invalidationTime = bar.time;
        openSignal.targetEvents.push({
          label: 'SL',
          time: bar.time,
          price: levels.stopLoss,
        });
        openSignal = null;
      } else {
        if (tp1Hit && openSignal.highestTargetHit === 'NONE') {
          openSignal.highestTargetHit = 'TP1';
          openSignal.status = 'TP1_HIT';
          openSignal.targetEvents.push({
            label: 'TP1',
            time: bar.time,
            price: levels.tp1,
          });
        }
        if (tp2Hit && (openSignal.highestTargetHit === 'NONE' || openSignal.highestTargetHit === 'TP1')) {
          openSignal.highestTargetHit = 'TP2';
          openSignal.status = 'TP2_HIT';
          openSignal.targetEvents.push({
            label: 'TP2',
            time: bar.time,
            price: levels.tp2,
          });
        }
        if (tp3Hit) {
          openSignal.highestTargetHit = 'TP3';
          openSignal.status = 'TP3_HIT';
          openSignal.invalidationTime = bar.time;
          openSignal.targetEvents.push({
            label: 'TP3',
            time: bar.time,
            price: levels.tp3,
          });
          openSignal = null;
        } else if (slHit) {
          // SL hit after TP1/TP2 had already been reached — trade lifecycle closes
          openSignal.invalidationTime = bar.time;
          openSignal.targetEvents.push({
            label: 'SL',
            time: bar.time,
            price: levels.stopLoss,
          });
          openSignal = null;
        }
      }
    }

    // 2. Skip signal generation on unclosed live candle when confirmOnClose is enabled
    if (i > lastSignalEvalIdx) continue;

    const ef = emaFast[i];
    const es = emaSlow[i];
    const et = emaTrend[i];
    const efPrev = emaFast[i - 1];
    const esPrev = emaSlow[i - 1];
    const r = rsi[i];
    const h = histogram[i];
    const hPrev = histogram[i - 1];
    const currentAtr = atr[i];

    if (
      ef === null ||
      es === null ||
      et === null ||
      efPrev === null ||
      esPrev === null ||
      r === null ||
      h === null ||
      hPrev === null ||
      currentAtr === null ||
      currentAtr <= 0
    ) {
      continue;
    }

    const emaCrossUp = efPrev <= esPrev && ef > es;
    const emaCrossDown = efPrev >= esPrev && ef < es;
    const macdTurnUp = hPrev <= 0 && h > 0;
    const macdTurnDown = hPrev >= 0 && h < 0;

    const bullishStructure = ef > es && bar.close > et;
    const bearishStructure = ef < es && bar.close < et;

    const buyTrigger =
      (emaCrossUp && h > 0 && r >= config.rsiBullMin && r <= config.rsiOverbought) ||
      (bullishStructure && macdTurnUp && r >= config.rsiBullMin && r <= config.rsiOverbought);

    const sellTrigger =
      (emaCrossDown && h < 0 && r <= config.rsiBearMax && r >= config.rsiOversold) ||
      (bearishStructure && macdTurnDown && r <= config.rsiBearMax && r >= config.rsiOversold);

    const lastSignal = history[history.length - 1];
    const barsSinceLast = lastSignal ? i - lastSignal.candleIndex : Number.POSITIVE_INFINITY;

    let newDirection: 'BUY' | 'SELL' | null = null;
    let triggerDescription = '';

    if (buyTrigger && (!openSignal || openSignal.direction !== 'BUY') && barsSinceLast >= COOLDOWN_BARS) {
      newDirection = 'BUY';
      triggerDescription = emaCrossUp
        ? `EMA(${config.emaFastPeriod}) crossed above EMA(${config.emaSlowPeriod}) with positive MACD histogram (+${h.toFixed(2)}) and RSI(${config.rsiPeriod}) at ${r.toFixed(1)}.`
        : `Bullish trend continuation above EMA(${config.emaTrendPeriod}) as MACD histogram turned positive (+${h.toFixed(2)}) with RSI(${config.rsiPeriod}) at ${r.toFixed(1)}.`;
    } else if (
      sellTrigger &&
      (!openSignal || openSignal.direction !== 'SELL') &&
      barsSinceLast >= COOLDOWN_BARS
    ) {
      newDirection = 'SELL';
      triggerDescription = emaCrossDown
        ? `EMA(${config.emaFastPeriod}) crossed below EMA(${config.emaSlowPeriod}) with negative MACD histogram (${h.toFixed(2)}) and RSI(${config.rsiPeriod}) at ${r.toFixed(1)}.`
        : `Bearish trend continuation below EMA(${config.emaTrendPeriod}) as MACD histogram turned negative (${h.toFixed(2)}) with RSI(${config.rsiPeriod}) at ${r.toFixed(1)}.`;
    }

    if (newDirection) {
      // If an opposite open setup existed, mark it reversed cleanly
      if (openSignal && openSignal.direction !== newDirection) {
        if (openSignal.status === 'ACTIVE') {
          openSignal.status = 'REVERSED';
        }
        openSignal.invalidationTime = bar.time;
      }

      const levels = buildTradeLevels(newDirection, bar.close, currentAtr, config);
      const record: TradingSignalRecord = {
        id: `${timeframe}-${newDirection}-${bar.time}`,
        direction: newDirection,
        timeframe,
        time: bar.time,
        candleIndex: i,
        levels,
        status: 'ACTIVE',
        highestTargetHit: 'NONE',
        targetEvents: [],
        invalidationTime: null,
        reason: `${triggerDescription} ATR(${config.atrPeriod}) = ${roundPrice(currentAtr)} used for SL/TP projection.`,
        indicatorsAtSignal: {
          emaFast: roundPrice(ef),
          emaSlow: roundPrice(es),
          emaTrend: roundPrice(et),
          rsi: Number(r.toFixed(1)),
          macdHistogram: Number(h.toFixed(2)),
          atr: roundPrice(currentAtr),
        },
      };

      history.push(record);
      openSignal = record;
    }
  }

  const evalIdx = lastSignalEvalIdx;
  const currentIndicators: IndicatorSnapshot = {
    emaFast: emaFast[evalIdx] !== null ? roundPrice(emaFast[evalIdx]!) : null,
    emaSlow: emaSlow[evalIdx] !== null ? roundPrice(emaSlow[evalIdx]!) : null,
    emaTrend: emaTrend[evalIdx] !== null ? roundPrice(emaTrend[evalIdx]!) : null,
    rsi: rsi[evalIdx] !== null ? Number(rsi[evalIdx]!.toFixed(1)) : null,
    macdLine: macdLine[evalIdx] !== null ? Number(macdLine[evalIdx]!.toFixed(2)) : null,
    macdSignal: signalLine[evalIdx] !== null ? Number(signalLine[evalIdx]!.toFixed(2)) : null,
    macdHistogram: histogram[evalIdx] !== null ? Number(histogram[evalIdx]!.toFixed(2)) : null,
    atr: atr[evalIdx] !== null ? roundPrice(atr[evalIdx]!) : null,
    close: roundPrice(candles[candles.length - 1].close),
  };

  const currentTrend = classifyTrend(
    candles[evalIdx].close,
    emaFast[evalIdx],
    emaSlow[evalIdx],
    emaTrend[evalIdx],
    rsi[evalIdx],
    histogram[evalIdx]
  );

  // An active setup stays live on chart while ACTIVE, TP1_HIT, or TP2_HIT (not yet stopped, TP3 completed, or reversed)
  const activeSetup =
    openSignal &&
    (openSignal.status === 'ACTIVE' ||
      openSignal.status === 'TP1_HIT' ||
      openSignal.status === 'TP2_HIT')
      ? openSignal
      : null;

  const currentSignal: SignalDirection = activeSetup ? activeSetup.direction : 'NEUTRAL';

  let explanation: string;
  if (activeSetup) {
    explanation = activeSetup.reason;
  } else {
    const latestHist = history[history.length - 1];
    if (latestHist && latestHist.status === 'SL_HIT') {
      explanation = `Previous ${latestHist.direction} setup was invalidated at Stop Loss (${latestHist.levels.stopLoss.toLocaleString()}). Awaiting next confirmed EMA/MACD alignment on ${timeframe}.`;
    } else if (latestHist && latestHist.status === 'TP3_HIT') {
      explanation = `Previous ${latestHist.direction} setup completed TP3 (${latestHist.levels.tp3.toLocaleString()}). Awaiting fresh confirmed entry conditions on ${timeframe}.`;
    } else {
      explanation = `No confirmed EMA(${config.emaFastPeriod}/${config.emaSlowPeriod}) + MACD + RSI(${config.rsiPeriod}) setup currently active on ${timeframe}. Current structural bias: ${currentTrend.toLowerCase()}.`;
    }
  }

  const emaFastSeries: Array<{ time: number; value: number }> = [];
  const emaSlowSeries: Array<{ time: number; value: number }> = [];
  for (let i = 0; i < candles.length; i += 1) {
    if (emaFast[i] !== null) {
      emaFastSeries.push({ time: candles[i].time, value: emaFast[i]! });
    }
    if (emaSlow[i] !== null) {
      emaSlowSeries.push({ time: candles[i].time, value: emaSlow[i]! });
    }
  }

  return {
    strategyName: config.strategyName,
    timeframe,
    confirmOnClose: config.confirmOnClose,
    currentSignal,
    currentTrend,
    activeSetup,
    history: [...history].reverse(), // Most recent first for Signal History list
    indicators: currentIndicators,
    emaFastSeries,
    emaSlowSeries,
    explanation,
    evaluatedCandleTime: candles[evalIdx]?.time ?? null,
  };
}
