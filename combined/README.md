# Raanu Trading — Combined App (Phase 1)
Analyser + TradingBot in one product. Paper/signals only, never live money.
- apps/web — Next.js 5-tab UI (Today/Signals/Analyse/Paper/Proof), demo data fallback, ENGINE_URL env to connect engine.
- services/engine — FastAPI wrapping buyzone/paper_sim/risk/ndx100. Run: pip install -r requirements.txt && uvicorn main:app --port 8000
- packages/contracts — shared Signal schema.
Evidence: buy-zone longs +$20,203/479 trades walk-forward (caveats); shorts -$26,119/720 — display/paper only.
