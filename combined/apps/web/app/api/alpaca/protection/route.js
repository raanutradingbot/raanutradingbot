import { alpaca, alpacaConfig, cleanSymbol, sameOrigin } from '../../../lib/alpaca';
export const dynamic = 'force-dynamic';

// Toggle stop-loss / target leg for an open paper position.
// {symbol, kind:'stop'|'target', on, price, qty, direction}
export async function POST(req) {
  if (!sameOrigin(req)) return Response.json({ ok: false, error: 'Cross-origin refused' }, { status: 403 });
  const cfg = alpacaConfig();
  if (!cfg.ok) return Response.json({ ok: false, simulated: true, error: cfg.reason });
  const b = await req.json().catch(() => ({}));
  const symbol = cleanSymbol(b.symbol);
  const price = Number(b.price), qty = Math.abs(Math.floor(Number(b.qty)));
  if (!symbol || !['stop', 'target'].includes(b.kind)) return Response.json({ ok: false, error: 'Bad request' }, { status: 400 });
  try {
    const open = await alpaca('/v2/orders?status=open&limit=100');
    const legs = [];
    for (const o of open || []) { if (o.symbol === symbol) legs.push(o); for (const l of o.legs || []) if (l.symbol === symbol) legs.push(l); }
    const match = legs.filter(o => b.kind === 'stop' ? o.type === 'stop' : o.type === 'limit');
    if (!b.on) {
      for (const o of match) await alpaca(`/v2/orders/${o.id}`, { method: 'DELETE' }).catch(() => {});
      return Response.json({ ok: true, paper: true, cancelled: match.length });
    }
    if (match.length) return Response.json({ ok: true, paper: true, alreadyOn: true });
    if (!(price > 0) || !(qty >= 1)) return Response.json({ ok: false, error: 'Price/qty needed to switch on' }, { status: 400 });
    const side = b.direction === 'SHORT' ? 'buy' : 'sell';
    const order = b.kind === 'stop'
      ? { symbol, qty: String(qty), side, type: 'stop', stop_price: String(price), time_in_force: 'gtc' }
      : { symbol, qty: String(qty), side, type: 'limit', limit_price: String(price), time_in_force: 'gtc' };
    const o = await alpaca('/v2/orders', { method: 'POST', body: order });
    return Response.json({ ok: true, paper: true, order: { id: o.id, status: o.status } });
  } catch (e) {
    return Response.json({ ok: false, paper: true, error: e.message }, { status: 502 });
  }
}
