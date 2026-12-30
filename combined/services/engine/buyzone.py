"""Buy-zone layer for RaanuTradingBot long calls (S1 pullback / S3 leader dip).

Pure functions over the score dicts the existing engines already return
(price, ema20, ema50, ema_long, rsi, atr_pct, uptrend/leader_dip, score,
in_golden_pocket). No I/O, no orders — signals only.

Zone definition
---------------
Anchor = rising EMA20 (S1) — price pulling back toward it in an uptrend.
  * IN_ZONE     price within [-1.0%, +1.5%] of EMA20, RSI 40-60, uptrend gate
  * APPROACHING price 1.5%-4.5% above EMA20 (<=3% above the zone top),
                RSI <= 65, uptrend gate — watchlist, not yet a call
  * EXTENDED    >4.5% above EMA20 — chasing; wait for pullback
  * BELOW_ZONE  >1% below EMA20 — pullback overshot; only interesting if it
                reclaims EMA20 or sits in the Fib golden pocket
  * NO_ZONE     uptrend gate failed — never a buy-zone call

Trade plan (only for IN_ZONE / APPROACHING):
  entry range = [EMA20*0.99, EMA20*1.015]
  stop        = entry_mid - 1.5*ATR   (ATR from atr_pct; fallback 2% of price)
  target      = entry_mid + 2R        (R = entry_mid - stop)
  invalidation= daily close below EMA50 (trend broken) or below stop
"""
from __future__ import annotations

ZONE_LO_PCT = -1.0     # % vs EMA20, bottom of zone
ZONE_HI_PCT = 1.5      # % vs EMA20, top of zone
APPROACH_MAX_PCT = 4.5  # zone top + 3%


def classify_zone(r: dict) -> dict:
    """Annotate one S1/S3 score dict with buy-zone fields. Returns new dict."""
    out = dict(r)
    price = r.get("price") or 0.0
    ema20 = r.get("ema20") or 0.0
    gate = bool(r.get("uptrend") or r.get("leader_dip") or r.get("stage2"))
    rsi = r.get("rsi")
    if not price or not ema20:
        out.update(zone="NO_ZONE", zone_distance_pct=None)
        return out
    dist = (price / ema20 - 1.0) * 100.0  # % above EMA20
    out["zone_distance_pct"] = round(dist, 2)
    if not gate:
        zone = "NO_ZONE"
    elif ZONE_LO_PCT <= dist <= ZONE_HI_PCT and (rsi is None or 35 <= rsi <= 62):
        zone = "IN_ZONE"
    elif ZONE_HI_PCT < dist <= APPROACH_MAX_PCT and (rsi is None or rsi <= 68):
        zone = "APPROACHING"
    elif dist > APPROACH_MAX_PCT:
        zone = "EXTENDED"
    elif dist < ZONE_LO_PCT:
        zone = "IN_ZONE" if r.get("in_golden_pocket") else "BELOW_ZONE"
    else:  # in price band but RSI outside 35-62
        zone = "APPROACHING" if (rsi or 0) > 62 else "BELOW_ZONE"
    out["zone"] = zone
    if zone in ("IN_ZONE", "APPROACHING"):
        out.update(trade_plan(r))
    return out


def trade_plan(r: dict) -> dict:
    price, ema20 = float(r["price"]), float(r["ema20"])
    atr_pct = r.get("atr_pct") or 2.0
    atr = price * float(atr_pct) / 100.0
    lo, hi = ema20 * 0.99, ema20 * 1.015
    mid = (lo + hi) / 2.0
    stop = mid - 1.5 * atr
    risk = mid - stop
    return {
        "entry_lo": round(lo, 2), "entry_hi": round(hi, 2),
        "entry_mid": round(mid, 2), "stop": round(stop, 2),
        "target_2r": round(mid + 2 * risk, 2),
        "risk_per_share": round(risk, 2),
        "invalidation": f"daily close below EMA50 ({r.get('ema50')}) or below stop {stop:.2f}",
    }


_ZONE_RANK = {"IN_ZONE": 0, "APPROACHING": 1, "BELOW_ZONE": 2, "EXTENDED": 3, "NO_ZONE": 4}


def setup_quality(r: dict) -> float:
    """Sort key: zone first, then closeness to EMA20, RSI near 50, then score.
    Deliberately NOT raw score alone — repo evidence: higher score bar did
    not rank alpha."""
    dist = abs(r.get("zone_distance_pct") or 99.0)
    rsi_pen = abs((r.get("rsi") or 50) - 50) / 10.0
    return (_ZONE_RANK.get(r.get("zone", "NO_ZONE"), 4) * 100
            + dist + rsi_pen - (r.get("score") or 0) / 100.0)


def annotate_and_sort(rows: list[dict]) -> list[dict]:
    out = [classify_zone(r) for r in rows if r.get("ok", True)]
    return sorted(out, key=setup_quality)
