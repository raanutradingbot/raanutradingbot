"""Paper-trading simulator: signal -> paper order -> position -> exit -> P&L.

Two modes, both PAPER ONLY:
  1. LocalSim  — in-memory ledger, deterministic fills at bar close/open,
                 used for demo/backtest. No network, no keys.
  2. AlpacaPaper — adapter for Alpaca *paper* API. Hard guard: base URL must
                 be paper-api.alpaca.markets; any live URL raises. Keys from
                 env ALPACA_PAPER_KEY / ALPACA_PAPER_SECRET. dry_run=True by
                 default (logs the order it *would* send, sends nothing).

Exit rules per position: ATR stop, 2R target, time stop (max_hold_days).
Shorts supported in simulation (sell short / cover); Alpaca paper also
supports shorting most liquid names — borrow checks remain Alpaca's.
"""
from __future__ import annotations
import os
from dataclasses import dataclass, field, asdict

PAPER_BASE = "https://paper-api.alpaca.markets"


@dataclass
class Position:
    ticker: str; side: str  # "long" | "short"
    qty: int; entry: float; stop: float; target: float
    opened: str; strategy: str = ""; max_hold_days: int = 15
    days_held: int = 0

    def pnl(self, price: float) -> float:
        d = (price - self.entry) if self.side == "long" else (self.entry - price)
        return round(d * self.qty, 2)


@dataclass
class Trade:
    ticker: str; side: str; qty: int; entry: float; exit: float
    opened: str; closed: str; reason: str; pnl: float; strategy: str = ""


class LocalSim:
    def __init__(self, cash: float = 100_000.0, risk_pct: float = 0.5):
        self.cash = cash; self.risk_pct = risk_pct
        self.positions: dict[str, Position] = {}
        self.trades: list[Trade] = []
        self.log: list[str] = []

    def _qty(self, entry: float, stop: float) -> int:
        risk = abs(entry - stop)
        if risk <= 0: return 0
        return max(0, int((self.cash * self.risk_pct / 100.0) // risk))

    def on_signal(self, sig: dict, date: str) -> str | None:
        """sig: {ticker, side, price, stop, target, strategy}. Paper order."""
        t = sig["ticker"]
        if t in self.positions:
            return None
        qty = self._qty(sig["price"], sig["stop"])
        if qty == 0:
            return None
        pos = Position(t, sig["side"], qty, sig["price"], sig["stop"],
                       sig["target"], date, sig.get("strategy", ""),
                       sig.get("max_hold_days", 15))
        self.positions[t] = pos
        msg = (f"{date} PAPER ORDER {'BUY' if pos.side=='long' else 'SELL SHORT'} "
               f"{qty} {t} @ {pos.entry:.2f} stop {pos.stop:.2f} target {pos.target:.2f} [{pos.strategy}]")
        self.log.append(msg); return msg

    def on_bar(self, date: str, bars: dict[str, dict]) -> list[str]:
        """bars: {ticker: {open,high,low,close}}. Check exits."""
        msgs = []
        for t in list(self.positions):
            bar = bars.get(t)
            if not bar: continue
            p = self.positions[t]; p.days_held += 1
            exit_price = reason = None
            if p.side == "long":
                if bar["low"] <= p.stop: exit_price, reason = p.stop, "stop"
                elif bar["high"] >= p.target: exit_price, reason = p.target, "target_2r"
            else:
                if bar["high"] >= p.stop: exit_price, reason = p.stop, "stop"
                elif bar["low"] <= p.target: exit_price, reason = p.target, "target_2r"
            if exit_price is None and p.days_held >= p.max_hold_days:
                exit_price, reason = bar["close"], "time_stop"
            if exit_price is not None:
                pnl = p.pnl(exit_price); self.cash += pnl
                self.trades.append(Trade(t, p.side, p.qty, p.entry, exit_price,
                                         p.opened, date, reason, pnl, p.strategy))
                msg = (f"{date} PAPER EXIT {'SELL' if p.side=='long' else 'COVER'} "
                       f"{p.qty} {t} @ {exit_price:.2f} ({reason}) P&L ${pnl:+,.2f}")
                self.log.append(msg); msgs.append(msg)
                del self.positions[t]
        return msgs

    def report(self) -> dict:
        wins = [t for t in self.trades if t.pnl > 0]
        return {
            "cash": round(self.cash, 2),
            "closed_trades": len(self.trades),
            "win_rate_pct": round(100 * len(wins) / len(self.trades), 1) if self.trades else None,
            "realised_pnl": round(sum(t.pnl for t in self.trades), 2),
            "open_positions": [asdict(p) for p in self.positions.values()],
            "trades": [asdict(t) for t in self.trades],
            "log": self.log,
        }


class AlpacaPaper:
    """Alpaca PAPER adapter. Refuses any non-paper endpoint."""
    def __init__(self, base_url: str = PAPER_BASE, dry_run: bool = True):
        if "paper-api.alpaca.markets" not in base_url:
            raise ValueError(f"Refusing non-paper Alpaca URL: {base_url}")
        self.base_url = base_url; self.dry_run = dry_run
        self.key = os.environ.get("ALPACA_PAPER_KEY", "")
        self.secret = os.environ.get("ALPACA_PAPER_SECRET", "")

    def submit(self, ticker: str, side: str, qty: int) -> dict:
        """side: buy | sell | sell_short (Alpaca: sell with position intent)."""
        order = {"symbol": ticker, "qty": qty,
                 "side": "buy" if side in ("buy", "cover") else "sell",
                 "type": "market", "time_in_force": "day"}
        if self.dry_run or not self.key:
            return {"dry_run": True, "would_send": order, "endpoint": self.base_url}
        import urllib.request, json
        req = urllib.request.Request(
            f"{self.base_url}/v2/orders", data=json.dumps(order).encode(),
            headers={"APCA-API-KEY-ID": self.key, "APCA-API-SECRET-KEY": self.secret,
                     "Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=15) as resp:
            return json.loads(resp.read())
