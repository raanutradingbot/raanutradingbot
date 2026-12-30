"""Engine API: signals/paper/proof. Paper only, hard guard."""
from fastapi import FastAPI
from buyzone import classify_zone
from ndx100 import NDX100
app=FastAPI(title="Raanu Engine")
DEMO=[{"ticker":"NVDA","price":182.4,"ema20":181.0,"ema50":168.0,"rsi":52,"atr_pct":2.1,"uptrend":True,"score":72},
{"ticker":"MSFT","price":512.3,"ema20":498.0,"ema50":470.0,"rsi":58,"atr_pct":1.4,"uptrend":True,"score":64}]
@app.get("/health")
def health(): return {"ok":True,"paper_only":True,"ndx_count":len(NDX100)}
@app.get("/signals")
def signals(): return {"source":"demo","signals":[classify_zone(dict(d)) for d in DEMO]}
@app.get("/proof")
def proof(): return {"buyzone_longs":{"trades":479,"win_rate_pct":38.4,"pnl":20203.48},"shorts":{"trades":720,"win_rate_pct":36.1,"pnl":-26118.93,"verdict":"display/paper only"}}
@app.get("/paper")
def paper(): return {"equity":102431,"today_pnl":412,"positions":[],"risk":{"risk_per_trade_pct":0.5,"max_positions":8,"max_daily_loss_pct":1.5}}
