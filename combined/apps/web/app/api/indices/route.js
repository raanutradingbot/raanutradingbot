import { alpaca, alpacaConfig } from '../../lib/alpaca';
export const dynamic = 'force-dynamic';
// Index proxies via Alpaca snapshots: QQQ (Nasdaq-100) and SPY (S&P 500).
export async function GET() {
  const cfg = alpacaConfig();
  if (!cfg.ok) return Response.json({ connected: false, indices: [] });
  try {
    const d = await alpaca('/v2/stocks/snapshots?symbols=QQQ,SPY&feed=iex', { data: true });
    const snaps = d?.snapshots || d || {};
    const mk = (sym, name) => {
      const s = snaps[sym]; if (!s) return null;
      const price = s.latestTrade?.p ?? s.dailyBar?.c ?? null;
      const prev = s.prevDailyBar?.c ?? null;
      if (!price || !prev) return null;
      return { sym, name, price, change: price - prev, pct: (price - prev) / prev * 100 };
    };
    return Response.json({ connected: true, indices: [mk('QQQ','NASDAQ 100'), mk('SPY','S&P 500')].filter(Boolean), asOf: new Date().toISOString() });
  } catch (e) {
    return Response.json({ connected: false, indices: [], reason: e.message });
  }
}
