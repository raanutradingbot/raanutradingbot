"""Live NDX100 scan: Yahoo daily OHLCV -> buy-zone/short-watch signals.
Mirrors apps/web/app/lib/signals.js. Run after US close or on demand:
  python scan.py            # prints top signals JSON
Scheduler: cron/systemd 22:30 UTC weekdays, or Vercel Cron warming /api/signals.
Alerts: pipe new IN_ZONE/SHORT_WATCH tickers vs yesterday's picks_log to Telegram/push.
"""
import json, urllib.request
from ndx100 import NDX100
from buyzone import classify_zone

def fetch(t):
    url=f"https://query1.finance.yahoo.com/v8/finance/chart/{t}?range=2y&interval=1d"
    req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0"})
    r=json.load(urllib.request.urlopen(req,timeout=20))["chart"]["result"][0]
    q=r["indicators"]["quote"][0]
    rows=[x for x in zip(r["timestamp"],q["high"],q["low"],q["close"]) if x[3] is not None]
    ts=[x[0] for x in rows]; h=[x[1] for x in rows]; l=[x[2] for x in rows]; c=[x[3] for x in rows]
    ema=lambda a,n: __import__("functools").reduce(lambda e,x:x*2/(n+1)+e*(1-2/(n+1)),a[1:],a[0])
    gains=sum(max(c[i]-c[i-1],0) for i in range(len(c)-14,len(c)))
    losses=sum(max(c[i-1]-c[i],0) for i in range(len(c)-14,len(c))) or 1e-9
    atr=sum(max(h[i]-l[i],abs(h[i]-c[i-1]),abs(l[i]-c[i-1])) for i in range(len(c)-14,len(c)))/14
    e20,e50,e200=ema(c,20),ema(c,50),ema(c,200)
    return {"ticker":t,"price":c[-1],"ema20":e20,"ema50":e50,"rsi":100-100/(1+gains/losses),
            "atr_pct":atr/c[-1]*100,"uptrend":c[-1]>e50>e200 and e20>ema(c[:-5],20),
            "as_of":__import__("datetime").datetime.utcfromtimestamp(ts[-1]).date().isoformat()}

def scan():
    out=[]
    for t in NDX100:
        try: out.append(classify_zone(fetch(t)))
        except Exception as e: print(t,"failed",e)
    rank={"IN_ZONE":0,"APPROACHING":1,"BELOW_ZONE":2,"EXTENDED":3,"NO_ZONE":4}
    return sorted(out,key=lambda r:(rank.get(r["zone"],4),abs(r.get("zone_distance_pct") or 99)))

if __name__=="__main__":
    print(json.dumps(scan()[:20],indent=1))
