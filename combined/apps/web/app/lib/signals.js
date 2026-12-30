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
  const dist=(price/e20-1)*100;
  let zone='NO ZONE';
  if(uptrend){
    if(dist>=-1&&dist<=1.5&&R>=35&&R<=62)zone='IN ZONE';
    else if(dist>1.5&&dist<=4.5&&R<=68)zone='APPROACHING';
    else if(dist>4.5)zone='EXTENDED';
    else if(dist<-1)zone='BELOW ZONE';
    else zone=R>62?'APPROACHING':'BELOW ZONE';
  } else if(downtrend&&dist>=-4.5&&dist<=1.5&&R>=40&&R<=65) zone='SHORT WATCH';
  const direction=(downtrend||(!uptrend&&price<e200))?'SHORT':'LONG';
  const lo=e20*0.99,hi=e20*1.015,mid=(lo+hi)/2;
  const stop=direction==='LONG'?mid-1.5*A:mid+1.5*A;
  const risk=Math.abs(mid-stop);
  const target1=direction==='LONG'?mid+risk:mid-risk;
  const target2=direction==='LONG'?mid+2*risk:mid-2*risk;
  const invalidation=direction==='LONG'?`daily close below EMA50 ($${r2(e50)}) or stop $${r2(stop)}`:`daily close above EMA50 ($${r2(e50)}) or stop $${r2(stop)}`;
  const verdict=Math.max(-100,Math.min(100,Math.round((price>e50?25:-25)+(e50>e200?25:-25)+(e20>e50?20:-20)+(R-50)*0.6)));
  const why=zone==='IN ZONE'?'In buy zone — pullback to rising EMA20 in uptrend'
    :zone==='APPROACHING'?`Wait — ${r2(dist-1.5)}% above zone`
    :zone==='EXTENDED'?'Too extended — wait for pullback'
    :zone==='SHORT WATCH'?'Short watch — rally into falling EMA20, paper only, backtest loses'
    :zone==='BELOW ZONE'?'Below zone — wait to reclaim EMA20':'No setup — trend gate failed';
  return {t:ticker,p:r2(price),zone,cls:zone==='IN ZONE'?'g':zone==='APPROACHING'?'a':zone==='SHORT WATCH'?'r':'x',
    direction,entry:`${r2(lo)}–${r2(hi)}`,entryMid:r2(mid),
    stop:r2(stop),target:r2(target2),target1:r2(target1),target2:r2(target2),
    rr:'1 : 2',invalidation,
    riskPerShare:r2(risk),ema20:r2(e20),ema50:r2(e50),rsi:r2(R),dist:r2(dist),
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
  return analyse(t,rows.map(x=>x[0]),rows.map(x=>x[1]),rows.map(x=>x[2]),rows.map(x=>x[3]),rows.map(x=>x[4]),rows.map(x=>x[5]));
}

export async function scan(){
  const out=[];let failed=0;
  for(let i=0;i<NDX100.length;i+=20){
    const batch=await Promise.allSettled(NDX100.slice(i,i+20).map(fetchTicker));
    for(const b of batch){if(b.status==='fulfilled'&&b.value)out.push(b.value);else failed++}
  }
  const rank={'IN ZONE':0,'APPROACHING':1,'SHORT WATCH':2,'BELOW ZONE':3,'EXTENDED':4,'NO ZONE':5};
  out.sort((a,b)=>rank[a.zone]-rank[b.zone]||Math.abs(a.dist)-Math.abs(b.dist));
  const asOf=out.reduce((m,s)=>s.asOf>m?s.asOf:m,'');
  return {source:'Yahoo Finance daily',asOf,scanned:out.length,failed,signals:out};
}
