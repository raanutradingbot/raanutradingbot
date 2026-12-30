import { alpaca, alpacaConfig, cleanSymbol } from '../../../lib/alpaca';
export const dynamic = 'force-dynamic';

export async function GET(req) {
  const cfg = alpacaConfig();
  if (!cfg.ok) return Response.json({ connected: false, simulated: true, quotes: {}, reason: cfg.reason });
  const symbols = (new URL(req.url).searchParams.get('symbols') || '')
    .split(',').map(cleanSymbol).filter(Boolean).slice(0, 50);
  if (!symbols.length) return Response.json({ connected: true, quotes: {} });
  try {
    const d = await alpaca(`/v2/stocks/trades/latest?symbols=${symbols.join(',')}&feed=iex`, { data: true });
    const quotes = {};
    for (const [sym, t] of Object.entries(d?.trades || {})) {
      if (t?.p) quotes[sym] = { price: t.p, at: t.t };
    }
    return Response.json({ connected: true, quotes, feed: 'IEX latest trade', asOf: new Date().toISOString() });
  } catch (e) {
    return Response.json({ connected: false, simulated: true, quotes: {}, reason: e.message });
  }
}
