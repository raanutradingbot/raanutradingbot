export const dynamic = 'force-dynamic';
// Top bar live quotes. Cash indices (^IXIC/^GSPC) only trade 9:30-16:00 ET;
// outside that, Nasdaq/S&P futures (NQ=F/ES=F) trade nearly 24h, so we show
// futures labelled FUT with the session. Crude = WTI future, VIX = spot index.
// Every item carries its real quote timestamp — never a stale close date.
function sessionET(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now);
  const get = t => parts.find(p => p.type === t)?.value;
  const day = get('weekday'), mins = Number(get('hour')) * 60 + Number(get('minute'));
  if (day === 'Sat' || day === 'Sun') return 'Overnight';
  if (mins >= 570 && mins < 960) return 'Regular';
  if (mins >= 240 && mins < 570) return 'Premarket';
  if (mins >= 960 && mins < 1200) return 'After-hours';
  return 'Overnight';
}
async function yahoo(sym, name, session) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1d&interval=5m&includePrePost=true`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store' });
  if (!res.ok) return null;
  const meta = (await res.json())?.chart?.result?.[0]?.meta;
  const price = meta?.regularMarketPrice;
  const prev = meta?.previousClose ?? meta?.chartPreviousClose;
  if (!price || !prev) return null;
  return {
    sym, name, price, change: price - prev, pct: (price - prev) / prev * 100,
    session, at: meta.regularMarketTime ? new Date(meta.regularMarketTime * 1000).toISOString() : null,
  };
}
export async function GET() {
  const session = sessionET();
  const regular = session === 'Regular';
  const items = regular
    ? [['^IXIC', 'NASDAQ'], ['^GSPC', 'S&P 500'], ['CL=F', 'CRUDE OIL'], ['^VIX', 'VIX']]
    : [['NQ=F', 'NASDAQ FUT'], ['ES=F', 'S&P FUT'], ['CL=F', 'CRUDE OIL'], ['^VIX', 'VIX']];
  const indices = (await Promise.all(items.map(([s, n]) => yahoo(s, n, session).catch(() => null)))).filter(Boolean);
  return Response.json({ connected: indices.length > 0, indices, session, asOf: new Date().toISOString() });
}
