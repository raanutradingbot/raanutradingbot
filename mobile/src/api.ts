/**
 * api.ts — talks to the existing FastAPI backend. No new endpoints needed.
 *
 * Auth mirrors the web client exactly: a read passphrase on every request, and
 * a trade PIN required additionally for anything non-GET. This app only ever
 * sends the read passphrase — it is a monitor, and a phone should not be able
 * to move money. The server enforces that independently (deny-by-method), so
 * this is a second lock rather than the only one.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_PASS = 'raanu.pass';
const KEY_HOST = 'raanu.host';

/* The box, not the old Railway deployment, which is gone. Nothing ever calls
 * setHost(), so KEY_HOST is never written and this constant IS the host for
 * every install — a stale value here is a dead app, not a changeable default. */
export const DEFAULT_HOST = 'https://raanu.duckdns.org';

let _pass: string | null = null;
let _host: string | null = null;

export async function loadCreds() {
  _pass = await AsyncStorage.getItem(KEY_PASS);
  _host = (await AsyncStorage.getItem(KEY_HOST)) || DEFAULT_HOST;
  return { pass: _pass, host: _host };
}

export async function setPass(p: string | null) {
  _pass = p;
  if (p) await AsyncStorage.setItem(KEY_PASS, p);
  else await AsyncStorage.removeItem(KEY_PASS);
}

export async function setHost(h: string) {
  _host = h || DEFAULT_HOST;
  await AsyncStorage.setItem(KEY_HOST, _host);
}

export const host = () => _host || DEFAULT_HOST;
export const hasPass = () => !!_pass;

export class Unauthorized extends Error {}

/**
 * Every read goes through here, so a 401 surfaces as one recognisable error the
 * UI can turn into the unlock screen — rather than each screen inventing its
 * own empty state and leaving the user guessing why nothing loaded.
 */
export async function get<T = any>(path: string, timeoutMs = 20000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(host() + path, {
      headers: _pass ? { Authorization: `Bearer ${_pass}` } : {},
      signal: ctrl.signal,
    });
    if (r.status === 401) throw new Unauthorized('bad passphrase');
    if (!r.ok) throw new Error(`${path} → ${r.status}`);
    return (await r.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

/** Push registration and its self-test are the only non-GETs this app makes;
 *  the server exempts them from the trade PIN because they move no money. */
export async function post<T = any>(path: string, body?: any): Promise<T> {
  const r = await fetch(host() + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(_pass ? { Authorization: `Bearer ${_pass}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) throw new Unauthorized('bad passphrase');
  return (await r.json().catch(() => ({}))) as T;
}

/**
 * ⚠️ `tradeAction()` WAS HERE, AND IS GONE (7 Dec 2026).
 *
 * It was the only thing in the app that sent `X-Trade-Token`, and its only
 * caller was the long-press "exit position" gesture on the Dashboard. Both
 * went in the same change that made the web dashboard signals-only: this tool
 * reports what the engines found, and places no orders.
 *
 * So the trade PIN is not merely unused here — there is no code path that can
 * send one. A borrowed phone cannot sell a position even if the thief knows
 * the PIN, which is stronger than the old "never stored" promise was.
 *
 * ⚠️ THE SERVER IS UNCHANGED and still enforces the PIN on every non-GET
 * /api/** by method, not by a path list. Removing the client is not disabling
 * the endpoint: `/api/orders/sell` still exists and still works for anything
 * that presents both secrets. If a sell is ever wanted back on the phone,
 * restore this function — do not loosen the server.
 *
 * `post()` above stays: push registration and its self-test are POSTs that the
 * server deliberately exempts (_READ_TOKEN_POSTS), because gating "is push
 * working?" behind the trade PIN made it unanswerable without placing a trade.
 */

// ---- endpoint shapes actually used by the screens ----
export const api = {
  health: () => get('/api/health'),
  // ⚠️ cash / portfolio / orders WERE HERE and are gone (7 Dec 2026). They
  // fed the account screen and the order-history tree, both of which went
  // with the signals-only change: a balance, a position and an order are
  // ledger entries, not signals. The endpoints still exist server-side and
  // are read-only GETs — this is the client choosing not to read the
  // account, not a capability being removed. The web dashboard dropped the
  // same three from its own loader.
  autoStatus: () => get('/api/auto/status'),
  compare: () => get('/api/strategy/compare'),
  exitConfig: () => get('/api/exit-config'),
  outcomes: (limit = 40) => get(`/api/picks/outcomes?limit=${limit}`),

  /**
   * The Calls screen's whole payload: S1/S2/S3 long calls, S4 shorts, S5,
   * the daily setups screens, and each long call's trade plan and replayed
   * odds — all from ONE scan. Calling the engines separately would pull the
   * same tickers from Yahoo four times for one view.
   *
   * ⚠️ 90s, not the 20s default. A cold build rescans the universe: ~7s for
   * the Nasdaq-100 and ~35s for the curated 472. The server caches for
   * REC_TTL_SEC (900) and rebuilds lazily under a lock, so a warm fetch is
   * milliseconds — but the first one after a restart is not, and aborting it
   * at 20s showed an empty screen while the scan it had already paid for
   * completed on the server.
   */
  recommendations: (universe = 'ndx100', refresh = false) =>
    get(`/api/recommendations?universe=${universe}${refresh ? '&refresh=true' : ''}`,
        90000),
  notifications: () => get('/api/notifications'),
  pushKey: () => get('/api/push/key'),
  pushSubscribe: (sub: any) => post('/api/push/subscribe', sub),
  pushTest: () => post('/api/push/test'),
};
