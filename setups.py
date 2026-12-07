"""
setups.py — the daily-close screens from the day-trader-skill repo
==================================================================
Five setups, ported from https://github.com/Jakeschincariol/day-trader-skill
(MIT) to run on the daily OHLCV this project already downloads:

    breakout_20d      last close above every close of the prior 20 sessions
    bull_flag         >10% over the 10 sessions before the last 5, then the
                      last 5 closes inside a 5% range
    reclaim_ma20      prior close under the 20-day average, last close above
    oversold          RSI(14, Wilder) below 30
    oversold_bounce   RSI was below 30 yesterday and today closed up

⚠️ WHY ONLY THESE FIVE, AND NOT THE REST OF THAT REPO

The repo's headline setup is an **opening-range breakout on 5-minute bars**,
and its entry, exit and sizing skills are all intraday and long-only. Those
parts are deliberately NOT ported:

  * `CLAUDE.md` records a considered decision that this project is not
    intraday, and the binding reason is testability — yfinance serves only
    ~60 days of 1-minute data, so the first/second-half split that every
    engine here had to survive cannot be run on a minute-scale rule at all.
  * `profit_monitor.py` polls every 300s. That is far too slow to manage a
    position whose stop is a 5-minute bar away.
  * The repo's own worked example fired 33 times for 13 targets, 15 stops and
    5 neither, and its README calls that "close to a coin flip". It makes no
    backtested profitability claim anywhere.

These five run on daily closes, need no new data source, and can therefore go
through `backtest.py` like everything else here. That is the whole reason they
are the portable subset.

⚠️ UNVALIDATED. `VALIDATED = False` below, read by `/api/recommendations` and
printed on the dashboard. These screens have not been through `backtest.py`'s
walk-forward or its both-halves split. Flip the flag only when a
`--robustness` result is written into `CLAUDE.md`, exactly as S4 requires.

⚠️ A SETUP IS NOT A CALL. These are screens: they say a pattern is present,
not that the trade is worth taking. The source repo's own skill text forbids
calling a scan hit "a buy", and this project has its own reason to agree —
`--sweep-rank` showed the existing score does not rank, so a name appearing
here on top of an S1/S2/S3 call is confluence, not a better call.

Long side only, as in the source. The short half of the Calls page stays
`strategy_short.py` (S4).
"""

from __future__ import annotations

import logging
from typing import Optional

import numpy as np
import pandas as pd

log = logging.getLogger("raanu.setups")

# Not been through backtest.py. See the header.
VALIDATED = False

# Liquidity filters, the source repo's defaults (--min-price, --min-volume).
MIN_PRICE = 5.0
MIN_VOLUME = 1_000_000

# Human labels for the dashboard. Keys are the stable API values.
SETUP_LABELS = {
    "breakout_20d":    "20-day breakout",
    "bull_flag":       "Bull flag",
    "reclaim_ma20":    "Reclaimed MA20",
    "oversold":        "Oversold",
    "oversold_bounce": "Oversold bounce",
}


def wilder_rsi(close: pd.Series, period: int = 14) -> pd.Series:
    """RSI with Wilder's smoothing.

    `strategy.py.rsi()` uses a simple rolling mean instead, which is a
    different indicator — it reacts faster and crosses 30 on different days.
    The source repo specifies Wilder, and the whole point of porting its rules
    is that they are its rules, so this does not reuse that helper.
    """
    delta = close.diff()
    gain = delta.clip(lower=0.0)
    loss = (-delta).clip(lower=0.0)
    # Wilder's smoothing is an EMA with alpha = 1/period.
    avg_gain = gain.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean()
    avg_loss = loss.ewm(alpha=1.0 / period, adjust=False, min_periods=period).mean()
    rs = avg_gain / avg_loss.replace(0.0, np.nan)
    out = 100.0 - (100.0 / (1.0 + rs))
    # avg_loss == 0 means nothing but gains in the window: RSI is 100, not NaN.
    out[(avg_loss == 0) & (avg_gain > 0)] = 100.0
    return out


def _f(x) -> Optional[float]:
    """float() that returns None instead of raising or yielding NaN."""
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    return None if np.isnan(v) or np.isinf(v) else v


def detect_setups(df: Optional[pd.DataFrame]) -> dict:
    """Run all five screens over one ticker's daily OHLCV.

    Returns {"ok": bool, "setups": [...], "detail": {...}, ...}. Never raises:
    a screen is research, and a research helper must not be able to break a
    scan. On any failure it returns ok=False with a reason.
    """
    out: dict = {"ok": False, "setups": [], "detail": {}, "reason": None}

    if df is None or getattr(df, "empty", True):
        out["reason"] = "no_data"
        return out

    try:
        close = pd.to_numeric(df["Close"], errors="coerce").dropna()
        volume = pd.to_numeric(df["Volume"], errors="coerce").dropna()
    except Exception as e:
        out["reason"] = f"bad_frame:{e}"
        return out

    # 20-day breakout needs the last close plus 20 priors; bull flag needs 16.
    if len(close) < 21 or len(volume) < 1:
        out["reason"] = "insufficient_history"
        return out

    try:
        last = _f(close.iloc[-1])
        last_vol = _f(volume.iloc[-1])
        if last is None:
            out["reason"] = "no_close"
            return out

        out["price"] = last
        out["volume"] = last_vol

        # Liquidity gate, applied before the screens so an illiquid name never
        # reaches the page. The source applies these as scan filters.
        if last < MIN_PRICE:
            out["ok"] = True
            out["reason"] = "below_min_price"
            return out
        if last_vol is not None and last_vol < MIN_VOLUME:
            out["ok"] = True
            out["reason"] = "below_min_volume"
            return out

        hits: list[str] = []
        detail: dict = {}

        # ── 20-day breakout ────────────────────────────────────────────────
        # "last close above EVERY close of the prior 20 sessions" — strictly
        # above, and the prior 20 exclude today.
        prior20 = close.iloc[-21:-1]
        prior20_max = _f(prior20.max())
        if prior20_max is not None:
            detail["prior20_high_close"] = prior20_max
            if last > prior20_max:
                hits.append("breakout_20d")

        # ── Bull flag ──────────────────────────────────────────────────────
        # Pole: >10% over the 10 sessions BEFORE the last 5 (close[-6] vs
        # close[-16]). Flag: the last 5 closes inside a 5% range.
        if len(close) >= 16:
            pole_end = _f(close.iloc[-6])
            pole_start = _f(close.iloc[-16])
            flag = close.iloc[-5:]
            flag_lo, flag_hi = _f(flag.min()), _f(flag.max())
            if None not in (pole_end, pole_start, flag_lo, flag_hi) and pole_start > 0 and flag_lo > 0:
                pole_gain = pole_end / pole_start - 1.0
                flag_range = (flag_hi - flag_lo) / flag_lo
                detail["pole_gain_pct"] = round(pole_gain * 100, 2)
                detail["flag_range_pct"] = round(flag_range * 100, 2)
                if pole_gain > 0.10 and flag_range <= 0.05:
                    hits.append("bull_flag")

        # ── Reclaimed the 20-day average ───────────────────────────────────
        ma20 = close.rolling(20).mean()
        ma20_last, ma20_prev = _f(ma20.iloc[-1]), _f(ma20.iloc[-2])
        prev_close = _f(close.iloc[-2])
        if None not in (ma20_last, ma20_prev, prev_close):
            detail["ma20"] = round(ma20_last, 4)
            if prev_close < ma20_prev and last > ma20_last:
                hits.append("reclaim_ma20")

        # ── Oversold, and the bounce ───────────────────────────────────────
        r = wilder_rsi(close)
        rsi_last, rsi_prev = _f(r.iloc[-1]), _f(r.iloc[-2])
        if rsi_last is not None:
            detail["rsi14"] = round(rsi_last, 2)
            if rsi_last < 30:
                hits.append("oversold")
        if rsi_prev is not None and prev_close is not None:
            if rsi_prev < 30 and last > prev_close:
                hits.append("oversold_bounce")

        out["ok"] = True
        out["setups"] = hits
        out["labels"] = [SETUP_LABELS[h] for h in hits]
        out["detail"] = detail
        return out

    except Exception as e:                      # pragma: no cover - guard only
        log.debug(f"[setups] failed: {e}")
        out["reason"] = f"error:{e}"
        return out


# ── self-test ──────────────────────────────────────────────────────────────
# Synthetic frames, so this runs offline and asserts the rules rather than
# whatever the market did today. `python3 setups.py`
if __name__ == "__main__":
    def frame(closes, volume=5_000_000):
        n = len(closes)
        return pd.DataFrame({
            "Open": closes, "High": closes, "Low": closes,
            "Close": closes, "Volume": [volume] * n,
        })

    fails = []

    def check(name, cond):
        print(("  ok   " if cond else "  FAIL ") + name)
        if not cond:
            fails.append(name)

    # breakout: 40 flat sessions then a new high
    r = detect_setups(frame([100.0] * 40 + [101.0]))
    check("breakout_20d fires on a new 20-day closing high", "breakout_20d" in r["setups"])

    # not a breakout: equal to the prior high is not above it
    r = detect_setups(frame([100.0] * 40 + [100.0]))
    check("breakout_20d does not fire on an equal close", "breakout_20d" not in r["setups"])

    # bull flag: +20% pole, then five closes inside 1%
    closes = [100.0] * 25 + [100.0, 104.0, 108.0, 112.0, 116.0, 118.0,
                             119.0, 120.0, 120.0, 120.0, 120.0]
    closes += [120.2, 120.1, 120.3, 120.2, 120.1]
    r = detect_setups(frame(closes))
    check("bull_flag fires on pole + tight flag", "bull_flag" in r["setups"])

    # no flag: still running hard in the last five
    r = detect_setups(frame([100.0] * 25 + list(np.linspace(100, 190, 16))))
    check("bull_flag does not fire while still extending", "bull_flag" not in r["setups"])

    # reclaim: below the average, then back above
    closes = [100.0] * 25 + [95.0] * 6 + [104.0]
    r = detect_setups(frame(closes))
    check("reclaim_ma20 fires crossing back above", "reclaim_ma20" in r["setups"])

    # oversold: a long unbroken decline drives Wilder RSI under 30
    r = detect_setups(frame(list(np.linspace(200, 100, 60))))
    check("oversold fires on a sustained decline", "oversold" in r["setups"])
    _rsi = r["detail"].get("rsi14")   # 0.0 is a real value here: do not use `or`
    check("  and RSI is actually under 30", _rsi is not None and _rsi < 30)

    # bounce: that decline, then one up close
    r = detect_setups(frame(list(np.linspace(200, 100, 60)) + [103.0]))
    check("oversold_bounce fires on the first up close", "oversold_bounce" in r["setups"])

    # Wilder differs from the simple-mean RSI already in strategy.py. A pure
    # monotonic ramp is NOT the way to show it — with one gain at the end both
    # reduce to the same ratio. It takes a series with varied moves.
    from strategy import rsi as simple_rsi
    rng = np.random.default_rng(7)
    walk = pd.Series(100 + np.cumsum(rng.normal(0, 2, 200)))
    gap = abs(float(wilder_rsi(walk).iloc[-1]) - float(simple_rsi(walk).iloc[-1]))
    check(f"Wilder RSI differs from strategy.py's simple RSI (by {gap:.2f})", gap > 0.5)

    # liquidity gates
    r = detect_setups(frame([2.0] * 40 + [3.0]))
    check("penny stock filtered by MIN_PRICE", r["setups"] == [] and r["reason"] == "below_min_price")
    r = detect_setups(frame([100.0] * 40 + [101.0], volume=10_000))
    check("thin stock filtered by MIN_VOLUME", r["setups"] == [] and r["reason"] == "below_min_volume")

    # never raises
    check("empty frame is handled", detect_setups(pd.DataFrame())["ok"] is False)
    check("None is handled", detect_setups(None)["ok"] is False)
    check("short history is handled", detect_setups(frame([100.0] * 5))["ok"] is False)

    print()
    print(f"{len(fails)} failed" if fails else "all passed")
    raise SystemExit(1 if fails else 0)
