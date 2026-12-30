// Server-only Alpaca PAPER client. Never import from client components.
// Keys come from Vercel env; never logged, never sent to the browser.
const PAPER_HOST = 'paper-api.alpaca.markets';
const DATA_HOST = 'data.alpaca.markets';

export function alpacaConfig() {
  const key = process.env.ALPACA_API_KEY || process.env.ALPACA_KEY_ID || '';
  const secret = process.env.ALPACA_SECRET_KEY || process.env.ALPACA_API_SECRET || '';
  const base = (process.env.ALPACA_BASE_URL || `https://${PAPER_HOST}`).replace(/\/$/, '');
  let host = '';
  try { host = new URL(base).hostname; } catch {}
  // Hard paper-only guard: refuse any non-paper trading endpoint.
  if (host !== PAPER_HOST) return { ok: false, reason: `Refused: ALPACA_BASE_URL must be https://${PAPER_HOST} (paper only)` };
  if (!key || !secret) return { ok: false, reason: 'Alpaca paper keys not set in Vercel env' };
  return { ok: true, key, secret, base };
}

export async function alpaca(path, { method = 'GET', body = null, data = false } = {}) {
  const cfg = alpacaConfig();
  if (!cfg.ok) { const e = new Error(cfg.reason); e.code = 'NO_KEYS'; throw e; }
  const url = data ? `https://${DATA_HOST}${path}` : `${cfg.base}${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      'APCA-API-KEY-ID': cfg.key,
      'APCA-API-SECRET-KEY': cfg.secret,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch {}
  if (!res.ok) {
    const msg = json?.message || `Alpaca error ${res.status}`;
    const e = new Error(msg); e.status = res.status; throw e;
  }
  return json;
}

export function sameOrigin(req) {
  const origin = req.headers.get('origin');
  if (!origin) return true; // non-browser / same-origin fetch may omit
  try { return new URL(origin).host === req.headers.get('host'); } catch { return false; }
}

export const num = v => (v == null ? null : Number(v));
export function cleanSymbol(s) {
  const t = String(s || '').toUpperCase().trim();
  return /^[A-Z.]{1,10}$/.test(t) ? t : null;
}
