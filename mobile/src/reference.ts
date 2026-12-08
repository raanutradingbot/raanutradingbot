/**
 * reference.ts — the static evidence the Record screen shows.
 *
 * Ported from the same tables in RaanuTradingBot.html so the two clients
 * cannot drift. If the app and the web page disagree about what the backtest
 * returned, the reader has no way to tell which one is stale.
 *
 * ⚠️ These are RECORDS OF RUNS, not settings. The backtest figures were
 * measured on 472 curated tickers over Aug 2023 – Aug 2026; the universe is
 * 463 scannable today because nine names were quarantined when Yahoo stopped
 * serving them. Do not "correct" the 472 to match the scanner — it would
 * misstate what was actually run.
 */

export const SCORING: Record<string, [string, number, string][]> = {
  s1: [
    ['Trend structure', 20, 'Confirmed uptrend + price above EMA50'],
    ['Momentum (3M ROC)', 15, '3-month rate of change'],
    ['Relative strength vs SPY', 12, 'Only rewards stocks beating the market'],
    ['MACD regime', 10, 'Bullish + fresh crossover bonus'],
    ['Pullback quality (RSI)', 15, 'RSI 40–55 ideal; >72 penalised'],
    ['Proximity to 20-EMA', 10, 'Pulled back to support'],
    ['Volume / structure', 10, 'Up-day on above-average volume'],
    ['Fib golden pocket', 12, '0.618–0.786 retracement, turning up'],
  ],
  s2: [
    ['Stage 2 trend template', 20, 'Price > 150 SMA > 200 SMA, both rising'],
    ['Near 52-week high', 15, 'Within 25% of the high'],
    ['Consolidation tightness', 20, '20-day range < 8% = tight VCP base'],
    ['Volume pattern', 15, 'Dry-up in base, surge on breakout'],
    ['Relative strength vs SPY', 15, '3-month outperformance'],
    ['MACD regime', 8, 'Bullish + fresh crossover'],
    ['Breakout confirmation', 7, 'Above 20-day high on volume'],
  ],
  s3: [
    ['Bollinger stretch (%B)', 26, '%B ≤ 0.20 = lower fifth of band'],
    ['MACD histogram turn', 24, 'Rising off its low'],
    ['Leadership vs SPY', 22, '3-month outperformance; >20% = leader'],
    ['Trend integrity', 20, 'Above EMA200 and SMA200'],
    ['Oversold quality (RSI)', 12, 'RSI 30–45 ideal'],
    ['Capitulation volume', 6, '>1.5× average'],
  ],
};

/** 3 years, 472 tickers, Aug 2023 – Aug 2026. The control is first on
 *  purpose: every row below it is worse. */
export const BACKTEST: {
  cfg: string; ret: string; dd: string; win: string; note: string;
  key?: 's1' | 's2' | 's3';
}[] = [
  { cfg: 'SPY buy & hold (control)', ret: '+78.82%', dd: '18.76%', win: '—',
    note: 'the bar nothing has cleared' },
  { cfg: 'S3 Leader Dip (3.0×ATR)', ret: '+42.23%', dd: '11.14%', win: '63.2%',
    note: 'Profitable in both halves', key: 's3' },
  { cfg: 'S2 Breakout (8% fixed)', ret: '+39.46%', dd: '9.73%', win: '57.3%',
    note: 'Fails second half', key: 's2' },
  { cfg: 'S1 Pullback (2.5×ATR)', ret: '+6.38%', dd: '26.89%', win: '53.8%',
    note: 'Collapses', key: 's1' },
  { cfg: 'S5 Snapback (3.0×ATR)', ret: '+21.25%', dd: '—', win: '64.3%',
    note: 'Tested and FAILED — negative alpha at every stop' },
];
