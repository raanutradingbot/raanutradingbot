"""
tradeplan.py — entry, stop and target for a call, before it is taken
=====================================================================
Ported from the Exit Planner in
https://github.com/Jakeschincariol/day-trader-skill (MIT): decide where you
get out BEFORE you get in, and refuse a plan that cannot work rather than
quietly shipping a bad one.

Two of its three numbers are NOT the source's, deliberately:

  * **The stop is this project's own rule, imported from profit_monitor.py.**
    The source puts the stop at the opening-range midpoint — an intraday
    construct that does not exist on daily bars. More importantly, the stop
    that matters is the one the live exit engine will actually use, and that
    is `min(max(mult x ATR%, STOP_MIN_PCT), STOP_MAX_PCT)` per strategy. A
    plan that displayed a different stop from the one profit_monitor.py would
    place would be describing a trade nobody takes. So the multiple, the 1.5%
    floor and the 25% ceiling are imported, never re-read from the env here:
    one source of truth, and changing `STOP_ATR_MULT_S3` moves both.
  * **The target is the source's 2R**, which is a yardstick and not a plan —
    see the warning below.

What IS the source's: the refusals. A stop at or above the entry, a target at
or below it, and above all a stop too tight to survive the spread (its
"minimum risk" check, 0.05% of price) are refused with a reason rather than
rounded into something that looks fine.

⚠️ **THE LIVE TRADE DOES NOT EXIT AT 2R.** `profit_monitor.py` runs a trailing
stop that arms at +2.0xATR and gives back 1.5xATR, plus a profit ladder on
S1/S2 (and deliberately NOT on S3), plus a -8% daily-crash rule. None of that
is a fixed target. So the 2R target here is a **common yardstick for comparing
one call against another**, not a prediction of where the position closes.
Reading `timemachine.py`'s "target first 40%" as "this trade makes 2R 40% of
the time" is wrong in both directions: the trail books many winners below 2R,
and the ladder is why S3's return FELL when it was switched on.

⚠️ The entry is the last daily close. The bot buys at market in the 09:35 or
11:00 ET slot, so the real fill is the next session's price. The plan is an
estimate made from the bar the signal was computed on, which is the only bar
that was known when the signal fired.
"""

from __future__ import annotations

import logging
import os
from typing import Optional

log = logging.getLogger("raanu.tradeplan")

# The source's minimum-risk refusal: a stop closer than this to the entry is
# inside the spread, so the "risk" is noise and every R-multiple built on it
# is meaningless. timemachine.py's self-test asserts what happens without it.
MIN_RISK_PCT = float(os.getenv("PLAN_MIN_RISK_PCT", "0.05"))

# The source's default reward:risk. A yardstick — see the module warning.
TARGET_R = float(os.getenv("PLAN_TARGET_R", "2.0"))


def _stop_pct_for(strategy: str, atr_pct: float) -> float:
    """The live exit engine's stop distance, as a percent of entry.

    Imported from profit_monitor.py rather than recomputed, so a change to
    STOP_ATR_MULT_S* or the floor/ceiling moves the displayed plan too. Falls
    back to the documented defaults only if that import fails, and says so.
    """
    try:
        from profit_monitor import (stop_atr_mult_for, STOP_MIN_PCT,
                                    STOP_MAX_PCT)
        mult = stop_atr_mult_for(strategy)
        lo, hi = STOP_MIN_PCT, STOP_MAX_PCT
    except Exception as e:                                  # pragma: no cover
        log.warning(f"[plan] exit config unavailable ({e}); using defaults")
        mult = {"s2": 3.0, "s3": 3.0}.get(strategy, 2.5)
        lo, hi = 1.5, 25.0
    return min(max(mult * atr_pct, lo), hi)


def plan(entry: Optional[float], atr_pct: Optional[float],
         strategy: str = "s1", target_r: float = TARGET_R) -> dict:
    """Entry / stop / target for one planned LONG. Never raises.

    Returns {"ok": False, "reason": ...} on a plan the source would refuse.
    """
    out: dict = {"ok": False, "reason": None}

    if entry is None or atr_pct is None:
        out["reason"] = "no_atr"                  # cannot place an ATR stop
        return out
    try:
        entry, atr_pct = float(entry), float(atr_pct)
    except (TypeError, ValueError):
        out["reason"] = "bad_numbers"; return out
    if not (entry > 0) or not (atr_pct > 0):
        out["reason"] = "bad_numbers"; return out

    stop_pct = _stop_pct_for(strategy, atr_pct)
    stop = entry * (1 - stop_pct / 100.0)
    risk = entry - stop

    target = entry + target_r * risk

    # Round the way a fill does: the stop DOWN and the target UP, so rounding
    # can only widen the trade, never quietly tighten a stop onto the price.
    import math
    stop = math.floor(stop * 100) / 100
    target = math.ceil(target * 100) / 100
    risk = entry - stop

    # The source's refusals — checked AFTER rounding, because rounding to the
    # cent is what breaks them. A $0.004 stock rounds its stop to 0.00 and
    # then reports a "risk" of the entire share price; validating before the
    # rounding let that through as a valid plan.
    if not (0 < stop < entry):
        out["reason"] = "stop_not_below_entry"; return out
    if risk < entry * MIN_RISK_PCT / 100.0:
        out["reason"] = "risk_inside_the_spread"; return out
    if target <= entry:
        out["reason"] = "target_not_above_entry"; return out

    out.update({
        "ok": True,
        "entry": round(entry, 2),
        "stop": stop,
        "target": target,
        "risk_per_share": round(risk, 4),
        "stop_pct": round(stop_pct, 2),
        "target_pct": round((target - entry) / entry * 100, 2),
        "target_r": round((target - entry) / risk, 2),
        "atr_pct": round(atr_pct, 2),
        "strategy": strategy,
        # Said on the row, because the stop is the live rule and the target
        # is not. Nothing exits at 2R; profit_monitor.py trails.
        "stop_basis": f"{round(stop_pct / atr_pct, 2)}xATR",
        "target_basis": f"{target_r:g}R yardstick — the live exit trails",
    })
    return out


# ── self-test ──────────────────────────────────────────────────────────────
# `python3 tradeplan.py`. Offline: no network, no broker.
if __name__ == "__main__":
    fails = []

    def check(name, cond):
        print(("  ok   " if cond else "  FAIL ") + name)
        if not cond:
            fails.append(name)

    # S1 at 2.5xATR on a 4%-ATR name: 10% stop.
    p = plan(100.0, 4.0, "s1")
    check("S1 uses 2.5xATR", p["ok"] and p["stop_pct"] == 10.0)
    check("  stop lands below entry", p["stop"] == 90.0)
    check("  target is 2R above entry", p["target"] == 120.0)
    check("  and target_r reads 2", p["target_r"] == 2.0)

    # S2 and S3 get more room (3.0x) than S1. Breakouts need to hold a retest.
    check("S2 is wider than S1", plan(100.0, 4.0, "s2")["stop_pct"] >
          plan(100.0, 4.0, "s1")["stop_pct"])
    check("S3 is wider than S1", plan(100.0, 4.0, "s3")["stop_pct"] >
          plan(100.0, 4.0, "s1")["stop_pct"])

    # The floor: a quiet ETF would otherwise stop inside the spread.
    quiet = plan(100.0, 0.10, "s1")
    check("a 0.10%-ATR name is floored at STOP_MIN_PCT",
          quiet["ok"] and quiet["stop_pct"] == 1.5)
    check("  so the floor, not the ATR, set the stop",
          quiet["stop_basis"] != "2.5xATR")

    # The ceiling: an extreme-ATR name is capped.
    wild = plan(100.0, 20.0, "s2")
    check("a 20%-ATR name is capped at STOP_MAX_PCT",
          wild["ok"] and wild["stop_pct"] == 25.0)

    # An unattributable position falls through to the shared default, which
    # CLAUDE.md requires to equal the S1 values. If this ever fails, someone
    # added a per-strategy key and "unknown" silently started meaning
    # something different from what the dashboard shows.
    check("unknown == s1 (no stop_atr_mult_unknown key exists)",
          plan(100.0, 4.0, "unknown")["stop_pct"] ==
          plan(100.0, 4.0, "s1")["stop_pct"])

    # Rounding can only widen, never tighten onto the price.
    odd = plan(33.333, 3.7, "s1")
    check("stop rounds DOWN (widens)", odd["stop"] <= 33.333 * (1 - 0.0925))
    check("target rounds UP (widens)", odd["target"] >= 33.333)

    # Refusals.
    check("no ATR refused", plan(100.0, None, "s1")["reason"] == "no_atr")
    check("no price refused", plan(None, 4.0, "s1")["reason"] == "no_atr")
    check("zero ATR refused", plan(100.0, 0.0, "s1")["reason"] == "bad_numbers")
    check("negative price refused", plan(-5.0, 4.0, "s1")["reason"] == "bad_numbers")
    check("junk refused", plan("x", 4.0, "s1")["reason"] == "bad_numbers")

    # A sub-cent stock cannot carry a 2-cent-granularity plan: the whole stop
    # is smaller than the rounding, so the risk collapses to zero.
    check("penny stock refused rather than rounded",
          plan(0.004, 1.5, "s1")["ok"] is False)

    # The min-risk floor itself, with the clamp lifted so the refusal can fire.
    import tradeplan as _tp
    _save = _tp.MIN_RISK_PCT
    _tp.MIN_RISK_PCT = 5.0        # pretend anything under 5% is spread
    check("a stop inside the spread is refused, not rounded",
          _tp.plan(100.0, 0.10, "s1")["reason"] == "risk_inside_the_spread")
    _tp.MIN_RISK_PCT = _save

    # The plan must agree with the engine that will close the trade.
    try:
        from profit_monitor import stop_atr_mult_for, STOP_MIN_PCT, STOP_MAX_PCT
        for strat in ("s1", "s2", "s3", "unknown"):
            for a in (0.05, 1.0, 4.0, 9.0, 40.0):
                live = min(max(stop_atr_mult_for(strat) * a, STOP_MIN_PCT),
                           STOP_MAX_PCT)
                mine = plan(100.0, a, strat)["stop_pct"]
                if abs(live - mine) > 1e-9:
                    fails.append(f"stop disagrees with profit_monitor "
                                 f"({strat} @ {a}%: live {live} vs plan {mine})")
        check("stop matches profit_monitor.py exactly, every strategy and ATR",
              not any("disagrees" in f for f in fails))
    except Exception as e:
        check(f"profit_monitor import for the agreement test ({e})", False)

    print()
    print(f"{len(fails)} failed" if fails else "all passed")
    raise SystemExit(1 if fails else 0)
