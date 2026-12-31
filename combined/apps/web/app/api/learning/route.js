import { runLearning } from '../../lib/learning';
import { alpaca, alpacaConfig, num } from '../../lib/alpaca';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Weekly continuous learning (Vercel Cron Sat 10:00 UTC in vercel.json):
// re-runs the walk-forward scoreboard and tracks paper outcomes since the
// January baseline. Edge-cached 1 day; cron warms it weekly.
const BASELINE = { date: '2026-12-30', equity: 96601.98 };

async function paperOutcomes() {
  if (!alpacaConfig().ok) return { connected: false };
  try {
    const [acct, positions, orders] = await Promise.all([
      alpaca('/v2/account'), alpaca('/v2/positions'),
      alpaca('/v2/orders?status=closed&limit=500&direction=desc'),
    ]);
    const equity = num(acct.equity);
    // Closed fills since baseline: FIFO replay for win rate / avg R.
    const fills = (orders || [])
      .filter(o => num(o.filled_qty) > 0 && num(o.filled_avg_price) > 0 && o.filled_at)
      .map(o => ({ symbol: o.symbol, side: o.side, qty: num(o.filled_qty), px: num(o.filled_avg_price), at: o.filled_at }))
      .sort((a, b) => a.at.localeCompare(b.at));
    const lots = new Map(); const closed = [];
    for (const f of fills) {
      let rem = f.side === 'buy' ? f.qty : -f.qty;
      const q = lots.get(f.symbol) || [];
      while (rem !== 0 && q.length && Math.sign(q[0].qty) !== Math.sign(rem)) {
        const lot = q[0], cq = Math.min(Math.abs(rem), Math.abs(lot.qty));
        const pnl = lot.qty > 0 ? (f.px - lot.px) * cq : (lot.px - f.px) * cq;
        if (f.at.slice(0, 10) > BASELINE.date)
          closed.push({ symbol: f.symbol, pnl, at: f.at });
        lot.qty += lot.qty > 0 ? -cq : cq;
        rem += rem > 0 ? -cq : cq;
        if (Math.abs(lot.qty) < 1e-9) q.shift();
      }
      if (Math.abs(rem) > 1e-9) q.push({ qty: rem, px: f.px });
      lots.set(f.symbol, q);
    }
    const wins = closed.filter(c => c.pnl > 0);
    const riskUnit = BASELINE.equity * 0.005; // 0.5% risk/trade ≈ 1R
    return {
      connected: true, baseline: BASELINE, equity,
      equityChange: Math.round(equity - BASELINE.equity),
      equityChangePct: Math.round((equity / BASELINE.equity - 1) * 10000) / 100,
      openPositions: (positions || []).length,
      closedSinceBaseline: closed.length,
      winPct: closed.length ? Math.round(1000 * wins.length / closed.length) / 10 : null,
      bookedSinceBaseline: Math.round(closed.reduce((a, c) => a + c.pnl, 0)),
      avgR: closed.length ? Math.round(100 * (closed.reduce((a, c) => a + c.pnl, 0) / closed.length) / riskUnit) / 100 : null,
      note: closed.length < 20
        ? 'Too few closed paper trades since baseline to judge — need 20+ before changing strategy.'
        : 'Enough closed trades to compare against backtest expectancy.',
    };
  } catch (e) { return { connected: false, reason: e.message }; }
}

export async function GET() {
  try {
    const [learning, paper] = await Promise.all([runLearning(), paperOutcomes()]);
    return Response.json({ live: true, ...learning, paper,
      nextRun: 'Weekly, Saturday 10:00 UTC (Vercel Cron), plus on-demand refresh',
    }, { headers: { 'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800' } });
  } catch (e) {
    return Response.json({ live: false, error: String(e) }, { status: 502 });
  }
}
