import { alpaca, alpacaConfig, num } from '../../../lib/alpaca';
export const dynamic = 'force-dynamic';

export async function GET() {
  const cfg = alpacaConfig();
  if (!cfg.ok) return Response.json({ connected: false, simulated: true, paper: true, reason: cfg.reason });
  try {
    const [acct, positions, orders, history] = await Promise.all([
      alpaca('/v2/account'),
      alpaca('/v2/positions'),
      alpaca('/v2/orders?status=all&limit=100&direction=desc'),
      // Daily account P&L for execution date-group headers; optional.
      alpaca('/v2/account/portfolio/history?period=1Y&timeframe=1D').catch(() => null),
    ]);
    const dailyPnl = {};
    if (history?.timestamp && history?.profit_loss) {
      history.timestamp.forEach((ts, i) => {
        const pnl = num(history.profit_loss[i]);
        if (pnl != null) dailyPnl[new Date(ts * 1000).toISOString().slice(0, 10)] = pnl;
      });
    }
    return Response.json({
      connected: true, simulated: false, paper: true,
      account: {
        status: acct.status, currency: acct.currency,
        equity: num(acct.equity), lastEquity: num(acct.last_equity),
        cash: num(acct.cash), buyingPower: num(acct.buying_power),
        dayPnl: num(acct.equity) - num(acct.last_equity),
      },
      positions: (positions || []).map(p => ({
        symbol: p.symbol, qty: num(p.qty), side: p.side,
        avgEntry: num(p.avg_entry_price), current: num(p.current_price),
        marketValue: num(p.market_value), unrealizedPnl: num(p.unrealized_pl),
        unrealizedPct: num(p.unrealized_plpc) * 100,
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
