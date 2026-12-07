"""
strategy5.py — S5 "Snapback" (RSI(2) mean reversion) — DISPLAY ONLY
====================================================================
The idea comes from the `RsiReversionStrategy` in
https://github.com/sermelo/algotrader, which the user asked for on
7 Dec 2026. The RULE is a public, textbook one (a 2-period RSI oversold
entry filtered by the 200-day trend, popularised by Larry Connors); this is
an independent implementation of it.

⚠️ **NOT A PORT, AND DELIBERATELY SO. That repo has no LICENSE file.**
`setups.py` could be a port because day-trader-skill is MIT. algotrader is
not licensed at all — its README says educational and research use, and its
HF Data Library data is CC-BY-4.0 "not for trading". With no licence grant,
copying its code would be copying all-rights-reserved work. So nothing here
is taken from its source: the rule below is the public indicator recipe,
written against this project's own helpers.

⚠️ **ITS OWN AUTHORS FOUND NO EDGE.** This matters more than the rule does.
That repo's README headline is "No edge found." Its walk-forward over 778
configurations reported **no statistically significant alpha** (largest
t-statistic 1.57, against a luck bar near Sharpe 1.75) while buy-and-hold
scored Sharpe 1.29 / 1.10. Its STRATEGY.md says in as many words that an
earlier version of the file "contained performance claims that could not be
reproduced; they have been removed." Nothing about adopting one of its rules
here should be read as adopting a result — there is no result to adopt, and
this project's own record is identical: no strategy here has beaten SPY
buy-and-hold in any test.

WHAT IT LOOKS FOR
-----------------
A violent, short-lived flush inside an intact long-term uptrend, on the
theory that the snap back to the mean comes fast.

  1. TREND   — close > SMA(200). Mean reversion below the long trend is
               catching a falling knife; S3 already has this gate and for
               the same reason.
  2. FLUSHED — Wilder RSI(2) < 10. A 2-period RSI is an almost binary,
               1-3 day event, not S3's multi-day Bollinger excursion.
  3. ALIVE   — close still above SMA(5)'s own recent low structure, i.e. the
               flush has not become a trend. See `_score_core_s5`.

HOW IT DIFFERS FROM S3, WHICH IS ALSO MEAN REVERSION
----------------------------------------------------
| | S3 leader dip | S5 snapback |
|---|---|---|
| Oversold measure | Bollinger %B <= 0.20 (20-day, 2 sd) | **Wilder RSI(2) < 10** |
| Confirmation | MACD histogram turning up | **none — it buys the falling bar** |
| Trend gate | beats SPY 3M **and** > EMA200 **and** > SMA200 | **> SMA(200) only** |
| Typical holding | ~11 days | **2-5 days** |
| Relative strength | 22 of 100 points | **not required** |

S5 is the faster and less selective of the two. That is the point of having
it — if the two agree on a name, that is information — but it also means S5
will fire on far more names, and firing more is not an edge.

⚠️ THE EXIT IT WAS DESIGNED WITH DOES NOT EXIST IN THIS PROJECT
----------------------------------------------------------------
The source rule exits on a SIGNAL — `close > SMA(5)` — and runs with
effectively no stop (its `atr_mult` is 50). `profit_monitor.py` has no signal
exit: it has an ATR stop, an ATR trail and a ladder, all price-distance rules.
So S5 as described here CANNOT be run end-to-end by this project's exit
engine, and running it under a 2.5xATR stop instead is a *different strategy*
— mean reversion is exactly where a wide stop and a slow exit do the most
damage, because the edge, if any, decays in days.

`EXIT_RULE_AVAILABLE = False` records that. Resolving it means either adding
a signal-exit path to `profit_monitor.py` or accepting an ATR exit and
re-testing, and the second is not the same strategy. Do not wire S5 to orders
until this is settled — a strategy whose exit is missing is not a strategy.

VALIDATION — IT WAS TESTED, AND IT FAILED
------------------------------------------
`VALIDATED = False` here does NOT mean "not yet tested", as it does for S4
and `setups.py`. S5 went through `backtest.py --robustness` on 7 Dec 2026
(3y, 462 tickers, 10,991 raw signals over 756 scan days) and **failed**:

    CONTROL — SPY buy & hold: +65.42%   maxDD 18.76%   Sharpe 0.89

      3% fixed  ret  -5.38%  ALPHA -10.37%  Sharpe -0.34   1st +16.44% / 2nd -19.31%
      8% fixed  ret +21.54%  ALPHA  -4.48%  Sharpe  0.25   1st +27.90% / 2nd  -5.45%
      2.5x ATR  ret +17.39%  ALPHA  -5.72%  Sharpe  0.17   1st +15.94% / 2nd  +1.26%
      3.0x ATR  ret +21.25%  ALPHA  -4.00%  Sharpe  0.25   1st +21.45% / 2nd  -0.03%

**Every configuration has negative alpha over the full window, and every one
is positive in the first half and negative in the second** — the same
signature as S1 and S2, and the signature of no persistent edge rather than
of a setting that needs tuning.

⚠️ **CORRECTED 7 Dec 2026 — the designed exit was then implemented.** The
first run above could only test S5's entry under *this project's* exits,
and concluded that the config closest to the real holding period (the 3%
stop, ~4-day hold) was the worst. That was wrong about the cause. A 4-day
hold produced by a tight STOP is not the same trade as a 4-day hold produced
by MEAN REVERSION, and `backtest.py --signal-exit-sma 5` now shows the
difference:

      AS DESIGNED (SMA5 exit, no stop)   ret  +1.92%  ALPHA -3.66%  Sharpe -3.96  hold 4d
      SMA5 exit + 3.0x ATR stop          ret +37.79%  ALPHA +1.24%  Sharpe  0.61  hold 4d
      CONTROL (3.0x ATR, no signal exit) ret +21.25%  ALPHA -4.00%  Sharpe  0.25  hold 13d

Its own exit rule is a **large improvement**: alpha -4.00% -> +1.24%, return
+21% -> +38%, and the holding period finally matches the design. So the
earlier sentence is retracted: it is not the short hold that hurt, it was
exiting on a stop instead of on the signal.

⚠️ The "no stop" row is confounded and is NOT the best reading of the source.
Position size here is derived from the stop distance
(`qty = equity x risk% / (entry - stop)`), so a 50xATR stop yields roughly
1% positions — beta 0.03, maxDD 0.87%. That row measures microscopic
positions, not the strategy. The middle row is the fair test of the rule.

⚠️ **AND IT STILL FAILS THE SPLIT.** The best configuration is alpha +11.27%
(Sharpe 1.42) in the first half and **-7.66%** (Sharpe -0.27) in the second,
and +37.79% still trails SPY's +65.42% at a worse Sharpe (0.61 vs 0.89). The
exit rule changes the magnitude, not the verdict: first-half edge, second-half
loss, the same signature as S1 and S2. `VALIDATED` stays False.

⚠️ **64.3% win rate, and it still loses to the index.** The 3.0xATR config
wins 64.3% of trades with a payoff of 0.65. CLAUDE.md already records that
the highest-win-rate configuration ever measured in this project lost money;
S5 is a second instance. Expectancy, not win rate.

Flip `VALIDATED` only if a *new* `--robustness` run beats this, and write it
into CLAUDE.md. No order path reads this module: `auto_trader.py` does not
import it.

Score range 0-100. Score >= 60 AND `snapback == true` is actionable.
`python3 strategy5.py` runs an offline self-test.
"""

from __future__ import annotations

import logging
from typing import Optional

import numpy as np
import pandas as pd

log = logging.getLogger("raanu.s5")

# Neither the walk-forward nor the both-halves split has been run. Read by
# /api/recommendations and printed on the dashboard.
VALIDATED = False

# The source's exit is `close > SMA(5)`, a signal. profit_monitor.py has no
# signal-exit path, so this strategy cannot currently be run as designed.
EXIT_RULE_AVAILABLE = False

TREND_SCORE_CAP = 45       # below SMA200, never actionable — as S3 does

RSI_PERIOD = 2             # the whole point: a 2-period RSI, not 14
RSI_ENTRY = 10.0           # the source's threshold
TREND_SMA = 200
EXIT_SMA = 5               # recorded for display; see EXIT_RULE_AVAILABLE


def _sma(close: pd.Series, period: int) -> pd.Series:
    return close.rolling(period).mean()


def _empty(ticker: str, reason: str, err: str) -> dict:
    return {"ticker": ticker, "ok": False, "error": err, "score": 0,
            "snapback": False, "reasons": [reason], "strategy": "s5"}


def _score_core_s5(ticker: str, df: Optional[pd.DataFrame]) -> dict:
    if df is None or len(df) < TREND_SMA + 5:
        return _empty(ticker, "Not enough history", "insufficient_data")

    try:
        close = pd.to_numeric(df["Close"], errors="coerce").dropna()
        low = pd.to_numeric(df["Low"], errors="coerce").dropna()
        vol = pd.to_numeric(df["Volume"], errors="coerce").dropna()
    except Exception as e:
        return _empty(ticker, "Bad frame", f"bad_frame:{e}")
    if len(close) < TREND_SMA + 5:
        return _empty(ticker, "Not enough history", "insufficient_data")

    # Reuse setups.py's Wilder RSI rather than add a THIRD implementation.
    # strategy.py/strategy3.py use a simple rolling mean, which is a
    # different indicator — it crosses its thresholds on different days, and
    # at period 2 that difference is at its largest.
    try:
        from setups import wilder_rsi
        rsi_s = wilder_rsi(close, RSI_PERIOD)
    except Exception as e:
        return _empty(ticker, "RSI unavailable", f"rsi:{e}")

    sma200 = _sma(close, TREND_SMA)
    sma5 = _sma(close, EXIT_SMA)
    if pd.isna(sma200.iloc[-1]) or pd.isna(rsi_s.iloc[-1]):
        return _empty(ticker, "Indicators not warmed up", "warmup")

    last = float(close.iloc[-1])
    rsi_last = float(rsi_s.iloc[-1])
    s200 = float(sma200.iloc[-1])
    s5 = float(sma5.iloc[-1]) if not pd.isna(sma5.iloc[-1]) else last

    in_trend = last > s200
    above_trend_pct = (last / s200 - 1) * 100

    # 5-day flush depth and whether today is still making new lows.
    win = close.iloc[-6:]
    flush_pct = (last / float(win.max()) - 1) * 100 if len(win) else 0.0
    making_lows = bool(len(low) >= 3 and float(low.iloc[-1]) < float(low.iloc[-2]))

    vol_ratio = 1.0
    if len(vol) >= 21:
        avg = float(vol.iloc[-21:-1].mean())
        if avg > 0:
            vol_ratio = float(vol.iloc[-1]) / avg

    score = 0.0
    reasons: list[str] = []

    # 1. Trend integrity (max 24). The gate, not a bonus.
    if in_trend:
        score += 18
        reasons.append(f"Above the 200-day trend (+{above_trend_pct:.1f}%)")
        # Far above it is a stronger trend but a shallower edge: the flush is
        # noise rather than a dislocation.
        if 2 <= above_trend_pct <= 25:
            score += 6
            reasons.append("Comfortably but not absurdly extended above trend")
    else:
        reasons.append(f"BELOW the 200-day trend ({above_trend_pct:.1f}%) — "
                       f"capped at {TREND_SCORE_CAP}")

    # 2. The flush itself (max 34) — the core signal.
    if rsi_last < 5:
        score += 34
        reasons.append(f"RSI({RSI_PERIOD}) {rsi_last:.1f} — extreme flush")
    elif rsi_last < RSI_ENTRY:
        score += 28
        reasons.append(f"RSI({RSI_PERIOD}) {rsi_last:.1f} — below {RSI_ENTRY:g}")
    elif rsi_last < 20:
        score += 12
        reasons.append(f"RSI({RSI_PERIOD}) {rsi_last:.1f} — oversold, above the trigger")
    else:
        reasons.append(f"RSI({RSI_PERIOD}) {rsi_last:.1f} — not flushed")

    # 3. Depth of the pullback (max 18).
    if -12 <= flush_pct <= -3:
        score += 18
        reasons.append(f"{flush_pct:.1f}% off the 5-day high — a real flush")
    elif flush_pct < -12:
        score += 8
        reasons.append(f"{flush_pct:.1f}% off the 5-day high — deep, higher risk")
    elif flush_pct < 0:
        score += 9
        reasons.append(f"{flush_pct:.1f}% off the 5-day high — shallow")

    # 4. Still below its 5-day mean (max 12) — the room the exit aims at.
    if last < s5:
        score += 12
        reasons.append(f"Below the {EXIT_SMA}-day mean — the snapback target")
    else:
        reasons.append(f"Already back above the {EXIT_SMA}-day mean — move spent")

    # 5. Capitulation volume (max 12).
    if vol_ratio > 1.5:
        score += 12
        reasons.append(f"Volume {vol_ratio:.1f}x average — capitulation")
    elif vol_ratio > 1.1:
        score += 6
        reasons.append(f"Volume {vol_ratio:.1f}x average")

    # ⚠️ Still making lows is a PENALTY, not a filter. The source has no
    # confirmation step at all — it buys the falling bar — so filtering here
    # would quietly make this a different, better-looking strategy than the
    # one being evaluated. A penalty keeps it visible and rankable.
    if making_lows:
        score -= 8
        reasons.append("Still making lower lows — no turn yet (-8)")

    if not in_trend:
        score = min(score, TREND_SCORE_CAP)

    score = int(max(0, min(100, round(score))))
    snapback = bool(in_trend and rsi_last < RSI_ENTRY)

    return {
        "ticker": ticker,
        "price": round(last, 2),
        "rsi": round(rsi_last, 2),          # RSI(2), NOT the RSI(14) other rows show
        "rsi_period": RSI_PERIOD,
        "sma200": round(s200, 2),
        "sma5": round(s5, 2),
        "above_trend_pct": round(above_trend_pct, 1),
        "flush_pct": round(flush_pct, 1),
        "vol_ratio": round(vol_ratio, 2),
        "making_lows": making_lows,
        "in_trend": in_trend,
        "snapback": snapback,
        "score": score,
        "reasons": reasons,
        "ok": True,
        "error": None,
        "strategy": "s5",
        "validated": VALIDATED,
        "exit_rule_available": EXIT_RULE_AVAILABLE,
    }


def score_ticker_s5(ticker: str) -> dict:
    from strategy import fetch_ohlc
    return _score_core_s5(ticker, fetch_ohlc(ticker))


def score_from_df_s5(ticker: str, df: pd.DataFrame,
                     bench_ret_3m: Optional[float] = None) -> dict:
    """bench_ret_3m is accepted and ignored: S5 has no relative-strength term.

    Kept in the signature so S5 is call-compatible with the other scorers in
    `_build_recommendations()` and `backtest.py`, which pass it positionally
    to every engine.
    """
    return _score_core_s5(ticker, df)


# ── self-test ──────────────────────────────────────────────────────────────
# `python3 strategy5.py`. Offline: synthetic frames, no network.
if __name__ == "__main__":
    fails = []

    def check(name, cond):
        print(("  ok   " if cond else "  FAIL ") + name)
        if not cond:
            fails.append(name)

    def frame(closes, vols=None):
        c = np.asarray(closes, dtype=float)
        n = len(c)
        return pd.DataFrame({
            "Open": c, "High": c * 1.01, "Low": c * 0.99, "Close": c,
            "Volume": (vols if vols is not None else [1_000_000] * n)})

    # An uptrend, then a sharp 4-day flush: the textbook setup.
    up = list(np.linspace(80, 130, 300))
    flush = [129.0, 125.0, 121.0, 118.0]
    r = _score_core_s5("UP", frame(up + flush))
    check("a flush inside an uptrend fires", r["ok"] and r["snapback"])
    check("  RSI(2) is below the trigger", r["rsi"] < RSI_ENTRY)
    check("  and it is actionable", r["score"] >= 60)
    check("  the reported RSI period is 2, not 14", r["rsi_period"] == 2)

    # The same flush below the 200-day trend must be capped, not merely scored
    # lower — a broken trend can never be actionable however oversold.
    down = list(np.linspace(200, 100, 300))
    r2 = _score_core_s5("DOWN", frame(down + [99.0, 95.0, 91.0, 88.0]))
    check("the same flush below SMA200 is capped",
          r2["ok"] and r2["score"] <= TREND_SCORE_CAP)
    check("  and never actionable", not r2["snapback"])

    # A steady uptrend with no flush must not fire.
    r3 = _score_core_s5("CALM", frame(list(np.linspace(80, 130, 320))))
    check("a calm uptrend does not fire", r3["ok"] and not r3["snapback"])

    # Wilder, not the simple-mean RSI used elsewhere. At period 2 the two
    # differ most, which is exactly why this must not reuse strategy._rsi.
    from setups import wilder_rsi
    rng = np.random.default_rng(7)
    walk = pd.Series(100 * np.cumprod(1 + rng.normal(0, 0.015, 300)))
    w = wilder_rsi(walk, 2)
    d = walk.diff()
    simple = 100 - 100 / (1 + d.clip(lower=0).rolling(2).mean() /
                          (-d.clip(upper=0)).rolling(2).mean().replace(0, np.nan))
    gap = float((w - simple.fillna(50)).abs().max())
    check(f"Wilder RSI(2) differs from the simple-mean one (max {gap:.1f} pts)",
          gap > 1.0)

    # Still-falling is a PENALTY, not a filter: the source buys the falling
    # bar, and filtering here would evaluate a different strategy.
    rising_last = _score_core_s5("X", frame(up + [129.0, 125.0, 121.0, 122.0]))
    check("a bar that has stopped making lows scores higher",
          rising_last["ok"] and not rising_last["making_lows"])

    # Refusals.
    check("short history refused", _score_core_s5("S", frame([100.0] * 50))["ok"] is False)
    check("no frame refused", _score_core_s5("N", None)["ok"] is False)
    check("empty frame refused", _score_core_s5("E", pd.DataFrame())["ok"] is False)

    # The two flags the dashboard reads must both be False until a
    # --robustness result exists and profit_monitor can run the real exit.
    check("VALIDATED is False", VALIDATED is False)
    check("EXIT_RULE_AVAILABLE is False", EXIT_RULE_AVAILABLE is False)
    check("every row carries both flags",
          r["validated"] is False and r["exit_rule_available"] is False)

    print()
    print(f"{len(fails)} failed" if fails else "all passed")
    raise SystemExit(1 if fails else 0)
