import json,urllib.request,time,math,os
import pandas as pd, numpy as np
NDX=["ADBE","AMD","ABNB","ANT","GOOGL","GOOG","AMZN","AEP","AMGN","ADI","AAPL","AMAT","APP","ARM","ASML","ALAB","ADSK","ADP","AXON","BKR","BKNG","AVGO","CDNS","CTAS","CSCO","CCEP","CMCSA","CEG","CPRT","GM","COST","CRWD","CSX","DDOG","HLT","FANG","DASH","EXC","FAST","FER","FTNT","GEHC","GILD","HONA","HON","IDXX","INTC","INTU","ISRG","KDP","KLAC","LRCX","LIN","LITE","MAR","MRVL","MELI","META","KMB","MU","MSFT","MSTR","MRNA","MDLZ","MPWR","MNST","NBIS","NFLX","NVDA","NXPI","ORLY","MDLN","PCAR","PLTR","PANW","PAYX","PYPL","PDD","PEP","QCOM","REGN","RKLB","ROP","ROST","SNDK","STX","SHOP","SPCX","SBUX","SNPS","TMUS","TTWO","TER","TSLA","TXN","TRI","VRTX","WMT","WDC","WDAY","XEL","QQQ"]
CACHE="/tmp/ndx3y.json"
def fetch_all():
 if os.path.exists(CACHE): return json.load(open(CACHE))
 data={}
 for t in NDX:
  try:
   req=urllib.request.Request(f"https://query1.finance.yahoo.com/v8/finance/chart/{t}?range=3y&interval=1d",headers={"User-Agent":"Mozilla/5.0"})
   d=json.load(urllib.request.urlopen(req,timeout=20));r=d["chart"]["result"][0];q=r["indicators"]["quote"][0]
   rows=[[r["timestamp"][i],q["open"][i],q["high"][i],q["low"][i],q["close"][i],q["volume"][i]] for i in range(len(r["timestamp"])) if q["close"][i] and q["open"][i]]
   data[t]=rows;print(t,len(rows))
  except Exception as e: print("skip",t,e)
  time.sleep(.08)
 json.dump(data,open(CACHE,"w"));return data

def prep(rows):
 df=pd.DataFrame(rows,columns=["ts","o","h","l","c","v"]);df["date"]=pd.to_datetime(df.ts,unit="s",utc=True).dt.tz_convert("America/New_York").dt.normalize().dt.tz_localize(None)
 df=df.drop_duplicates("date").set_index("date").sort_index()
 c=df.c
 for n in [20,50,200]: df[f"e{n}"]=c.ewm(span=n,adjust=False).mean()
 d=c.diff();g=d.clip(lower=0).ewm(alpha=1/14,adjust=False).mean();l=(-d.clip(upper=0)).ewm(alpha=1/14,adjust=False).mean();df["rsi"]=100-100/(1+g/l)
 tr=pd.concat([df.h-df.l,(df.h-c.shift()).abs(),(df.l-c.shift()).abs()],axis=1).max(axis=1);df["atr"]=tr.rolling(14).mean()
 df["macd"]=c.ewm(span=12,adjust=False).mean()-c.ewm(span=26,adjust=False).mean();df["macds"]=df.macd.ewm(span=9,adjust=False).mean()
 df["bbm"]=c.rolling(20).mean();sd=c.rolling(20).std();df["bbl"]=df.bbm-2*sd;df["bbu"]=df.bbm+2*sd
 df["hi20"]=df.h.shift(1).rolling(20).max();df["lo20"]=df.l.shift(1).rolling(20).min();df["hi252"]=df.h.shift(1).rolling(252).max()
 df["ret20"]=c/c.shift(20)-1;df["volavg"]=df.v.shift(1).rolling(20).mean()
 return df

def signals(df):
 c,e20,e50,e200,r=df.c,df.e20,df.e50,df.e200,df.rsi;up=(c>e50)&(e50>e200);dn=(c<e50)&(e50<e200);dist=c/e20-1
 return {
 "Buy-zone pullback":(1,up&(e20>e20.shift(5))&(dist>=-.01)&(dist<=.015)&r.between(35,62)),
 "Breakout 20d":(1,up&(c>df.hi20)&(df.v>1.2*df.volavg)),
 "Momentum 20d":(1,up&(df.ret20>.10)&(c>e20)),
 "Mean reversion RSI<30":(1,(c>e200)&(r<30)&(r>r.shift(1))),
 "EMA 20/50 cross":(1,(e20>e50)&(e20.shift(1)<=e50.shift(1))&(c>e200)),
 "RSI cross 50":(1,up&(r>50)&(r.shift(1)<=50)),
 "MACD cross":(1,up&(df.macd>df.macds)&(df.macd.shift(1)<=df.macds.shift(1))),
 "Bollinger bounce":(1,(c>e200)&(c.shift(1)<df.bbl.shift(1))&(c>df.bbl)),
 "Minervini breakout":(1,up&(e20>e50)&(c>.75*df.hi252)&(c>df.hi20)),
 "Short breakdown":(-1,dn&(c<df.lo20)),
 "Short rally to EMA20":(-1,dn&(e20<e20.shift(5))&(dist>=-.015)&(dist<=.015)&r.between(40,60)),
 "Short RSI>70":(-1,dn&(r>70)),
 "Breakout+Momentum":(1,up&(c>df.hi20)&(df.v>1.2*df.volavg)&(df.ret20>.05)),
 "Breakout RSI50-70":(1,up&(c>df.hi20)&(df.v>1.2*df.volavg)&r.between(50,70)),
 "Momentum+RSI50-65":(1,up&(df.ret20>.10)&(c>e20)&r.between(50,65)),
 }

# Portfolio sim per strategy/period. Signal at close t, entry next open, stop1.5ATR target3ATR(2R), max20d, max8 pos, risk0.5% equity, cost10bps round? 5bps each side.
def simulate(data,sigmap,start,end):
 dates=sorted({d for df in data.values() for d in df.index if start<=d<=end})
 eq=100000.;curve=[];pos={};trades=[];pending=[]
 # index lookup
 for date in dates:
  # exits/entries at open then intraday stop/target using o/h/l
  for t in list(pos):
   df=data[t]
   if date not in df.index: continue
   row=df.loc[date];p=pos[t];exitp=None;reason=None
   if p["side"]==1:
    if row.o<=p["stop"]:exitp,reason=row.o,"stop-gap"
    elif row.l<=p["stop"]:exitp,reason=p["stop"],"stop"
    elif row.h>=p["target"]:exitp,reason=p["target"],"target"
   else:
    if row.o>=p["stop"]:exitp,reason=row.o,"stop-gap"
    elif row.h>=p["stop"]:exitp,reason=p["stop"],"stop"
    elif row.l<=p["target"]:exitp,reason=p["target"],"target"
   if exitp is None and p["days"]>=20:exitp,reason=row.o,"time"
   if exitp is not None:
    pnl=p["side"]*(exitp-p["entry"])*p["shares"]-0.0005*exitp*p["shares"];eq+=pnl;trades.append({"t":t,"pnl":pnl,"date":str(date.date()),"reason":reason});del pos[t]
   else:p["days"]+=1
  # entries pending from prior close
  for t,side,atr in pending:
   if t in pos or len(pos)>=8:continue
   df=data[t]
   if date not in df.index:continue
   entry=float(df.loc[date].o)*(1+side*0.0005);risk=1.5*atr
   if risk<=0 or entry<=0:continue
   shares=min(eq*0.005/risk, eq*0.15/entry)
   if shares<1:continue
   eq-=0.0005*entry*shares
   pos[t]={"side":side,"entry":entry,"shares":shares,"stop":entry-side*risk,"target":entry+side*targetR*risk,"days":0}
  pending=[]
  # mark equity approx cash+open pnl (eq is cash-ish incl entry cost not principal; add open pnl)
  openpnl=0
  for t,p in pos.items():
   df=data[t]
   if date in df.index:openpnl+=p["side"]*(float(df.loc[date].c)-p["entry"])*p["shares"]
  curve.append((date,eq+openpnl))
  # signals today for tomorrow
  for t,df in data.items():
   if t=="QQQ" or date not in df.index:continue
   s=sigmap[t]
   # s is dict name->(side,series)
   pass
  # filled by caller via closure? handled below
 return eq,curve,trades,pos

def run_strategy(data,all_sigs,name,start,end,targetR=2):
 dates=sorted({d for t,df in data.items() if t!="QQQ" for d in df.index if start<=d<=end})
 eq=100000.;curve=[];pos={};trades=[];pending=[]
 for date in dates:
  for t in list(pos):
   df=data[t]
   if date not in df.index:continue
   row=df.loc[date];p=pos[t];exitp=None
   if p["side"]==1:
    if row.o<=p["stop"]:exitp=row.o
    elif row.l<=p["stop"]:exitp=p["stop"]
    elif row.h>=p["target"]:exitp=p["target"]
   else:
    if row.o>=p["stop"]:exitp=row.o
    elif row.h>=p["stop"]:exitp=p["stop"]
    elif row.l<=p["target"]:exitp=p["target"]
   if exitp is None and p["days"]>=20:exitp=row.o
   if exitp is not None:
    pnl=p["side"]*(exitp-p["entry"])*p["shares"]-0.0005*exitp*p["shares"];eq+=pnl;trades.append(pnl);del pos[t]
   else:p["days"]+=1
  for t,side,atr in pending:
   if t in pos or len(pos)>=8:continue
   df=data[t]
   if date not in df.index:continue
   entry=float(df.loc[date].o)*(1+side*0.0005);risk=1.5*atr
   shares=min(eq*0.005/risk,eq*0.15/entry)
   if shares<1:continue
   eq-=0.0005*entry*shares;pos[t]={"side":side,"entry":entry,"shares":shares,"stop":entry-side*risk,"target":entry+side*targetR*risk,"days":0}
  openpnl=sum(p["side"]*(float(data[t].loc[date].c)-p["entry"])*p["shares"] for t,p in pos.items() if date in data[t].index)
  curve.append(eq+openpnl)
  pending=[]
  for t,df in data.items():
   if t=="QQQ" or date not in df.index:continue
   side,ser=all_sigs[t][name]
   a=float(df.loc[date].atr)
   if bool(ser.loc[date]) and a==a and a>0:pending.append((t,side,a))
 # close at end
 final=curve[-1] if curve else eq
 s=pd.Series(curve);rets=s.pct_change().dropna();dd=(s/s.cummax()-1).min() if len(s) else 0
 sharpe=float(rets.mean()/rets.std()*math.sqrt(252)) if len(rets)>2 and rets.std()>0 else 0
 return {"return_pct":round((final/100000-1)*100,2),"sharpe":round(sharpe,2),"maxdd_pct":round(float(dd)*100,2),"trades":len(trades),"win_pct":round(100*np.mean([x>0 for x in trades]),1) if trades else 0,"pnl":round(final-100000) if final==final else 0,"profit_factor":round(sum(x for x in trades if x>0)/abs(sum(x for x in trades if x<0)),2) if any(x<0 for x in trades) else 0}

raw=fetch_all();data={t:prep(r) for t,r in raw.items() if len(r)>300}
print("tickers",len(data))
end=max(df.index.max() for df in data.values());start=end-pd.DateOffset(years=2);mid=start+pd.DateOffset(years=1)
print("period",start.date(),mid.date(),end.date())
all_sigs={t:signals(df) for t,df in data.items() if t!="QQQ"}
names=list(next(iter(all_sigs.values())).keys());out=[]
for n in names:
 tr=run_strategy(data,all_sigs,n,start,mid);te=run_strategy(data,all_sigs,n,mid,end);full=run_strategy(data,all_sigs,n,start,end)
 out.append({"strategy":n,"train":tr,"test":te,"full2y":full});print(n,tr,te,full)
# QQQ buyhold
q=data["QQQ"];qs=q[(q.index>=start)&(q.index<=end)].c;print("QQQ",round((qs.iloc[-1]/qs.iloc[0]-1)*100,2))
for n in ["Breakout 20d","Breakout+Momentum","Momentum 20d"]:
 for tr_ in [0.5,1,1.5,2]:
  print("TARGET",n,tr_,run_strategy(data,all_sigs,n,start,mid,tr_),run_strategy(data,all_sigs,n,mid,end,tr_))
json.dump({"period":[str(start.date()),str(mid.date()),str(end.date())],"tickers":len(data)-1,"qqq_pct":round(float(qs.iloc[-1]/qs.iloc[0]-1)*100,2),"results":out},open("/tmp/strategy_results.json","w"),indent=1)
