// Live Nasdaq-100 scanner: Yahoo Finance daily OHLCV -> buy-zone / short-watch.
// Mirrors services/engine/buyzone.py so web (serverless) and engine agree.
export const NDX100=["ADBE","AMD","ABNB","ANT","GOOGL","GOOG","AMZN","AEP","AMGN","ADI","AAPL","AMAT","APP","ARM","ASML","ALAB","ADSK","ADP","AXON","BKR","BKNG","AVGO","CDNS","CTAS","CSCO","CCEP","CMCSA","CEG","CPRT","GM","COST","CRWD","CSX","DDOG","HLT","FANG","DASH","EXC","FAST","FER","FTNT","GEHC","GILD","HONA","HON","IDXX","INTC","INTU","ISRG","KDP","KLAC","LRCX","LIN","LITE","MAR","MRVL","MELI","META","KMB","MU","MSFT","MSTR","MRNA","MDLZ","MPWR","MNST","NBIS","NFLX","NVDA","NXPI","ORLY","MDLN","PCAR","PLTR","PANW","PAYX","PYPL","PDD","PEP","QCOM","REGN","RKLB","ROP","ROST","SNDK","STX","SHOP","SPCX","SBUX","SNPS","TMUS","TTWO","TER","TSLA","TXN","TRI","VRTX","WMT","WDC","WDAY","XEL"];

const ema=(a,n)=>{const k=2/(n+1);let e=a[0];for(let i=1;i<a.length;i++)e=a[i]*k+e*(1-k);return e};
const emaPrev=(a,n)=>ema(a.slice(0,-5),n);
function rsi(c,n=14){let g=0,l=0;for(let i=c.length-n;i<c.length;i++){const d=c[i]-c[i-1];if(d>0)g+=d;else l-=d}return l===0?100:100-100/(1+g/l)}
function atr(h,l,c,n=14){let s=0;for(let i=c.length-n;i<c.length;i++)s+=Math.max(h[i]-l[i],Math.abs(h[i]-c[i-1]),Math.abs(l[i]-c[i-1]));return s/n}
const r2=x=>Math.round(x*100)/100;

export function analyse(ticker,ts,o,h,l,c,v){
  const i=c.length-1, price=c[i];
  if(i<210||!price) return null;
  const e20=ema(c,20),e50=ema(c,50),e200=ema(c,200),R=rsi(c),A=atr(h,l,c);
  const uptrend=price>e50&&e50>e200&&e20>emaPrev(c,20);
  const downtrend=price<e50&&e50<e200&&e20<emaPrev(c,20);
  const dist=(price/e20-1)*100;const ret20=c[i]/c[i-20]-1;const hi20b=Math.max(...h.slice(-21,-1));
  let zone='NO ZONE';
  if(uptrend){
    if(dist>=-1&&dist<=1.5&&R>=35&&R<=62)zone='IN ZONE';
    else if(dist>1.5&&dist<=4.5&&R<=68)zone='APPROACHING';
    else if(dist>4.5)zone='EXTENDED';
    else if(dist<-1)zone='BELOW ZONE';
    else zone=R>62?'APPROACHING':'BELOW ZONE';
  } else if(downtrend&&dist>=-4.5&&dist<=1.5&&R>=40&&R<=65) zone='SHORT WATCH';
  const direction=(downtrend||(!uptrend&&price<e200))?'SHORT':'LONG';
  const winnerLong=uptrend&&ret20>0.10&&price>e20&&R>=50&&R<=65;
  const breakoutMom=uptrend&&price>hi20b&&ret20>0.05;
  if(winnerLong)zone='MOMENTUM';
  const lo=winnerLong?price*0.995:e20*0.99,hi=winnerLong?price*1.005:e20*1.015,mid=winnerLong?price:(lo+hi)/2;
  // ---- Auto targets from historical pattern (no manual input) ----
  // Pivot swing highs/lows (5-bar fractals, last 150 bars), 60-bar range,
  // ATR projection, Fibonacci extension of the last impulse.
  const pivH=[],pivL=[];
  for(let j=Math.max(2,i-150);j<i-1;j++){
    if(h[j]>=h[j-1]&&h[j]>=h[j-2]&&h[j]>=h[j+1]&&h[j]>=h[j+2])pivH.push(h[j]);
    if(l[j]<=l[j-1]&&l[j]<=l[j-2]&&l[j]<=l[j+1]&&l[j]<=l[j+2])pivL.push(l[j]);
  }
  const hi60=Math.max(...h.slice(-60)),lo60=Math.min(...l.slice(-60));
  const hi20=Math.max(...h.slice(-20)),lo20=Math.min(...l.slice(-20));
  const long=direction==='LONG';
  // Stop: structure-aware — beyond recent swing, bounded 1–2 ATR from entry.
  let stop=long?Math.min(mid-1.0*A,Math.max(mid-2.0*A,lo20-0.25*A))
               :Math.max(mid+1.0*A,Math.min(mid+2.0*A,hi20+0.25*A));
  if(winnerLong)stop=mid-1.5*A;
  const risk=Math.abs(mid-stop);
  const resistances=[...new Set(pivH.filter(x=>x>mid+risk*0.6))].sort((a,b)=>a-b);
  const supports=[...new Set(pivL.filter(x=>x<mid-risk*0.6))].sort((a,b)=>b-a);
  const range=hi60-lo60;
  const fib127=long?lo60+range*1.272:hi60-range*1.272;
  const fib161=long?lo60+range*1.618:hi60-range*1.618;
  let target1,target2,targetReason;
  if(winnerLong){target1=mid+1.5*A;target2=mid+3*A;targetReason=`Momentum winner: stop 1.5×ATR, target 3×ATR (2R), ATR $${r2(A)}, 20d return ${r2(ret20*100)}%`}
  if(winnerLong){}else if(long){
    const atrT1=mid+1.5*A,atrT2=mid+3*A;
    target1=resistances[0]&&resistances[0]<atrT1*1.03?resistances[0]:atrT1;
    const cands=[resistances[1],fib127,atrT2].filter(x=>x&&x>target1+risk*0.4&&x<mid+risk*4);
    target2=cands.length?Math.max(...cands):Math.max(atrT2,target1+risk);
    targetReason=`T1 ${resistances[0]&&target1===resistances[0]?'prior swing resistance':'1.5×ATR'} $${r2(target1)} · T2 ${target2===fib127?'Fib 1.272 extension':target2===resistances[1]?'next swing resistance':'3×ATR measured move'} $${r2(target2)} · 60d range $${r2(lo60)}–$${r2(hi60)}, ATR $${r2(A)}`;
  }else{
    const atrT1=mid-1.5*A,atrT2=mid-3*A;
    target1=supports[0]&&supports[0]>atrT1*0.97?supports[0]:atrT1;
    const cands=[supports[1],fib127,atrT2].filter(x=>x&&x<target1-risk*0.4&&x>mid-risk*4);
    target2=cands.length?Math.min(...cands):Math.min(atrT2,target1-risk);
    targetReason=`T1 ${supports[0]&&target1===supports[0]?'prior swing support':'1.5×ATR'} $${r2(target1)} · T2 ${target2===fib127?'Fib 1.272 extension':target2===supports[1]?'next swing support':'3×ATR measured move'} $${r2(target2)} · 60d range $${r2(lo60)}–$${r2(hi60)}, ATR $${r2(A)}`;
  }
  const rrNum=Math.abs(target2-mid)/risk;
  const invalidation=direction==='LONG'?`daily close below EMA50 ($${r2(e50)}) or stop $${r2(stop)}`:`daily close above EMA50 ($${r2(e50)}) or stop $${r2(stop)}`;
  const verdict=Math.max(-100,Math.min(100,Math.round((price>e50?25:-25)+(e50>e200?25:-25)+(e20>e50?20:-20)+(R-50)*0.6)));
  // ---- EXECUTE READY: confident only (all gates must pass) ----
  const volAvg=v&&v.length>21?v.slice(-21,-1).reduce((a,b)=>a+(b||0),0)/20:0;
  const volRatio=volAvg&&v[i]?Math.max(v[i],v[i-1]||0)/volAvg:1; // last bar may be partial intraday
  let confidence=0;const checks=[];
  const gate=(ok,pts,label)=>{if(ok)confidence+=pts;checks.push((ok?'✓ ':'✗ ')+label);return ok};
  let executeReady=false;
  if(long){
    const g=[gate(winnerLong,30,'momentum winner: 20d >10%, RSI 50-65, uptrend'),gate(verdict>=40,20,'verdict ≥ +40'),
      gate(rrNum>=2,20,'R ≥ 1:2'),gate(R>=50&&R<=65,15,'RSI 50–65'),gate(volRatio>=0.8,15,'volume ≥ 0.8× avg')];
    executeReady=g.every(Boolean)&&confidence>=85;
  }else{
    const g=[gate(zone==='SHORT WATCH',25,'short watch at falling EMA20'),gate(dist>=-1.5&&dist<=1.5,15,'at EMA20, not fallen away'),
      gate(verdict<=-50,20,'verdict ≤ −50'),gate(rrNum>=2,20,'R ≥ 1:2'),gate(R>=40&&R<=58,10,'RSI 40–58'),gate(volRatio>=0.8,10,'volume ≥ 0.8× avg')];
    executeReady=false; // shorts lost walk-forward, paper watch only
  }
  const why=executeReady?`EXECUTE READY — confident ${direction}, all gates pass`
     :zone==='MOMENTUM'?`Momentum winner — 20d +${r2(ret20*100)}%, RSI ${r2(R)}, uptrend`
    :zone==='IN ZONE'?'In buy zone (watch only — lost after costs in 2y test)'
    :zone==='APPROACHING'?`Wait — ${r2(dist-1.5)}% above zone`
    :zone==='EXTENDED'?'Too extended — wait for pullback'
    :zone==='SHORT WATCH'?'Short watch — rally into falling EMA20, paper only, backtest loses'
    :zone==='BELOW ZONE'?'Below zone — wait to reclaim EMA20':'No setup — trend gate failed';
  return {t:ticker,p:r2(price),zone,cls:zone==='IN ZONE'?'g':zone==='APPROACHING'?'a':zone==='SHORT WATCH'?'r':'x',
    direction,entry:`${r2(lo)}–${r2(hi)}`,entryMid:r2(mid),
    stop:r2(stop),target:r2(target2),target1:r2(target1),target2:r2(target2),
    rr:`1 : ${r2(rrNum)}`,targetReason,atr:r2(A),swingHigh:r2(hi60),swingLow:r2(lo60),invalidation,
    riskPerShare:r2(risk),ema20:r2(e20),ema50:r2(e50),rsi:r2(R),dist:r2(dist),
    executeReady,confidence,strategy:winnerLong?'Momentum+RSI winner':breakoutMom?'Breakout+Momentum':'Buy-zone/short watch',ret20:r2(ret20*100),volRatio:r2(volRatio),readyChecks:checks,
    verdict:`${verdict>0?'+':''}${verdict} ${verdict>20?'Bullish':verdict<-20?'Bearish':'Neutral'}`,
    why,asOf:new Date(ts[i]*1000).toISOString().slice(0,10),
    closes:c.slice(-60).map(r2)};
}

async function fetchTicker(t){
  const url=`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(t)}?range=2y&interval=1d`;
  const res=await fetch(url,{headers:{'User-Agent':'Mozilla/5.0'},next:{revalidate:3600}});
  if(!res.ok) throw new Error(t+' '+res.status);
  const j=await res.json(),r=j.chart.result[0],q=r.indicators.quote[0];
  const rows=r.timestamp.map((ts,i)=>[ts,q.open[i],q.high[i],q.low[i],q.close[i],q.volume[i]]).filter(x=>x[4]!=null);
  const cols=n=>rows.map(x=>x[n]);
  const cur=analyse(t,cols(0),cols(1),cols(2),cols(3),cols(4),cols(5));
  if(cur){ // was it already execute-ready last session? (stateless alert dedupe)
    const prev=analyse(t,cols(0).slice(0,-1),cols(1).slice(0,-1),cols(2).slice(0,-1),cols(3).slice(0,-1),cols(4).slice(0,-1),cols(5).slice(0,-1));
    cur.prevReady=!!(prev&&prev.executeReady&&prev.direction===cur.direction);
    cur.newReady=cur.executeReady&&!cur.prevReady;
  }
  return cur;
}

export async function scan(){
  const out=[];let failed=0;
  for(let i=0;i<NDX100.length;i+=20){
    const batch=await Promise.allSettled(NDX100.slice(i,i+20).map(fetchTicker));
    for(const b of batch){if(b.status==='fulfilled'&&b.value)out.push(b.value);else failed++}
  }
  const rank={'MOMENTUM':0,'IN ZONE':1,'APPROACHING':2,'SHORT WATCH':3,'BELOW ZONE':4,'EXTENDED':5,'NO ZONE':6};
  out.sort((a,b)=>(b.executeReady-a.executeReady)||rank[a.zone]-rank[b.zone]||b.confidence-a.confidence||Math.abs(a.dist)-Math.abs(b.dist));
  const asOf=out.reduce((m,s)=>s.asOf>m?s.asOf:m,'');
  return {source:'Yahoo Finance daily',asOf,scanned:out.length,failed,signals:out};
}
