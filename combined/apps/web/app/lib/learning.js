// Continuous strategy learning: weekly walk-forward re-backtest of all
// candidate strategies on Nasdaq-100 daily bars. Signal at close, entry
// next open, stop 1.5xATR, target 2R, 20-day time stop, max 8 positions,
// 0.5% risk/trade, 5bps cost+slippage each side. Train = first year,
// test = second year (out-of-sample). A challenger is promoted ONLY if it
// beats the current winner out-of-sample on return AND profit factor,
// without much worse drawdown and with enough trades. No overfitting:
// parameters are fixed in code; stability is reported, never auto-tuned.
import { NDX100 } from './signals.js';

const r2 = x => Math.round(x * 100) / 100;

async function fetchBars(t) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(t)}?range=3y&interval=1d`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, next: { revalidate: 86400 } });
  if (!res.ok) throw new Error(t + ' ' + res.status);
  const j = await res.json(), r = j.chart.result[0], q = r.indicators.quote[0];
  const rows = [];
  for (let i = 0; i < r.timestamp.length; i++) {
    if (q.close[i] == null || q.open[i] == null) continue;
    rows.push({ d: new Date(r.timestamp[i] * 1000).toISOString().slice(0, 10),
      o: q.open[i], h: q.high[i], l: q.low[i], c: q.close[i], v: q.volume[i] || 0 });
  }
  return rows;
}

function indicators(rows) {
  const n = rows.length, c = rows.map(r => r.c);
  const ema = (span) => { const k = 2 / (span + 1), out = [c[0]];
    for (let i = 1; i < n; i++) out.push(c[i] * k + out[i - 1] * (1 - k)); return out; };
  const e20 = ema(20), e50 = ema(50), e200 = ema(200);
  // Wilder-style RSI (ewm alpha 1/14 on gains/losses, matches python)
  const rsi = new Array(n).fill(50); let ag = 0, al = 0;
  for (let i = 1; i < n; i++) { const d = c[i] - c[i - 1];
    ag = (d > 0 ? d : 0) / 14 + ag * 13 / 14; al = (d < 0 ? -d : 0) / 14 + al * 13 / 14;
    rsi[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al); }
  const atr = new Array(n).fill(0);
  for (let i = 1; i < n; i++) { let s = 0, m = 0;
    for (let j = Math.max(1, i - 13); j <= i; j++) {
      s += Math.max(rows[j].h - rows[j].l, Math.abs(rows[j].h - c[j - 1]), Math.abs(rows[j].l - c[j - 1])); m++; }
    atr[i] = s / m; }
  return rows.map((r, i) => ({ ...r, e20: e20[i], e50: e50[i], e200: e200[i], rsi: rsi[i], atr: atr[i],
    ret20: i >= 20 ? c[i] / c[i - 20] - 1 : 0,
    hi20: i >= 20 ? Math.max(...rows.slice(i - 20, i).map(x => x.h)) : Infinity,
    volavg: i >= 20 ? rows.slice(i - 20, i).reduce((a, x) => a + x.v, 0) / 20 : 0,
    earnSpike: i >= 3 && [0, 1, 2].some(k => Math.abs(c[i - k] / c[i - k - 1] - 1) > 0.07),
  }));
}

// Strategy signal functions: (bar, ctx) -> side 1/-1/0. ctx: {rs20, vix, qqqUp}
export const STRATEGIES = [
  { id: 'winner', name: 'Momentum + RSI 50–65 (current)', side: 1,
    sig: b => b.c > b.e50 && b.e50 > b.e200 && b.ret20 > 0.10 && b.c > b.e20 && b.rsi >= 50 && b.rsi <= 65 },
  { id: 'breakoutMom', name: 'Breakout + Momentum', side: 1,
    sig: b => b.c > b.e50 && b.e50 > b.e200 && b.c > b.hi20 && b.v > 1.2 * b.volavg && b.ret20 > 0.05 },
  { id: 'composite', name: 'FULL composite (mom/break+RSI+RS+vol+VIX+trend+no-earn)', side: 1,
    sig: (b, x) => b.c > b.e50 && b.e50 > b.e200 && b.c > b.e20 && b.rsi >= 50 && b.rsi <= 65 &&
      (b.ret20 > 0.10 || (b.c > b.hi20 && b.ret20 > 0.05)) && x.rs20 > 0 &&
      b.v > 0.8 * b.volavg && x.vix < 25 && x.qqqUp && !b.earnSpike },
  { id: 'compositeRS', name: 'Composite +RS>QQQ only', side: 1,
    sig: (b, x) => b.c > b.e50 && b.e50 > b.e200 && b.c > b.e20 && b.rsi >= 50 && b.rsi <= 65 &&
      (b.ret20 > 0.10 || (b.c > b.hi20 && b.ret20 > 0.05)) && x.rs20 > 0 },
  { id: 'buyzone', name: 'Buy-zone pullback (old)', side: 1,
    sig: b => { const dist = b.c / b.e20 - 1;
      return b.c > b.e50 && b.e50 > b.e200 && dist >= -0.01 && dist <= 0.015 && b.rsi >= 35 && b.rsi <= 62; } },
  { id: 'shortBreak', name: 'Short breakdown (paper watch)', side: -1,
    sig: b => b.c < b.e50 && b.e50 < b.e200 && b.rsi >= 40 && b.rsi <= 60 &&
      Math.abs(b.c / b.e20 - 1) <= 0.015 },
];

function simulate(data, strat, start, end) {
  // data: Map ticker -> bars[] with ctx merged. Dates union in [start,end].
  const dates = [...new Set([...data.values()].flatMap(bs => bs.map(b => b.d)))]
    .filter(d => d >= start && d <= end).sort();
  const byDate = new Map(); // ticker -> Map date->bar (built once outside ideally)
  for (const [t, bs] of data) byDate.set(t, new Map(bs.map(b => [b.d, b])));
  let eq = 100000; const curve = [], pos = new Map(), pnls = []; let pending = [];
  for (const date of dates) {
    for (const [t, p] of [...pos]) {
      const b = byDate.get(t).get(date); if (!b) continue;
      let exit = null;
      if (p.side === 1) { if (b.o <= p.stop) exit = b.o; else if (b.l <= p.stop) exit = p.stop; else if (b.h >= p.target) exit = p.target; }
      else { if (b.o >= p.stop) exit = b.o; else if (b.h >= p.stop) exit = p.stop; else if (b.l <= p.target) exit = p.target; }
      if (exit == null && p.days >= 20) exit = b.o;
      if (exit != null) { const pnl = p.side * (exit - p.entry) * p.shares - 0.0005 * exit * p.shares;
        eq += pnl; pnls.push(pnl); pos.delete(t); } else p.days++;
    }
    for (const [t, atr] of pending) {
      if (pos.has(t) || pos.size >= 8) continue;
      const b = byDate.get(t).get(date); if (!b || !(atr > 0)) continue;
      const side = strat.side, entry = b.o * (1 + side * 0.0005), risk = 1.5 * atr;
      const shares = Math.min(eq * 0.005 / risk, eq * 0.15 / entry);
      if (shares < 1) continue;
      eq -= 0.0005 * entry * shares;
      pos.set(t, { side, entry, shares, stop: entry - side * risk, target: entry + side * 2 * risk, days: 0 });
    }
    pending = [];
    let open = 0;
    for (const [t, p] of pos) { const b = byDate.get(t).get(date);
      if (b) open += p.side * (b.c - p.entry) * p.shares; }
    curve.push(eq + open);
    for (const [t, bs] of data) { const b = byDate.get(t).get(date);
      if (b && b.atr > 0 && strat.sig(b, b.ctx)) pending.push([t, b.atr]); }
  }
  const final = curve.length ? curve[curve.length - 1] : eq;
  let peak = -Infinity, dd = 0;
  for (const v of curve) { peak = Math.max(peak, v); dd = Math.min(dd, v / peak - 1); }
  const rets = curve.slice(1).map((v, i) => v / curve[i] - 1);
  const mean = rets.reduce((a, b) => a + b, 0) / (rets.length || 1);
  const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length || 1));
  const wins = pnls.filter(x => x > 0), losses = pnls.filter(x => x < 0);
  return { returnPct: r2((final / 100000 - 1) * 100), trades: pnls.length,
    winPct: pnls.length ? r2(100 * wins.length / pnls.length) : 0,
    profitFactor: losses.length ? r2(wins.reduce((a, b) => a + b, 0) / Math.abs(losses.reduce((a, b) => a + b, 0))) : 0,
    sharpe: sd > 0 ? r2(mean / sd * Math.sqrt(252)) : 0, maxDdPct: r2(dd * 100) };
}

export async function runLearning() {
  const tickers = [...NDX100, 'QQQ', '^VIX'];
  const raw = new Map(); let failed = 0;
  for (let i = 0; i < tickers.length; i += 20) {
    const batch = await Promise.allSettled(tickers.slice(i, i + 20).map(async t => [t, await fetchBars(t)]));
    for (const b of batch) { if (b.status === 'fulfilled' && b.value[1].length > 300) raw.set(b.value[0], indicators(b.value[1])); else failed++; }
  }
  const qqq = raw.get('QQQ'), vix = raw.get('^VIX');
  if (!qqq) throw new Error('QQQ data unavailable');
  const qByDate = new Map(qqq.map(b => [b.d, b]));
  const vByDate = new Map((vix || []).map(b => [b.d, b.c]));
  const data = new Map();
  for (const [t, bs] of raw) {
    if (t === 'QQQ' || t === '^VIX') continue;
    let lastVix = 20;
    for (const b of bs) { const q = qByDate.get(b.d);
      if (vByDate.has(b.d)) lastVix = vByDate.get(b.d);
      b.ctx = { rs20: q ? b.ret20 - q.ret20 : 0, vix: lastVix, qqqUp: q ? q.c > q.e200 : false }; }
    data.set(t, bs);
  }
  const end = qqq[qqq.length - 1].d;
  const d = new Date(end + 'T12:00:00Z');
  const start = new Date(d); start.setFullYear(start.getFullYear() - 2);
  const mid = new Date(d); mid.setFullYear(mid.getFullYear() - 1);
  const iso = x => x.toISOString().slice(0, 10);
  const scoreboard = STRATEGIES.map(s => ({
    id: s.id, name: s.name,
    train: simulate(data, s, iso(start), iso(mid)),
    test: simulate(data, s, iso(mid), end),
    full: simulate(data, s, iso(start), end),
  }));
  // Parameter stability of the winner (reported, never auto-tuned):
  const stability = [];
  for (const ret of [0.08, 0.10, 0.12]) for (const [lo, hi] of [[45, 60], [50, 65], [55, 70]]) {
    const v = { side: 1, sig: b => b.c > b.e50 && b.e50 > b.e200 && b.ret20 > ret && b.c > b.e20 && b.rsi >= lo && b.rsi <= hi };
    stability.push({ ret20: ret, rsi: `${lo}–${hi}`, test: simulate(data, v, iso(mid), end) });
  }
  const winner = scoreboard.find(s => s.id === 'winner');
  const challengers = scoreboard.filter(s => s.id !== 'winner');
  const promoted = challengers.filter(s =>
    s.test.returnPct > winner.test.returnPct && s.test.profitFactor >= winner.test.profitFactor &&
    s.test.maxDdPct >= winner.test.maxDdPct - 5 && s.test.trades >= 30 &&
    s.train.returnPct > 0);
  const qStart = qqq.find(b => b.d >= iso(start));
  const lastQ = qqq[qqq.length - 1], lastVix = vix ? vix[vix.length - 1].c : null;
  return {
    asOf: end, period: { start: iso(start), mid: iso(mid), end },
    tickers: data.size, failed,
    qqqBuyHoldPct: qStart ? r2((lastQ.c / qStart.c - 1) * 100) : null,
    regime: { vix: lastVix != null ? r2(lastVix) : null,
      vixState: lastVix == null ? 'unknown' : lastVix < 20 ? 'calm' : lastVix < 25 ? 'normal' : lastVix < 30 ? 'nervous' : 'fear',
      qqqAboveEma200: lastQ.c > lastQ.e200, qqqPrice: r2(lastQ.c) },
    scoreboard, stability,
    stabilityVerdict: stability.every(s => s.test.profitFactor > 1)
      ? 'Stable: every nearby parameter set stayed profitable out-of-sample (PF > 1).'
      : 'Fragile: some nearby parameter sets lose out-of-sample — treat winner with caution.',
    promotion: promoted.length
      ? { promoted: promoted.map(s => s.id),
          note: 'Challenger beats winner out-of-sample on return + PF without worse drawdown. Review before switching execute-ready gates.' }
      : { promoted: [], note: 'No challenger beats the current winner out-of-sample. Winner stays; challengers watch-only. This is the anti-overfit rule working.' },
    rules: 'Promote only on out-of-sample evidence: test return > winner, PF ≥ winner, drawdown not >5pp worse, ≥30 test trades, train also positive. Parameters never auto-tuned.',
  };
}
