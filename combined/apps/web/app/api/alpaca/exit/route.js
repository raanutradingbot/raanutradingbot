import { alpaca, alpacaConfig, cleanSymbol, sameOrigin } from '../../../lib/alpaca';
export const dynamic = 'force-dynamic';

// Exit one paper position ({symbol}) or all ({all:true}).
export async function POST(req) {
  if (!sameOrigin(req)) return Response.json({ ok: false, error: 'Cross-origin refused' }, { status: 403 });
  const cfg = alpacaConfig();
  if (!cfg.ok) return Response.json({ ok: false, simulated: true, error: cfg.reason });
  const b = await req.json().catch(() => ({}));
  try {
    if (b.all) {
      await alpaca('/v2/orders', { method: 'DELETE' }).catch(() => {});
      const r = await alpaca('/v2/positions', { method: 'DELETE' });
      return Response.json({ ok: true, paper: true, closed: (r || []).length });
    }
    const symbol = cleanSymbol(b.symbol);
    if (!symbol) return Response.json({ ok: false, error: 'Bad symbol' }, { status: 400 });
    // Cancel open legs for this symbol first so they don't linger.
    const open = await alpaca('/v2/orders?status=open&limit=100').catch(() => []);
    for (const o of open || []) {
      if (o.symbol === symbol) await alpaca(`/v2/orders/${o.id}`, { method: 'DELETE' }).catch(() => {});
      for (const leg of o.legs || []) if (leg.symbol === symbol) await alpaca(`/v2/orders/${leg.id}`, { method: 'DELETE' }).catch(() => {});
    }
    const o = await alpaca(`/v2/positions/${symbol}`, { method: 'DELETE' });
    return Response.json({ ok: true, paper: true, order: { id: o.id, symbol: o.symbol, side: o.side, qty: o.qty, status: o.status } });
  } catch (e) {
    return Response.json({ ok: false, paper: true, error: e.message }, { status: 502 });
  }
}
