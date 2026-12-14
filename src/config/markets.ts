import type { MtfInterval } from '../services/ohlcvService';

export type MarketCategory = 'All' | 'Crypto' | 'Indices' | 'Commodities' | 'Forex';

export interface MarketInstrument {
  id: string;
  label: string;
  shortLabel: string;
  fullName: string;
  category: Exclude<MarketCategory, 'All'>;
  tvSymbol: string;
  tickerSymbol: string;
  tickerTitle: string;
  /** Symbol for real-time public OHLCV & algorithmic TA signal engine */
  signalSymbol?: string;
  altSymbol?: string;
  altLabel?: string;
  feedNote?: string;
}

export interface TimeframeOption {
  id: string;
  label: string;
  tvInterval: string;
  mtfInterval?: MtfInterval;
}

export const MARKET_CATEGORIES: MarketCategory[] = [
  'All',
  'Crypto',
  'Indices',
  'Commodities',
  'Forex',
];

export const MARKETS: MarketInstrument[] = [
  // Top Priority Broadcast Markets: Gold, Oil, Silver, ETH, BTC (All with Live Signal Engine)
  {
    id: 'gold',
    label: 'Gold',
    shortLabel: 'GOLD',
    fullName: 'Gold Spot / US Dollar',
    category: 'Commodities',
    tvSymbol: 'OANDA:XAUUSD',
    tickerSymbol: 'OANDA:XAUUSD',
    tickerTitle: 'GOLD',
    signalSymbol: 'XAUUSDT',
    altSymbol: 'TVC:GOLD',
    altLabel: 'TVC Gold',
  },
  {
    id: 'oil',
    label: 'Oil',
    shortLabel: 'OIL',
    fullName: 'WTI Crude Oil',
    category: 'Commodities',
    tvSymbol: 'TVC:USOIL',
    tickerSymbol: 'TVC:USOIL',
    tickerTitle: 'WTI CRUDE',
    signalSymbol: 'CLUSDT',
    altSymbol: 'OANDA:WTICOUSD',
    altLabel: 'OANDA WTI',
  },
  {
    id: 'silver',
    label: 'Silver',
    shortLabel: 'SILVER',
    fullName: 'Silver Spot / US Dollar',
    category: 'Commodities',
    tvSymbol: 'OANDA:XAGUSD',
    tickerSymbol: 'OANDA:XAGUSD',
    tickerTitle: 'SILVER',
    signalSymbol: 'XAGUSDT',
    altSymbol: 'TVC:SILVER',
    altLabel: 'TVC Silver',
  },
  {
    id: 'eth',
    label: 'ETH',
    shortLabel: 'ETH',
    fullName: 'Ethereum / Tether USD',
    category: 'Crypto',
    tvSymbol: 'BINANCE:ETHUSDT',
    tickerSymbol: 'BINANCE:ETHUSDT',
    tickerTitle: 'ETH',
    signalSymbol: 'ETHUSDT',
    altSymbol: 'BITSTAMP:ETHUSD',
    altLabel: 'Bitstamp USD',
  },
  {
    id: 'btc',
    label: 'BTC',
    shortLabel: 'BTC',
    fullName: 'Bitcoin / Tether USD',
    category: 'Crypto',
    tvSymbol: 'BINANCE:BTCUSDT',
    tickerSymbol: 'BINANCE:BTCUSDT',
    tickerTitle: 'BTC',
    signalSymbol: 'BTCUSDT',
    altSymbol: 'BITSTAMP:BTCUSD',
    altLabel: 'Bitstamp USD',
  },

  // Additional Crypto (Live Signal Engine)
  {
    id: 'sol',
    label: 'SOL',
    shortLabel: 'SOL',
    fullName: 'Solana / Tether USD',
    category: 'Crypto',
    tvSymbol: 'BINANCE:SOLUSDT',
    tickerSymbol: 'BINANCE:SOLUSDT',
    tickerTitle: 'SOL',
    signalSymbol: 'SOLUSDT',
    altSymbol: 'COINBASE:SOLUSD',
    altLabel: 'Coinbase USD',
  },
  {
    id: 'xrp',
    label: 'XRP',
    shortLabel: 'XRP',
    fullName: 'XRP / Tether USD',
    category: 'Crypto',
    tvSymbol: 'BINANCE:XRPUSDT',
    tickerSymbol: 'BINANCE:XRPUSDT',
    tickerTitle: 'XRP',
    signalSymbol: 'XRPUSDT',
    altSymbol: 'BITSTAMP:XRPUSD',
    altLabel: 'Bitstamp USD',
  },

  // Global Indices
  {
    id: 'sp500',
    label: 'S&P 500',
    shortLabel: 'SPX',
    fullName: 'S&P 500 Index CFD',
    category: 'Indices',
    tvSymbol: 'FOREXCOM:SPX500',
    tickerSymbol: 'FOREXCOM:SPX500',
    tickerTitle: 'S&P 500',
    altSymbol: 'AMEX:SPY',
    altLabel: 'SPY ETF',
  },
  {
    id: 'nasdaq100',
    label: 'NASDAQ 100',
    shortLabel: 'NDX',
    fullName: 'NASDAQ 100 Index CFD',
    category: 'Indices',
    tvSymbol: 'FOREXCOM:NSXUSD',
    tickerSymbol: 'FOREXCOM:NSXUSD',
    tickerTitle: 'NASDAQ 100',
    altSymbol: 'NASDAQ:QQQ',
    altLabel: 'QQQ ETF',
  },
  {
    id: 'dowjones',
    label: 'Dow Jones',
    shortLabel: 'DJI',
    fullName: 'Dow Jones Industrial Average CFD',
    category: 'Indices',
    tvSymbol: 'FOREXCOM:DJI',
    tickerSymbol: 'FOREXCOM:DJI',
    tickerTitle: 'DOW JONES',
    altSymbol: 'AMEX:DIA',
    altLabel: 'DIA ETF',
  },
  {
    id: 'nifty50',
    label: 'NIFTY 50',
    shortLabel: 'NIFTY',
    fullName: 'India 50 Benchmark (iShares INDY ETF)',
    category: 'Indices',
    tvSymbol: 'NASDAQ:INDY',
    tickerSymbol: 'NASDAQ:INDY',
    tickerTitle: 'NIFTY 50 (INDY)',
    altSymbol: 'NSE:NIFTY',
    altLabel: 'NSE Direct',
    feedNote: 'Embed-safe NIFTY 50 ETF proxy; switch to NSE Direct if permitted in your region',
  },

  // Forex
  {
    id: 'eurusd',
    label: 'EUR/USD',
    shortLabel: 'EUR/USD',
    fullName: 'Euro / US Dollar',
    category: 'Forex',
    tvSymbol: 'FX:EURUSD',
    tickerSymbol: 'FX:EURUSD',
    tickerTitle: 'EUR/USD',
  },
  {
    id: 'gbpusd',
    label: 'GBP/USD',
    shortLabel: 'GBP/USD',
    fullName: 'British Pound / US Dollar',
    category: 'Forex',
    tvSymbol: 'FX:GBPUSD',
    tickerSymbol: 'FX:GBPUSD',
    tickerTitle: 'GBP/USD',
  },
  {
    id: 'usdjpy',
    label: 'USD/JPY',
    shortLabel: 'USD/JPY',
    fullName: 'US Dollar / Japanese Yen',
    category: 'Forex',
    tvSymbol: 'FX:USDJPY',
    tickerSymbol: 'FX:USDJPY',
    tickerTitle: 'USD/JPY',
  },
];

export const TIMEFRAMES: TimeframeOption[] = [
  { id: '1m', label: '1m', tvInterval: '1', mtfInterval: '1m' },
  { id: '3m', label: '3m', tvInterval: '3', mtfInterval: '3m' },
  { id: '5m', label: '5m', tvInterval: '5', mtfInterval: '5m' },
  { id: '15m', label: '15m', tvInterval: '15', mtfInterval: '15m' },
  { id: '30m', label: '30m', tvInterval: '30', mtfInterval: '30m' },
  { id: '1h', label: '1H', tvInterval: '60', mtfInterval: '1h' },
  { id: '2h', label: '2H', tvInterval: '120', mtfInterval: '2h' },
  { id: '4h', label: '4H', tvInterval: '240', mtfInterval: '4h' },
  { id: '8h', label: '8H', tvInterval: '480', mtfInterval: '8h' },
  { id: '1d', label: '1D', tvInterval: 'D', mtfInterval: '1d' },
];

export const DEFAULT_MARKET = MARKETS.find((m) => m.id === 'btc') ?? MARKETS[0];
export const DEFAULT_TIMEFRAME = TIMEFRAMES[2]; // 5m — default live broadcast timeframe
