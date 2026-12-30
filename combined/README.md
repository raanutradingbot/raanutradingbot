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
