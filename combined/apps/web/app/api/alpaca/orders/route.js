import { alpaca, alpacaConfig, cleanSymbol, sameOrigin } from '../../../lib/alpaca';
export const dynamic = 'force-dynamic';

// Execute a PAPER market order, with bracket/OTO stop+target legs when switches are on.
export async function POST(req) {
  if (!sameOrigin(req)) return Response.json({ ok: false, error: 'Cross-origin refused' }, { status: 403 });
  const cfg = alpacaConfig();
  if (!cfg.ok) return Response.json({ ok: false, simulated: true, error: cfg.reason });
  const b = await req.json().catch(() => ({}));
  const symbol = cleanSymbol(b.symbol);
  const qty = Math.floor(Number(b.qty));
  const side = b.direction === 'SHORT' ? 'sell' : 'buy';
  if (!symbol || !(qty >= 1)) return Response.json({ ok: false, error: 'Bad symbol/qty' }, { status: 400 });
  const stop = Number(b.stop), target = Number(b.target);
  const order = { symbol, qty: String(qty), side, type: 'market', time_in_force: 'day' };
  if (b.stopLossOn && stop > 0 && b.targetOn && target > 0) {
    order.order_class = 'bracket'; order.time_in_force = 'gtc';
    order.take_profit = { limit_price: String(target) };
    order.stop_loss = { stop_price: String(stop) };
  } else if (b.stopLossOn && stop > 0) {
    order.order_class = 'oto'; order.time_in_force = 'gtc';
    order.stop_loss = { stop_price: String(stop) };
  } else if (b.targetOn && target > 0) {
    order.order_class = 'oto'; order.time_in_force = 'gtc';
    order.take_profit = { limit_price: String(target) };
  }
  try {
    const o = await alpaca('/v2/orders', { method: 'POST', body: order });
    return Response.json({ ok: true, paper: true, order: { id: o.id, symbol: o.symbol, side: o.side, qty: o.qty, status: o.status, type: o.type } });
  } catch (e) {
    return Response.json({ ok: false, paper: true, error: e.message }, { status: 502 });
  }
}
