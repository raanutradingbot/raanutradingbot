import { alpaca, alpacaConfig, num } from '../../../lib/alpaca';
export const dynamic = 'force-dynamic';

// FIFO realised (booked) P&L from the full filled-order history.
// Alpaca has no realised-P&L field, so we replay fills oldest-first:
// buys open/cover, sells close/open-short, closing fills book profit.
async function realisedFromOrders() {
  const fills = [];
  const seen = new Set();
  let after = null;
  for (let page = 0; page < 12; page++) {
    const qs = `status=closed&limit=500&direction=asc&nested=false${after ? `&after=${encodeURIComponent(after)}` : ''}`;
    const batch = await alpaca(`/v2/orders?${qs}`).catch(() => null);
    if (!Array.isArray(batch) || !batch.length) break;
    let added = 0;
    for (const o of batch) {
      if (seen.has(o.id)) continue;
      seen.add(o.id); added++;
      const qty = num(o.filled_qty), px = num(o.filled_avg_price);
      if (qty > 0 && px > 0 && o.filled_at) fills.push({ symbol: o.symbol, side: o.side, qty, px, at: o.filled_at });
    }
    const last = batch[batch.length - 1];
    const cursor = last?.submitted_at || last?.created_at;
    if (batch.length < 500 || !cursor || cursor === after || added === 0) break;
    after = cursor;
  }
  fills.sort((a, b) => a.at.localeCompare(b.at));
  const lots = new Map(); // symbol -> [{qty signed, px}]
  const berlinDay = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
  const today = berlinDay(new Date().toISOString());
  let total = 0, todayTotal = 0, todaySells = 0, todayProceeds = 0, closings = 0;
  for (const f of fills) {
    let remaining = f.side === 'buy' ? f.qty : -f.qty;
    const queue = lots.get(f.symbol) || [];
    while (remaining !== 0 && queue.length && Math.sign(queue[0].qty) !== Math.sign(remaining)) {
      const lot = queue[0];
      const closeQty = Math.min(Math.abs(remaining), Math.abs(lot.qty));
      // Closing a long by selling, or a short by buying.
      const pnl = lot.qty > 0 ? (f.px - lot.px) * closeQty : (lot.px - f.px) * closeQty;
      total += pnl; closings++;
      if (berlinDay(f.at) === today) todayTotal += pnl;
      lot.qty += lot.qty > 0 ? -closeQty : closeQty;
      remaining += remaining > 0 ? -closeQty : closeQty;
      if (Math.abs(lot.qty) < 1e-9) queue.shift();
    }
    if (Math.abs(remaining) > 1e-9) queue.push({ qty: remaining, px: f.px });
    lots.set(f.symbol, queue);
    if (f.side === 'sell' && berlinDay(f.at) === today) { todaySells++; todayProceeds += f.qty * f.px; }
  }
  return { total, today: todayTotal, todaySells, todayProceeds, closings, fills: fills.length };
}

export async function GET() {
  const cfg = alpacaConfig();
  if (!cfg.ok) return Response.json({ connected: false, simulated: true, paper: true, reason: cfg.reason });
  try {
    const [acct, positions, orders, history, realised] = await Promise.all([
      alpaca('/v2/account'),
      alpaca('/v2/positions'),
      alpaca('/v2/orders?status=all&limit=100&direction=desc'),
      // Daily account P&L for execution date-group headers; optional.
      alpaca('/v2/account/portfolio/history?period=1Y&timeframe=1D').catch(() => null),
      realisedFromOrders().catch(() => null),
    ]);
    const dailyPnl = {};
    if (history?.timestamp && history?.profit_loss) {
      history.timestamp.forEach((ts, i) => {
        const pnl = num(history.profit_loss[i]);
        if (pnl != null) dailyPnl[new Date(ts * 1000).toISOString().slice(0, 10)] = pnl;
      });
    }
    const equity = num(acct.equity), cash = num(acct.cash);
    const openPnl = (positions || []).reduce((a, p) => a + (num(p.unrealized_pl) || 0), 0);
    const positionsValue = (positions || []).reduce((a, p) => a + (num(p.market_value) || 0), 0);
    // Alpaca paper accounts start at $100,000. Booked (realised) profit is
    // already inside equity/cash — selling moves open P&L into booked P&L,
    // it does not add on top of equity. Identity must reconcile exactly:
    // equity = original + booked + open.
    const original = 100000;
    const totalPnl = equity - original;
    const bookedIdentity = totalPnl - openPnl;
    return Response.json({
      connected: true, simulated: false, paper: true,
      account: {
        status: acct.status, currency: acct.currency,
        equity, lastEquity: num(acct.last_equity),
        cash, buyingPower: num(acct.buying_power),
        dayPnl: equity - num(acct.last_equity),
      },
      summary: {
        original, equity, cash, positionsValue,
        openPnl, totalPnl,
        // Reconciled booked profit (incl. dividends/fees if any).
        bookedPnl: bookedIdentity,
        // FIFO replay of fills, for cross-check + today's bookings.
        bookedFifo: realised?.total ?? null,
        bookedToday: realised?.today ?? null,
        sellsToday: realised?.todaySells ?? null,
        proceedsToday: realised?.todayProceeds ?? null,
        closings: realised?.closings ?? null,
        fillsReplayed: realised?.fills ?? null,
        baseValue: num(history?.base_value),
      },
      positions: (positions || []).map(p => ({
        symbol: p.symbol, qty: num(p.qty), side: p.side,
        avgEntry: num(p.avg_entry_price), current: num(p.current_price),
        marketValue: num(p.market_value), unrealizedPnl: num(p.unrealized_pl),
        unrealizedPct: num(p.unrealized_plpc) * 100,
        changeToday: p.change_today != null ? num(p.change_today) * 100 : null,
        lastdayPrice: num(p.lastday_price),
      })),
      orders: (orders || []).map(o => ({
        id: o.id, symbol: o.symbol, side: o.side, qty: num(o.qty),
        filledQty: num(o.filled_qty), filledAvg: num(o.filled_avg_price),
        type: o.type, status: o.status, submittedAt: o.submitted_at,
        filledAt: o.filled_at, createdAt: o.created_at,
        limitPrice: num(o.limit_price), stopPrice: num(o.stop_price),
      })),
      dailyPnl,
      asOf: new Date().toISOString(),
    });
  } catch (e) {
    return Response.json({ connected: false, simulated: true, paper: true, reason: e.message });
  }
}
