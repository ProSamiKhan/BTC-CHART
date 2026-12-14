export type MtfInterval =
  | '1m'
  | '3m'
  | '5m'
  | '15m'
  | '30m'
  | '1h'
  | '2h'
  | '4h'
  | '8h'
  | '1d';

export interface OhlcvCandle {
  /** Unix timestamp in seconds (candle open time) */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  /** True once the candle period has finalized */
  isClosed: boolean;
}

export interface OhlcvFetchResult {
  candles: OhlcvCandle[];
  source: 'Binance' | 'OKX' | null;
  error: string | null;
}

export interface MtfIntervalMeta {
  interval: MtfInterval;
  label: string;
  shortLabel: string;
  seconds: number;
  okxBar: string;
  /** When OKX lacks a native bar (e.g. 8h), aggregate from 4h */
  okxAggregateFactor?: number;
}

export const MTF_INTERVALS: MtfIntervalMeta[] = [
  { interval: '1m', label: '1 min', shortLabel: '1m', seconds: 60, okxBar: '1m' },
  { interval: '3m', label: '3 min', shortLabel: '3m', seconds: 180, okxBar: '3m' },
  { interval: '5m', label: '5 min', shortLabel: '5m', seconds: 300, okxBar: '5m' },
  { interval: '15m', label: '15 min', shortLabel: '15m', seconds: 900, okxBar: '15m' },
  { interval: '30m', label: '30 min', shortLabel: '30m', seconds: 1800, okxBar: '30m' },
  { interval: '1h', label: '1H', shortLabel: '1H', seconds: 3600, okxBar: '1H' },
  { interval: '2h', label: '2H', shortLabel: '2H', seconds: 7200, okxBar: '2H' },
  { interval: '4h', label: '4H', shortLabel: '4H', seconds: 14400, okxBar: '4H' },
  {
    interval: '8h',
    label: '8H',
    shortLabel: '8H',
    seconds: 28800,
    okxBar: '4H',
    okxAggregateFactor: 2,
  },
  { interval: '1d', label: 'Daily', shortLabel: '1D', seconds: 86400, okxBar: '1Dutc' },
];

const BINANCE_REST_BASE = 'https://data-api.binance.vision/api/v3/klines';
const BINANCE_FAPI_REST_BASE = 'https://fapi.binance.com/fapi/v1/klines';
const OKX_REST_BASE = 'https://www.okx.com/api/v5/market/candles';
const BINANCE_WS_BASE = 'wss://data-stream.binance.vision/ws';
const BINANCE_FAPI_WS_BASE = 'wss://fstream.binance.com/ws';

const TRADFI_FUTURES_SYMBOLS = new Set(['XAUUSDT', 'XAGUSDT', 'CLUSDT']);

const FETCH_TIMEOUT_MS = 8500;

function isTradFiFuturesSymbol(symbol: string): boolean {
  return TRADFI_FUTURES_SYMBOLS.has(symbol.toUpperCase());
}

function toOkxInstId(binanceSymbol: string): string {
  const upper = binanceSymbol.toUpperCase();
  if (upper === 'XAUUSDT') return 'XAU-USDT-SWAP';
  if (upper === 'XAGUSDT') return 'XAG-USDT-SWAP';
  if (upper.endsWith('USDT')) {
    return `${upper.slice(0, -4)}-USDT`;
  }
  return upper;
}

function getIntervalMeta(interval: MtfInterval): MtfIntervalMeta {
  return MTF_INTERVALS.find((m) => m.interval === interval) ?? MTF_INTERVALS[3];
}

export function getPrimaryFetchLimit(interval: MtfInterval): number {
  switch (interval) {
    case '1m':
      return 1510; // Full 24h (1440) + EMA50/MACD/ATR warmup
    case '3m':
      return 550; // Full 24h (480) + warmup
    case '5m':
      return 360; // Full 24h (288) + warmup
    default:
      return 260;
  }
}

async function fetchBinanceChunk(
  symbol: string,
  interval: MtfInterval,
  limit: number,
  endTimeMs?: number,
  restBase: string = BINANCE_REST_BASE
): Promise<OhlcvCandle[] | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const clampedLimit = Math.min(1000, Math.max(1, limit));
    const endParam = endTimeMs !== undefined ? `&endTime=${Math.floor(endTimeMs)}` : '';
    const url = `${restBase}?symbol=${encodeURIComponent(
      symbol
    )}&interval=${encodeURIComponent(interval)}&limit=${clampedLimit}${endParam}`;
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;

    const rows = (await response.json()) as unknown;
    if (!Array.isArray(rows) || rows.length === 0) return null;

    const nowMs = Date.now();
    const parsed: OhlcvCandle[] = [];

    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 7) continue;
      const openTimeMs = Number(row[0]);
      const open = Number(row[1]);
      const high = Number(row[2]);
      const low = Number(row[3]);
      const close = Number(row[4]);
      const volume = Number(row[5]);
      const closeTimeMs = Number(row[6]);

      if (
        !Number.isFinite(openTimeMs) ||
        !Number.isFinite(open) ||
        !Number.isFinite(high) ||
        !Number.isFinite(low) ||
        !Number.isFinite(close) ||
        !Number.isFinite(volume)
      ) {
        continue;
      }

      parsed.push({
        time: Math.floor(openTimeMs / 1000),
        open,
        high,
        low,
        close,
        volume,
        isClosed: Number.isFinite(closeTimeMs) ? nowMs > closeTimeMs : true,
      });
    }

    return parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchFromBinance(
  symbol: string,
  interval: MtfInterval,
  limit: number,
  restBase: string = BINANCE_REST_BASE
): Promise<OhlcvCandle[] | null> {
  const latestChunk = await fetchBinanceChunk(
    symbol,
    interval,
    Math.min(limit, 1000),
    undefined,
    restBase
  );
  if (!latestChunk || latestChunk.length === 0) return null;

  if (limit <= 1000 || latestChunk.length < 1000) {
    return latestChunk;
  }

  const remaining = Math.min(1000, limit - latestChunk.length);
  const earliestTimeMs = latestChunk[0].time * 1000 - 1;
  const olderChunk = await fetchBinanceChunk(
    symbol,
    interval,
    remaining,
    earliestTimeMs,
    restBase
  );
  if (!olderChunk || olderChunk.length === 0) {
    return latestChunk;
  }

  const byTime = new Map<number, OhlcvCandle>();
  for (const c of olderChunk) byTime.set(c.time, c);
  for (const c of latestChunk) byTime.set(c.time, c);

  return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
}

function aggregateCandles(candles: OhlcvCandle[], targetSeconds: number): OhlcvCandle[] {
  const buckets = new Map<number, OhlcvCandle>();
  for (const c of candles) {
    const bucketTime = Math.floor(c.time / targetSeconds) * targetSeconds;
    const existing = buckets.get(bucketTime);
    if (!existing) {
      buckets.set(bucketTime, { ...c, time: bucketTime });
    } else {
      existing.high = Math.max(existing.high, c.high);
      existing.low = Math.min(existing.low, c.low);
      existing.close = c.close;
      existing.volume += c.volume;
      existing.isClosed = existing.isClosed && c.isClosed;
    }
  }
  return Array.from(buckets.values()).sort((a, b) => a.time - b.time);
}

async function fetchFromOkx(
  symbol: string,
  interval: MtfInterval,
  limit: number
): Promise<OhlcvCandle[] | null> {
  const meta = getIntervalMeta(interval);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const requestLimit = Math.min(
      300,
      meta.okxAggregateFactor ? limit * meta.okxAggregateFactor : limit
    );
    const url = `${OKX_REST_BASE}?instId=${encodeURIComponent(
      toOkxInstId(symbol)
    )}&bar=${encodeURIComponent(meta.okxBar)}&limit=${requestLimit}`;

    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return null;

    const payload = (await response.json()) as { code?: string; data?: unknown };
    if (payload.code !== '0' || !Array.isArray(payload.data) || payload.data.length === 0) {
      return null;
    }

    const parsed: OhlcvCandle[] = [];
    for (const row of payload.data) {
      if (!Array.isArray(row) || row.length < 9) continue;
      const openTimeMs = Number(row[0]);
      const open = Number(row[1]);
      const high = Number(row[2]);
      const low = Number(row[3]);
      const close = Number(row[4]);
      const volume = Number(row[5]);
      const confirm = String(row[8]) === '1';

      if (
        !Number.isFinite(openTimeMs) ||
        !Number.isFinite(open) ||
        !Number.isFinite(high) ||
        !Number.isFinite(low) ||
        !Number.isFinite(close) ||
        !Number.isFinite(volume)
      ) {
        continue;
      }

      parsed.push({
        time: Math.floor(openTimeMs / 1000),
        open,
        high,
        low,
        close,
        volume,
        isClosed: confirm,
      });
    }

    parsed.sort((a, b) => a.time - b.time);

    if (meta.okxAggregateFactor && meta.okxAggregateFactor > 1) {
      return aggregateCandles(parsed, meta.seconds);
    }

    return parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Fetches live OHLCV candles from Binance public market data with automatic OKX fallback.
 * Never fabricates candles; returns an explicit error if all public sources fail.
 */
export async function fetchOhlcvCandles(
  symbol: string,
  interval: MtfInterval,
  limit = 260
): Promise<OhlcvFetchResult> {
  const useFutures = isTradFiFuturesSymbol(symbol);

  if (useFutures) {
    const futuresCandles = await fetchFromBinance(
      symbol,
      interval,
      limit,
      BINANCE_FAPI_REST_BASE
    );
    if (futuresCandles && futuresCandles.length > 0) {
      return { candles: futuresCandles, source: 'Binance', error: null };
    }

    // For Gold (XAUUSDT), fall back to globally unrestricted spot Paxos Gold (PAXGUSDT) if FAPI is blocked
    if (symbol.toUpperCase() === 'XAUUSDT') {
      const paxgCandles = await fetchFromBinance(
        'PAXGUSDT',
        interval,
        limit,
        BINANCE_REST_BASE
      );
      if (paxgCandles && paxgCandles.length > 0) {
        return { candles: paxgCandles, source: 'Binance', error: null };
      }
    }
  } else {
    const binanceCandles = await fetchFromBinance(
      symbol,
      interval,
      limit,
      BINANCE_REST_BASE
    );
    if (binanceCandles && binanceCandles.length > 0) {
      return { candles: binanceCandles, source: 'Binance', error: null };
    }
  }

  if (symbol.toUpperCase() !== 'CLUSDT') {
    const okxCandles = await fetchFromOkx(symbol, interval, Math.min(limit, 300));
    if (okxCandles && okxCandles.length > 0) {
      return { candles: okxCandles, source: 'OKX', error: null };
    }
  }

  return {
    candles: [],
    source: null,
    error: `Live OHLCV data for ${symbol} (${interval}) is currently unavailable`,
  };
}

/**
 * Subscribes to live candle updates via Binance public WebSocket with clean teardown
 * and automatic reconnection for 24/7 broadcast stability.
 */
export function subscribeLiveKline(
  symbol: string,
  interval: MtfInterval,
  onCandleUpdate: (candle: OhlcvCandle) => void,
  onStatusChange?: (connected: boolean) => void
): () => void {
  let ws: WebSocket | null = null;
  let reconnectTimer: number | undefined;
  let isDisposed = false;
  const wsBase = isTradFiFuturesSymbol(symbol) ? BINANCE_FAPI_WS_BASE : BINANCE_WS_BASE;

  const connect = () => {
    if (isDisposed) return;

    try {
      const stream = `${symbol.toLowerCase()}@kline_${interval}`;
      ws = new WebSocket(`${wsBase}/${stream}`);

      ws.onopen = () => {
        if (!isDisposed) onStatusChange?.(true);
      };

      ws.onmessage = (event) => {
        if (isDisposed) return;
        try {
          const msg = JSON.parse(String(event.data)) as {
            k?: {
              t: number;
              o: string;
              h: string;
              l: string;
              c: string;
              v: string;
              x: boolean;
            };
          };
          if (!msg.k) return;
          const open = Number(msg.k.o);
          const high = Number(msg.k.h);
          const low = Number(msg.k.l);
          const close = Number(msg.k.c);
          const volume = Number(msg.k.v);
          const time = Math.floor(msg.k.t / 1000);

          if (
            !Number.isFinite(open) ||
            !Number.isFinite(high) ||
            !Number.isFinite(low) ||
            !Number.isFinite(close) ||
            !Number.isFinite(time)
          ) {
            return;
          }

          onCandleUpdate({
            time,
            open,
            high,
            low,
            close,
            volume: Number.isFinite(volume) ? volume : 0,
            isClosed: Boolean(msg.k.x),
          });
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        if (!isDisposed) onStatusChange?.(false);
      };

      ws.onclose = () => {
        if (isDisposed) return;
        onStatusChange?.(false);
        reconnectTimer = window.setTimeout(connect, 4500);
      };
    } catch {
      if (!isDisposed) {
        onStatusChange?.(false);
        reconnectTimer = window.setTimeout(connect, 6000);
      }
    }
  };

  connect();

  return () => {
    isDisposed = true;
    if (reconnectTimer !== undefined) {
      window.clearTimeout(reconnectTimer);
    }
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close();
    }
    ws = null;
  };
}
