# Raanu Trading — Combined App (Phase 1)
Analyser + TradingBot in one product. Paper/signals only, never live money.
- apps/web — Next.js 5-tab UI (Today/Signals/Analyse/Paper/Proof), demo data fallback, ENGINE_URL env to connect engine.
- services/engine — FastAPI wrapping buyzone/paper_sim/risk/ndx100. Run: pip install -r requirements.txt && uvicorn main:app --port 8000
- packages/contracts — shared Signal schema.
Evidence: buy-zone longs +$20,203/479 trades walk-forward (caveats); shorts -$26,119/720 — display/paper only.

## Phase 2 — live signals
- Web: `GET /api/signals` (Next.js serverless) scans all 101 Nasdaq-100 names on Yahoo Finance daily OHLCV, computes EMA20/50/200, RSI, ATR, buy-zone/short-watch classification mirroring `services/engine/buyzone.py`. Edge-cached 1h; Vercel Cron warms it 22:30 UTC weekdays after US close. UI shows LIVE SIGNALS + as-of date, demo fallback labelled if scan fails.
- Engine: `services/engine/scan.py` same scan for Oracle/cron; alert design: diff today's IN_ZONE/SHORT_WATCH vs picks_log, send Telegram/push digest, dedupe.
- Paper: no Alpaca keys in env yet, so Paper buy creates a clearly-labelled simulated position persisted in browser localStorage, sized at 0.5% risk. Add Alpaca paper keys (paper URL hard-guarded in paper_sim.py) to switch to real paper orders. Shorts display/paper only — backtest loses.


## January 2027 strategy test baseline
- 2026-12-30: exited all Alpaca paper positions (19 closed incl. TXN), 0 positions, equity/cash $96,601.98, lifetime booked P&L -$3,398.02 vs $100,000 original.
- January picks tracked from $96,602 baseline: equity change, booked+open P&L, win rate, avg R, max drawdown, vs SPY.
- Weekly profitability review Fridays after US close; improve filters/targets/trailing from evidence, no overfitting. Confident execute-ready LONG/SHORT only, Telegram short alerts, stop+trailing default ON, shorts paper-only.

## Continuous strategy learning
- Weekly walk-forward re-backtest (Vercel Cron Sat 10:00 UTC → `/api/learning`): winner, breakout+momentum, FULL composite (momentum/breakout+RSI+RS vs QQQ+volume+VIX regime+QQQ trend+earnings-spike avoidance), composite+RS, buy-zone, short breakdown. Train 1y / test 1y out-of-sample, costs, next-open entry.
- Promotion only on out-of-sample evidence (test return + PF beat winner, DD not >5pp worse, ≥30 trades, train positive). Parameters never auto-tuned; stability reported.
- 2026-12-31: FULL composite train +16.8% → test −1.7% (overfit), NOT promoted. Winner Momentum+RSI50–65 test +19.2%, PF 1.25 stays execute-ready.
- Paper outcomes tracked since 2026-12-30 baseline $96,601.98 in Proof.
