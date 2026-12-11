import type { MtfInterval, OhlcvCandle } from './ohlcvService';
import type {
  SignalOutcomeStatus,
  TargetHitEvent,
  TradingSignalRecord,
} from '../engine/taEngine';

export interface PersistedSignalEntry {
  id: string;
  symbol: string;
  timeframe: MtfInterval;
  direction: 'BUY' | 'SELL';
  time: number;
  entry: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  status: SignalOutcomeStatus;
  highestTargetHit: 'NONE' | 'TP1' | 'TP2' | 'TP3';
  targetEvents: TargetHitEvent[];
  outcomeTime: number | null;
  reason: string;
  recordedAt: number;
}

const STORAGE_KEY = 'btc_market_pulse_signal_history_v1';
const MAX_STORED_RECORDS = 250;

export function loadPersistedHistory(): PersistedSignalEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PersistedSignalEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as PersistedSignalEntry).id === 'string' &&
        typeof (item as PersistedSignalEntry).entry === 'number'
    );
  } catch {
    return [];
  }
}

export function savePersistedHistory(entries: PersistedSignalEntry[]): void {
  try {
    const trimmed = [...entries]
      .sort((a, b) => b.time - a.time)
      .slice(0, MAX_STORED_RECORDS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota / private-browsing errors cleanly
  }
}

export function clearPersistedHistory(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function evaluateOpenEntryAgainstCandle(
  entry: PersistedSignalEntry,
  bar: OhlcvCandle
): PersistedSignalEntry {
  if (
    entry.status === 'SL_HIT' ||
    entry.status === 'TP3_HIT' ||
    entry.status === 'REVERSED' ||
    bar.time <= entry.time
  ) {
    return entry;
  }

  const isBuy = entry.direction === 'BUY';
  const slHit = isBuy ? bar.low <= entry.stopLoss : bar.high >= entry.stopLoss;
  const tp1Hit = isBuy ? bar.high >= entry.tp1 : bar.low <= entry.tp1;
  const tp2Hit = isBuy ? bar.high >= entry.tp2 : bar.low <= entry.tp2;
  const tp3Hit = isBuy ? bar.high >= entry.tp3 : bar.low <= entry.tp3;

  if (!slHit && !tp1Hit && !tp2Hit && !tp3Hit) {
    return entry;
  }

  let status: SignalOutcomeStatus = entry.status;
  let highestTargetHit = entry.highestTargetHit;
  let outcomeTime = entry.outcomeTime;
  const targetEvents = [...entry.targetEvents];
  const hasEvent = (label: TargetHitEvent['label']) =>
    targetEvents.some((e) => e.label === label);

  if (slHit && highestTargetHit === 'NONE') {
    status = 'SL_HIT';
    outcomeTime = bar.time;
    if (!hasEvent('SL')) {
      targetEvents.push({ label: 'SL', time: bar.time, price: entry.stopLoss });
    }
  } else {
    if (tp1Hit && highestTargetHit === 'NONE') {
      highestTargetHit = 'TP1';
      status = 'TP1_HIT';
      outcomeTime = bar.time;
      if (!hasEvent('TP1')) {
        targetEvents.push({ label: 'TP1', time: bar.time, price: entry.tp1 });
      }
    }
    if (tp2Hit && (highestTargetHit === 'NONE' || highestTargetHit === 'TP1')) {
      highestTargetHit = 'TP2';
      status = 'TP2_HIT';
      outcomeTime = bar.time;
      if (!hasEvent('TP2')) {
        targetEvents.push({ label: 'TP2', time: bar.time, price: entry.tp2 });
      }
    }
    if (tp3Hit) {
      highestTargetHit = 'TP3';
      status = 'TP3_HIT';
      outcomeTime = bar.time;
      if (!hasEvent('TP3')) {
        targetEvents.push({ label: 'TP3', time: bar.time, price: entry.tp3 });
      }
    } else if (slHit) {
      outcomeTime = bar.time;
      if (!hasEvent('SL')) {
        targetEvents.push({ label: 'SL', time: bar.time, price: entry.stopLoss });
      }
    }
  }

  return {
    ...entry,
    status,
    highestTargetHit,
    targetEvents,
    outcomeTime,
  };
}

/**
 * Merges newly calculated signals and updates live TP/SL outcomes into persistent localStorage history.
 */
export function syncSignalsToHistory(
  existing: PersistedSignalEntry[],
  symbol: string,
  timeframe: MtfInterval,
  observedSignals: TradingSignalRecord[],
  latestCandle: OhlcvCandle | null
): PersistedSignalEntry[] {
  const byId = new Map<string, PersistedSignalEntry>();

  for (const item of existing) {
    byId.set(item.id, item);
  }

  // Upsert all signals observed in the current live OHLCV window
  for (const sig of observedSignals) {
    const uniqueId = `${symbol}-${sig.timeframe}-${sig.direction}-${sig.time}`;
    const prev = byId.get(uniqueId);
    const lastEventTime =
      sig.targetEvents.length > 0
        ? sig.targetEvents[sig.targetEvents.length - 1].time
        : sig.invalidationTime;

    byId.set(uniqueId, {
      id: uniqueId,
      symbol,
      timeframe: sig.timeframe,
      direction: sig.direction,
      time: sig.time,
      entry: sig.levels.entry,
      stopLoss: sig.levels.stopLoss,
      tp1: sig.levels.tp1,
      tp2: sig.levels.tp2,
      tp3: sig.levels.tp3,
      status: sig.status,
      highestTargetHit: sig.highestTargetHit,
      targetEvents: sig.targetEvents,
      outcomeTime: lastEventTime ?? prev?.outcomeTime ?? null,
      reason: sig.reason,
      recordedAt: prev?.recordedAt ?? Date.now(),
    });
  }

  // Keep older still-open persisted entries for this symbol updated against the live candle
  if (latestCandle) {
    for (const [key, item] of byId.entries()) {
      if (item.symbol === symbol && item.timeframe === timeframe) {
        const updated = evaluateOpenEntryAgainstCandle(item, latestCandle);
        if (updated !== item) {
          byId.set(key, updated);
        }
      }
    }
  }

  const merged = Array.from(byId.values())
    .sort((a, b) => b.time - a.time)
    .slice(0, MAX_STORED_RECORDS);

  savePersistedHistory(merged);
  return merged;
}

export function buildSignalHistoryCsv(entries: PersistedSignalEntry[]): string {
  const headers = [
    'Symbol',
    'Timeframe',
    'Direction',
    'Signal Time (UTC)',
    'Entry',
    'Stop Loss',
    'TP1',
    'TP2',
    'TP3',
    'Outcome',
    'Milestones',
  ];

  const rows = entries.map((e) => {
    const signalIso = new Date(e.time * 1000).toISOString();
    const milestones = e.targetEvents
      .map((ev) => `${ev.label}@${new Date(ev.time * 1000).toISOString()}`)
      .join(' | ');
    return [
      e.symbol,
      e.timeframe,
      e.direction,
      signalIso,
      e.entry,
      e.stopLoss,
      e.tp1,
      e.tp2,
      e.tp3,
      e.status,
      `"${milestones}"`,
    ].join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}
