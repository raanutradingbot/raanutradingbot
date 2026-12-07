"""
timemachine.py — replay a trade before taking it
=================================================
Ported from the Time Machine in
https://github.com/Jakeschincariol/day-trader-skill (MIT), moved from its
5-minute bars onto the daily bars this project actually trades.

It answers one question for a planned trade: given this entry, this stop and
this target, how often does the target come first? It resamples the stock's
OWN past bars thousands of times and counts.

WHAT IS FAITHFUL TO THE SOURCE
  * Whole bars are resampled, not returns — all three of (high, low, close)
    come from one real past bar as ratios to that bar's previous close, so the
    intrabar shape is preserved and a stop can be hit inside a bar.
  * Drawn independently, with replacement.
  * The stop is checked BEFORE the target in the same bar, so a bar that
    touches both counts as the stop. The source calls this conservative and it
    matches `backtest.py`, where a stop also wins ties.
  * A path keeps walking after it resolves, because the closing-price
    distribution is taken over every replay.
  * `-1R` exactly on a stop, even when the path gapped straight through it. A
    real fill can be worse.
  * The verdict thresholds: COIN_FLIP 0.05, STRONG 0.15, MANY_NEITHER 0.40,
    compared against the break-even share 1/(1+R) rather than against 50%.
  * A fixed seed, so the same bars give the same answer twice.
  * It refuses below MIN_BARS of history instead of reporting from a thin pool.

WHAT NECESSARILY CHANGED, AND WHY
  * **Daily bars, and a horizon in days.** The source replays the rest of one
    session and is flat by the close. Nothing here is a day trade: S3's median
    hold is 11 days. The horizon is therefore a number of trading days.
  * **No time-of-day pooling.** The source draws bar i from slots i±2 because
    09:35 and 15:55 behave differently. A daily bar has no such slot, so the
    pool is simply every past day. One fewer source of realism, stated rather
    than hidden.
  * **The overnight gap IS included here.** The source pools bars 1..77 and so
    never models the gap. On daily bars the gap is inside the data, which
    makes this port strictly more honest about stop risk, not less.
  * **No historical re-run.** The source re-fires its opening-range rule over
    past sessions. That is what `backtest.py` already does here, properly,
    with a walk-forward and a both-halves split. A second, weaker version
    would invite the two to disagree.

⚠️ WHAT THIS IS NOT. Bars are drawn independently, so there is no volatility
clustering and no trend persistence: a real selloff is autocorrelated and this
is not. It cannot know about an earnings date, a halt or a headline. It is a
simulation, not a prediction — the source says so and it is no truer here.

⚠️ It says nothing about whether the SETUP is any good. It takes the entry,
stop and target as given and replays price. A strategy with no edge still gets
odds out of this, and no strategy here has beaten SPY buy-and-hold.
"""

from __future__ import annotations

import logging
from typing import Optional

import numpy as np
import pandas as pd

log = logging.getLogger("raanu.timemachine")

MIN_BARS = 20          # the source's MIN_SESSIONS: refuse a thin pool
DEFAULT_REPLAYS = 4000
DEFAULT_HORIZON = 20   # trading days; S3's median hold is 11
SEED = 19              # the source's default, kept so results reproduce

# Verdict thresholds, from the source.
COIN_FLIP = 0.05
STRONG = 0.15
MANY_NEITHER = 0.40


def _pool(df: pd.DataFrame, lookback: int = 250) -> Optional[np.ndarray]:
    """Past bars as (high, low, close) ratios to the previous bar's close.

    Returns an (N, 3) array, or None when there is too little usable history.
    """
    try:
        h = pd.to_numeric(df["High"], errors="coerce")
        l = pd.to_numeric(df["Low"], errors="coerce")
        c = pd.to_numeric(df["Close"], errors="coerce")
    except Exception:
        return None

    prev = c.shift(1)
    frame = pd.concat([h / prev, l / prev, c / prev], axis=1).replace(
        [np.inf, -np.inf], np.nan).dropna()
    if len(frame) < MIN_BARS:
        return None

    arr = frame.to_numpy(dtype=float)[-lookback:]
    # A ratio of zero or a low above the high is corrupt data, not a move.
    ok = (arr > 0).all(axis=1) & (arr[:, 0] >= arr[:, 1])
    arr = arr[ok]
    return arr if len(arr) >= MIN_BARS else None


def _pct(sorted_arr: np.ndarray, q: float) -> float:
    """The source's percentile: index, no interpolation."""
    n = len(sorted_arr)
    return float(sorted_arr[min(n - 1, int(q * n))])


def lean(p_target: float, p_stop: float, target_r: float) -> dict:
    """The source's verdict, thresholds and wording preserved.

    The comparison is against the break-even share 1/(1+R), NOT against 50%.
    At 2R the target only has to come first a third of the time to break even,
    so "target first 40%" is a positive result and reads like a bad one.
    """
    resolved = p_target + p_stop
    if resolved <= 0:
        return {"head": "No replay reached the target or the stop",
                "verdict": ("No replay reached the target or the stop within the "
                            "horizon: the closing price decides every one."),
                "edge_pp": None, "breakeven_share": None, "share": None}

    share = p_target / resolved
    even = 1.0 / (1.0 + target_r)
    d = share - even

    if abs(d) < COIN_FLIP:
        head = ("Close to a coin flip" if abs(target_r - 1.0) < 0.005
                else "Close to break-even")
    elif abs(d) < STRONG:
        head = "Leans toward the target" if d > 0 else "Leans toward the stop"
    else:
        head = "Strongly toward the target" if d > 0 else "Strongly toward the stop"

    if abs(target_r - 1.0) < 0.005:
        text = f"{head}: target first {p_target*100:.0f}% vs stop first {p_stop*100:.0f}%."
    else:
        # 2dp, not %g: rounding the stop to the cent makes R 1.99973 and
        # "at 1.99973R" reads like a bug in the plan rather than a cent.
        rr = f"{target_r:.2f}".rstrip("0").rstrip(".")
        text = (f"{head}: at {rr}R the target has to come first in "
                f"{even*100:.0f}% of the replays that hit one side to break even; "
                f"it did in {share*100:.0f}%.")

    return {"head": head, "verdict": text, "edge_pp": round(d * 100, 1),
            "breakeven_share": round(even, 4), "share": round(share, 4)}


def replay(df: Optional[pd.DataFrame], entry: float, stop: float, target: float,
           replays: int = DEFAULT_REPLAYS, horizon: int = DEFAULT_HORIZON,
           seed: int = SEED) -> dict:
    """Replay one planned LONG trade. Never raises; returns ok=False instead.

    Vectorised over paths: the walk is sequential in time because the price
    compounds, but every path advances together. A Python loop over paths
    would be ~10,000x slower and this runs inside a scan of 400+ tickers.
    """
    out = {"ok": False, "reason": None}

    # The source refuses an inconsistent plan rather than reporting nonsense.
    if None in (entry, stop, target):
        out["reason"] = "incomplete_plan"; return out
    entry, stop, target = float(entry), float(stop), float(target)
    if not (stop < entry < target):
        out["reason"] = "plan_not_long"; return out

    pool = _pool(df) if df is not None else None
    if pool is None:
        out["reason"] = f"need_at_least_{MIN_BARS}_bars"; return out

    risk = entry - stop
    if risk <= 0:
        out["reason"] = "non_positive_risk"; return out
    target_r = (target - entry) / risk

    H, L, C = pool[:, 0], pool[:, 1], pool[:, 2]
    rng = np.random.default_rng(seed)
    idx = rng.integers(0, len(pool), size=(replays, horizon))

    price = np.full(replays, entry, dtype=float)
    outcome = np.zeros(replays, dtype=np.int8)      # 0 open, 1 target, 2 stop

    for t in range(horizon):
        j = idx[:, t]
        hi, lo, cl = price * H[j], price * L[j], price * C[j]
        still_open = outcome == 0
        # Stop first, so a bar touching both is a stop. Conservative, and the
        # same tie-break backtest.py uses.
        hit_stop = still_open & (lo <= stop)
        outcome[hit_stop] = 2
        hit_target = still_open & ~hit_stop & (hi >= target)
        outcome[hit_target] = 1
        price = cl          # every path keeps walking, resolved or not

    n = float(replays)
    n_t = int((outcome == 1).sum())
    n_s = int((outcome == 2).sum())
    n_n = replays - n_t - n_s

    r = np.where(outcome == 1, target_r,
        np.where(outcome == 2, -1.0, (price - entry) / risk))
    green = (outcome == 1) | ((outcome == 0) & (price > entry))

    p_t, p_s, p_n = n_t / n, n_s / n, n_n / n
    finals = np.sort(price)

    out.update({
        "ok": True,
        "entry": round(entry, 2), "stop": round(stop, 2), "target": round(target, 2),
        "risk_per_share": round(risk, 4), "target_r": round(target_r, 2),
        "replays": replays, "horizon_days": horizon, "pool_bars": int(len(pool)),
        "p_target": round(p_t, 4), "p_stop": round(p_s, 4), "p_neither": round(p_n, 4),
        "p_green": round(float(green.mean()), 4),
        "avg_r": round(float(r.mean()), 3),
        "median_close": round(_pct(finals, 0.50), 2),
        "p05_close": round(_pct(finals, 0.05), 2),
        "p95_close": round(_pct(finals, 0.95), 2),
    })
    out.update(lean(p_t, p_s, target_r))

    notes = []
    # The source's two notes, same thresholds.
    if p_n > MANY_NEITHER and out.get("edge_pp") is not None:
        notes.append(f"{p_n*100:.0f}% of replays hit neither within "
                     f"{horizon} trading days; the closing price decides those.")
    if (out.get("edge_pp") is not None and abs(out["edge_pp"]) >= COIN_FLIP * 100
            and out["avg_r"] != 0
            and (out["avg_r"] > 0) != (out["edge_pp"] > 0)):
        notes.append("Average R points the other way: the replays that hit "
                     "neither pull it back.")
    out["notes"] = notes
    return out


# ── self-test ──────────────────────────────────────────────────────────────
# Synthetic pools, so the assertions are about the mechanics and not about
# whatever the market did today.  `python3 timemachine.py`
if __name__ == "__main__":
    fails = []

    def check(name, cond):
        print(("  ok   " if cond else "  FAIL ") + name)
        if not cond:
            fails.append(name)

    def frame(closes, spread=0.0):
        c = np.asarray(closes, dtype=float)
        return pd.DataFrame({"Open": c, "High": c * (1 + spread),
                             "Low": c * (1 - spread), "Close": c,
                             "Volume": [1_000_000] * len(c)})

    rng = np.random.default_rng(0)

    # A flat, nearly motionless stock should reach neither side.
    flat = frame(100 + rng.normal(0, 0.05, 300), spread=0.001)
    r = replay(flat, entry=100, stop=90, target=120, replays=2000, horizon=20)
    check("flat stock resolves almost nothing", r["ok"] and r["p_neither"] > 0.95)

    # A volatile stock with a symmetric 1R plan lands near a coin flip.
    vol = frame(100 * np.cumprod(1 + rng.normal(0, 0.02, 400)), spread=0.01)
    r = replay(vol, entry=100, stop=95, target=105, replays=6000, horizon=30)
    check("1R on a volatile stock is near a coin flip",
          r["ok"] and 0.35 < r["p_target"] < 0.65)
    check("  and the verdict says so", "coin flip" in r["verdict"].lower()
          or "leans" in r["verdict"].lower())

    # Break-even share is 1/(1+R), not 50%.
    l2 = lean(p_target=0.40, p_stop=0.60, target_r=2.0)
    check("2R: break-even share is 1/3", abs(l2["breakeven_share"] - 1/3) < 0.001)
    check("  40% of resolved at 2R is a POSITIVE edge", l2["edge_pp"] > 0)
    l1 = lean(p_target=0.40, p_stop=0.60, target_r=1.0)
    check("  the same 40% at 1R is NEGATIVE", l1["edge_pp"] < 0)

    # Determinism.
    a = replay(vol, 100, 95, 105, replays=1500, horizon=15)
    b = replay(vol, 100, 95, 105, replays=1500, horizon=15)
    check("same seed gives the same answer", a["p_target"] == b["p_target"])

    # A stop is -1R EXACTLY, even when the bar gapped straight through it.
    # Every bar in this pool is -10%, so bar 1 jumps from 100 to 90 through a
    # stop at 98 and still scores -1. A real fill would be worse; the source
    # makes the same simplification and says so.
    crash = frame([100.0 * (0.9 ** i) for i in range(80)])
    r = replay(crash, entry=100, stop=98, target=150, replays=500, horizon=10)
    check("every path stops on a pool of -10% bars", r["p_stop"] == 1.0)
    check("  a stop is -1R exactly, however far it gapped through",
          r["avg_r"] == -1.0)

    # ⚠️ avg_r is NOT the stop rate read backwards, and reading it that way is
    # the easy mistake here. Paths that resolve neither side score
    # (close - entry) / risk, so on a 2-point risk a few survivors that drifted
    # +20% carry +10R each. 92% stops reports avg_r -0.28, not -0.92.
    r = replay(vol, entry=100, stop=98, target=150, replays=2000, horizon=60)
    check("a tight stop on a volatile name nearly always stops", r["p_stop"] > 0.90)
    check("  yet avg R sits far above -1: the survivors pull it up",
          -0.95 < r["avg_r"] < -0.05)
    check("  and p_neither is what explains the gap", r["p_neither"] > 0.02)

    # ⚠️ A tiny risk makes the "neither" R explode: unresolved paths score
    # (final - entry) / risk, so a 1-cent stop turns an ordinary drift into
    # hundreds of R and the mean stops meaning anything. This is inherent to
    # R-multiples, not a bug, and it is why tradeplan.py enforces a minimum
    # risk (the source refuses a stop under 0.05% of price as "too tight for
    # the spread"). Asserted so nobody removes that floor and wonders why the
    # numbers went strange.
    tiny = replay(vol, entry=100, stop=99.99, target=140, replays=800, horizon=20)
    check("tiny risk blows up avg R (why the min-risk floor exists)",
          tiny["ok"] and abs(tiny["avg_r"]) > 10)

    # Tie-break: a bar touching both counts as the stop, never the target.
    both = frame([100.0] * 60, spread=0.20)          # every bar spans ±20%
    r = replay(both, entry=100, stop=95, target=105, replays=1000, horizon=5)
    check("a bar touching both counts as the stop", r["p_target"] == 0.0)

    # Refusals.
    check("inverted plan refused", replay(vol, 100, 105, 110)["reason"] == "plan_not_long")
    check("thin history refused",
          replay(frame([100.0] * 5), 100, 95, 105)["reason"].startswith("need_at_least"))
    check("no frame refused", replay(None, 100, 95, 105)["ok"] is False)
    check("empty frame refused", replay(pd.DataFrame(), 100, 95, 105)["ok"] is False)

    print()
    print(f"{len(fails)} failed" if fails else "all passed")
    raise SystemExit(1 if fails else 0)
