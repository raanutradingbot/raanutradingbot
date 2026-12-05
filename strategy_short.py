"""
strategy_short.py — S4 Breakdown Short (DISPLAY ONLY, UNVALIDATED)
===================================================================
Scores short candidates on daily Yahoo Finance OHLCV, 0-100, mirroring
strategy.py's long model rather than inventing a new shape. A score >= 60
with `downtrend == True` is a short CALL to look at — never an order.

Two things about this file that must not be quietly dropped:

  1. NOTHING HERE HAS BEEN BACKTESTED. Every other engine in this project
     earned its place in CLAUDE.md by surviving backtest.py's walk-forward
     and both-halves split. This one has not been run through either. It is
     a screen that mirrors a model which itself has never beaten SPY
     buy-and-hold, inverted onto a side where losses are unbounded. Treat
     its output as "look at this", not "this works". `VALIDATED = False`
     below is read by the API and printed in the dashboard for that reason.

  2. IT IS STRUCTURALLY DISPLAY-ONLY. auto_trader.py does not import this
     module, and no order path calls it. That is the safety property, not
     the UI — a short can lose more than the position, and neither the ATR
     stops in profit_monitor.py nor the risk sizing in kelly.py model
     unbounded loss. Wiring this to orders means reworking both first.

The mirror, component by component (same weights as S1, so the two sides
stay comparable on one screen):

  HARD DOWNTREND GATE — price < EMA200, EMA50 < EMA200, EMA50 falling.
  Outside it the score is capped at DOWNTREND_SCORE_CAP so a short can
  never be actionable in an uptrend. This is the mirror of the long gate
  that kills falling knives: shorting strength is the same mistake with
  the sign flipped, and it is the more expensive one.

  Among downtrending stocks, favour a RALLY INTO RESISTANCE — price that
  has bounced back up toward its falling 20-EMA with RSI in the 45-60
  zone — over names that have already collapsed. A deeply oversold stock
  is where shorts get squeezed, so RSI < 28 is penalised exactly as
  RSI > 72 is penalised on the long side.
"""

import logging
from typing import Optional

import numpy as np
import pandas as pd

from strategy import (
    rsi, ema, macd, bollinger, roc,
    atr_pct_from_df, fetch_ohlc, benchmark_return_3m, _fractal_swings,
)

log = logging.getLogger("raanu.strategy_short")

# Mirror of strategy.UPTREND_SCORE_CAP — a stock that is NOT in a confirmed
# downtrend can never reach the actionable threshold as a short.
DOWNTREND_SCORE_CAP = 45

# Read by /api/recommendations and shown in the dashboard. Flip this to True
# only after backtest.py has run this engine through --robustness and the
# result is written into CLAUDE.md, the way every other strategy earned it.
VALIDATED = False


# ---------- STRUCTURE: the mirror pocket ----------
def breakdown_pocket(high: pd.Series, low: pd.Series, close: pd.Series,
                     lookback: int = 80, k: int = 5) -> Optional[dict]:
    """
    Mirror of strategy.golden_pocket() for the short side.

    Finds the last DOWN-impulse (fractal swing high -> lower swing low) and
    reports how far price has retraced back UP into it. Inside a downtrend,
    price rallying into the 0.618-0.786 pocket of the last leg down and
    rolling over is the highest-conviction short entry, for the same
    structural reason the long version is the best long entry.

    Returns swing_high, swing_low, gp_lo, gp_hi, ote_lo, in_pocket, in_ote,
    retrace (fraction of the down-leg given back). None if no valid recent
    down-impulse exists.
    """
    if len(close) < lookback:
        lookback = len(close)
    if lookback < 2 * k + 5:
        return None

    h = high.iloc[-lookback:].to_numpy(dtype=float)
    l = low.iloc[-lookback:].to_numpy(dtype=float)
    hi_idx, lo_idx = _fractal_swings(h, l, k)
    if not hi_idx or not lo_idx:
        return None

    # Most recent confirmed swing low, and the highest swing high before it —
    # the exact mirror of taking the last swing high and the lowest low before.
    idx_l = lo_idx[-1]
    price_l = float(l[idx_l])
    prior_highs = [i for i in hi_idx if i < idx_l]
    if not prior_highs:
        return None
    idx_h = max(prior_highs, key=lambda i: h[i])
    price_h = float(h[idx_h])

    span = price_h - price_l
    if span <= 0:
        return None

    last = float(close.iloc[-1])
    # Fraction of the down-leg retraced upward. 0 = still at the low,
    # 1 = back at the high that started the leg.
    retrace = (last - price_l) / span

    gp_lo = price_l + 0.618 * span      # shallow edge of the pocket
    gp_hi = price_l + 0.786 * span      # deep edge
    ote_lo = price_l + 0.50 * span

    return {
        "swing_high": round(price_h, 2),
        "swing_low": round(price_l, 2),
        "gp_lo": round(gp_lo, 2),
        "gp_hi": round(gp_hi, 2),
        "ote_lo": round(ote_lo, 2),
        "in_pocket": bool(gp_lo <= last <= gp_hi),
        "in_ote": bool(ote_lo <= last < gp_lo),
        "retrace": round(retrace, 3),
    }


# ---------- SCORING ----------
def _empty(ticker: str, reason: str, err: str) -> dict:
    return {"ticker": ticker, "ok": False, "score": 0, "reasons": [reason],
            "error": err, "downtrend": False, "strategy": "s4",
            "side": "short", "executable": False}


def _score_core_short(ticker: str, df: Optional[pd.DataFrame],
                      bench_ret_3m: Optional[float] = None) -> dict:
    """Score one ticker as a short candidate from pre-fetched daily OHLCV."""
    if df is None or len(df) < 60:
        return _empty(ticker, "Insufficient history (<60 bars)", "short series")

    close = df["Close"].dropna()
    if len(close) < 60:
        return _empty(ticker, "Insufficient history (<60 bars)", "short series")
    vol = df["Volume"].dropna() if "Volume" in df.columns else None
    atr_pct = atr_pct_from_df(df)
    high = df["High"].dropna() if "High" in df.columns else close
    low = df["Low"].dropna() if "Low" in df.columns else close

    last = float(close.iloc[-1])

    # ── indicators ──────────────────────────────────────────────────────────
    r_series = rsi(close)
    r_last = float(r_series.iloc[-1]) if not np.isnan(r_series.iloc[-1]) else 50.0

    macd_line, signal_line, hist = macd(close)
    macd_last = float(macd_line.iloc[-1])
    sig_last = float(signal_line.iloc[-1])
    hist_last = float(hist.iloc[-1])
    hist_prev = float(hist.iloc[-2]) if len(hist) >= 2 else hist_last

    e20_series = ema(close, 20)
    e50_series = ema(close, 50)
    e20 = float(e20_series.iloc[-1])
    e50 = float(e50_series.iloc[-1])
    e50_prev = float(e50_series.iloc[-11]) if len(e50_series) >= 11 else float(e50_series.iloc[0])
    long_period = 200 if len(close) >= 200 else max(50, len(close) // 2)
    e200 = float(ema(close, long_period).iloc[-1])

    _, _, bb_hi_s = bollinger(close)
    bb_hi = float(bb_hi_s.iloc[-1])

    mom_1m = roc(close, 21)
    mom_3m = roc(close, 63)
    # Relative WEAKNESS: negative means lagging SPY, which is what we want.
    rel = (mom_3m - bench_ret_3m) if bench_ret_3m is not None else None
    dist_e20 = (last / e20 - 1.0) if e20 else 0.0   # -ve = below the 20-EMA

    # ── HARD DOWNTREND GATE ─────────────────────────────────────────────────
    e50_falling = e50 < e50_prev
    downtrend = (last < e200) and (e50 < e200) and e50_falling

    score = 0
    reasons: list[str] = []

    # 1) Trend structure — max 20
    if downtrend:
        score += 14
        reasons.append(f"Confirmed downtrend — price < EMA{long_period}, EMA50 falling")
        if last < e50:
            score += 6
            reasons.append("Price below EMA50 — no reclaim yet")
    else:
        if last >= e200:
            reasons.append(f"Above EMA{long_period} — not a downtrend")
        elif e50 <= e200:
            reasons.append("EMA50 above long EMA — not a downtrend")
        else:
            reasons.append("EMA50 not falling — downtrend unconfirmed")

    # 2) Momentum — max 15. Scaled by how hard it has fallen over 3 months.
    if mom_3m <= -0.30:
        score += 15; reasons.append(f"3M momentum {mom_3m*100:.0f}% — heavy decline")
    elif mom_3m <= -0.15:
        score += 11; reasons.append(f"3M momentum {mom_3m*100:.0f}%")
    elif mom_3m <= -0.05:
        score += 7;  reasons.append(f"3M momentum {mom_3m*100:.0f}%")
    elif mom_3m < 0:
        score += 3
    else:
        reasons.append(f"3M momentum {mom_3m*100:+.0f}% — still rising")

    # 3) Relative weakness vs SPY — max 12. Only rewards LAGGING the market.
    if rel is not None:
        if rel <= -0.20:
            score += 12; reasons.append(f"Lagging SPY by {abs(rel)*100:.0f}pp over 3M")
        elif rel <= -0.10:
            score += 9;  reasons.append(f"Lagging SPY by {abs(rel)*100:.0f}pp over 3M")
        elif rel <= -0.03:
            score += 5;  reasons.append(f"Lagging SPY by {abs(rel)*100:.0f}pp over 3M")
        elif rel < 0:
            score += 2
        else:
            reasons.append(f"Beating SPY by {rel*100:.0f}pp — wrong side for a short")

    # 4) MACD regime — max 10
    if macd_last < sig_last:
        score += 6
        reasons.append("MACD bearish")
        if hist_prev >= 0 and hist_last < 0:
            score += 4
            reasons.append("Fresh bearish MACD crossover")
        elif hist_last < hist_prev:
            score += 2
            reasons.append("MACD histogram falling")
    else:
        reasons.append("MACD still bullish")

    # 5) Rally quality (RSI zone) — max 15. The mirror of pullback quality.
    #    45-60 is a bounce into resistance, which is where a short is entered.
    #    Below 28 is a stock that has already collapsed — that is where shorts
    #    get squeezed, and it is penalised exactly as RSI>72 is on the long side.
    if 45 <= r_last <= 60:
        score += 15; reasons.append(f"RSI {r_last:.0f} — rallied into resistance")
    elif 60 < r_last <= 68:
        score += 11; reasons.append(f"RSI {r_last:.0f} — strong bounce in a downtrend")
    elif 38 <= r_last < 45:
        score += 8;  reasons.append(f"RSI {r_last:.0f} — shallow bounce")
    elif 28 <= r_last < 38:
        score += 3;  reasons.append(f"RSI {r_last:.0f} — little bounce to sell into")
    elif r_last < 28:
        score -= 6;  reasons.append(f"RSI {r_last:.0f} — oversold, squeeze risk")
    else:
        reasons.append(f"RSI {r_last:.0f} — overbought, trend may be turning")

    # 6) Proximity to the 20-EMA — max 10. Mirror of pulled-back-to-support:
    #    we want price back UP at a falling 20-EMA, not extended far below it.
    if -0.02 <= dist_e20 <= 0.04:
        score += 10; reasons.append("At the falling 20-EMA — resistance retest")
    elif 0.04 < dist_e20 <= 0.09:
        score += 6;  reasons.append(f"{dist_e20*100:.0f}% above the 20-EMA")
    elif -0.06 <= dist_e20 < -0.02:
        score += 5;  reasons.append(f"{abs(dist_e20)*100:.0f}% below the 20-EMA")
    elif dist_e20 < -0.12:
        score -= 5;  reasons.append(f"{abs(dist_e20)*100:.0f}% below the 20-EMA — extended, chasing")
    else:
        score += 2

    # 7) Volume / structure — max 10
    try:
        if vol is not None and len(vol) >= 20:
            v_last = float(vol.iloc[-1])
            v_avg = float(vol.iloc[-20:].mean())
            down_day = float(close.iloc[-1]) < float(close.iloc[-2])
            if down_day and v_avg and v_last > 1.2 * v_avg:
                score += 6
                reasons.append("Down day on above-average volume")
            elif v_avg and v_last > v_avg:
                score += 2
        # Failing below the recent high is the mirror of holding above the low.
        wk_high = float(high.iloc[-5:].max())
        if wk_high and last < wk_high * 0.985:
            score += 4
            reasons.append("Rejected from the weekly high")
    except Exception:
        pass

    # 8) Fib pocket of the last down-impulse — max 12. Only inside a downtrend,
    #    mirroring the long side's restriction.
    bp = None
    try:
        bp = breakdown_pocket(high, low, close)
    except Exception:
        bp = None
    if bp and downtrend:
        if bp["in_pocket"]:
            score += 12
            reasons.append(f"In Fib pocket of the last leg down ({bp['gp_lo']}-{bp['gp_hi']})")
        elif bp["in_ote"]:
            score += 5
            reasons.append("In optimal short zone (0.5-0.62 retrace)")

    score = int(max(0, min(100, score)))

    # Enforce the gate: no short is actionable outside a confirmed downtrend.
    if not downtrend:
        score = min(score, DOWNTREND_SCORE_CAP)

    return {
        "ticker": ticker,
        "price": last,
        "rsi": round(r_last, 2),
        "macd": round(macd_last, 4),
        "macd_signal": round(sig_last, 4),
        "ema20": round(e20, 2),
        "ema50": round(e50, 2),
        "ema_long": round(e200, 2),
        "bb_high": round(bb_hi, 2),
        "mom_1m": round(mom_1m * 100, 1),
        "mom_3m": round(mom_3m * 100, 1),
        # Kept under the same key the long engines use so one table can render
        # both sides. Negative is the favourable direction for a short.
        "rel_strength": round(rel * 100, 1) if rel is not None else None,
        "atr_pct": atr_pct,
        "downtrend": downtrend,
        "in_pocket": bool(bp["in_pocket"]) if bp else False,
        "swing_high": bp["swing_high"] if bp else None,
        "swing_low": bp["swing_low"] if bp else None,
        "fib_retrace": bp["retrace"] if bp else None,
        "score": score,
        "reasons": reasons,
        "strategy": "s4",
        "side": "short",
        # Read by the dashboard. No order path consumes this module at all, so
        # this flag documents the intent rather than enforcing it — the
        # enforcement is that auto_trader.py never imports strategy_short.
        "executable": False,
        "validated": VALIDATED,
        "ok": True,
        "error": None,
    }


def score_from_df_short(ticker: str, df: pd.DataFrame,
                        bench_ret_3m: Optional[float] = None) -> dict:
    """Score a short candidate from a pre-fetched OHLCV DataFrame."""
    return _score_core_short(ticker, df, bench_ret_3m)


def score_ticker_short(ticker: str, bench_ret_3m: Optional[float] = None) -> dict:
    """Download daily OHLCV and score one ticker as a short candidate."""
    df = fetch_ohlc(ticker)
    if bench_ret_3m is None:
        bench_ret_3m = benchmark_return_3m()
    return _score_core_short(ticker, df, bench_ret_3m)


if __name__ == "__main__":
    import sys
    bench = benchmark_return_3m()
    print(f"SPY 3M benchmark: {bench*100:.1f}%" if bench is not None else "benchmark unavailable")
    for t in (sys.argv[1:] or ["INTC", "PFE", "NKE", "WBA", "AAPL"]):
        r = score_ticker_short(t, bench)
        print(f"{r['ticker']:6} score={r.get('score'):3}  down={r.get('downtrend')}  "
              f"rsi={r.get('rsi')}  reasons={r.get('reasons')}")
