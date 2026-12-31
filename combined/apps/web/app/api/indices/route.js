import { alpaca, alpacaConfig } from '../../lib/alpaca';
export const dynamic = 'force-dynamic';
// Top bar: NASDAQ, S&P 500, Crude Oil (WTI), VIX — real index/future
// values from Yahoo chart meta; Alpaca QQQ/SPY fallback for the first two.
const ITEMS = [
  ['^IXIC', 'NASDAQ'],
  ['^GSPC', 'S&P 500'],
  ['CL=F', 'CRUDE OIL'],
  ['^VIX', 'VIX'],
];
async function yahoo(sym, name) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=5d&interval=1d`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, next: { revalidate: 60 } });
  if (!res.ok) return null;
  const d = await res.json();
  const meta = d?.chart?.result?.[0]?.meta;
  const price = meta?.regularMarketPrice;
  const pct = meta?.regularMarketChangePercent;
  if (!price || pct == null) return null;
  const prev = price / (1 + pct / 100);
  return { sym, name, price, change: price - prev, pct };
}
export async function GET() {
  let indices = (await Promise.all(ITEMS.map(([s, n]) => yahoo(s, n).catch(() => null)))).filter(Boolean);
  if (indices.length < 2 && alpacaConfig().ok) {
    try {
      const d = await alpaca('/v2/stocks/snapshots?symbols=QQQ,SPY&feed=iex', { data: true });
      const snaps = d?.snapshots || d || {};
      const mk = (sym, name) => {
        const s = snaps[sym]; if (!s) return null;
        const price = s.latestTrade?.p ?? s.dailyBar?.c ?? null;
        const prev = s.prevDailyBar?.c ?? null;
        return price && prev ? { sym, name, price, change: price - prev, pct: (price - prev) / prev * 100 } : null;
      };
      indices = [mk('QQQ', 'NASDAQ'), mk('SPY', 'S&P 500')].filter(Boolean);
    } catch {}
  }
  return Response.json({ connected: indices.length > 0, indices, asOf: new Date().toISOString() });
}
