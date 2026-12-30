"""Risk manager + kill switch for paper auto-trader. No profit guarantee:
these rules bound loss and behaviour; they do not create edge."""
from dataclasses import dataclass, field

@dataclass
class RiskConfig:
    risk_per_trade_pct: float = 0.5      # of equity, per position
    max_positions: int = 8
    max_daily_loss_pct: float = 1.5      # halt new entries beyond this
    max_sector_positions: int = 3
    max_gross_exposure_pct: float = 80.0
    kill_switch: bool = False            # True = no new orders, exits only

@dataclass
class RiskManager:
    cfg: RiskConfig = field(default_factory=RiskConfig)
    day_start_equity: float = 100_000.0
    realised_today: float = 0.0

    def check(self, sig: dict, positions: dict, equity: float,
              sector_of: dict | None = None) -> tuple[bool, str]:
        if self.cfg.kill_switch:
            return False, "kill switch ON — exits only"
        if self.realised_today <= -self.cfg.max_daily_loss_pct/100*self.day_start_equity:
            return False, "max daily loss hit — halted for today"
        if len(positions) >= self.cfg.max_positions:
            return False, "max positions reached"
        if sig["ticker"] in positions:
            return False, "already in position"
        if sector_of:
            sec = sector_of.get(sig["ticker"])
            if sec and sum(1 for t in positions if sector_of.get(t)==sec) >= self.cfg.max_sector_positions:
                return False, f"sector cap ({sec})"
        gross = sum(abs(p.qty*p.entry) for p in positions.values())
        if gross > self.cfg.max_gross_exposure_pct/100*equity:
            return False, "gross exposure cap"
        return True, "ok"
