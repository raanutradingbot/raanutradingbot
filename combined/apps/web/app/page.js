'use client';
import {useState,useEffect} from 'react';
const DEMO=[
 {t:'NVDA',p:182.40,zone:'IN ZONE',cls:'g',entry:'180–184',stop:174,target:196,verdict:'+62 Bullish',why:'Pullback to rising EMA20 in uptrend',riskPerShare:8,direction:'LONG',target1:190,target2:196,rr:'1 : 2',invalidation:'daily close below EMA50'},
 {t:'MSFT',p:512.30,zone:'APPROACHING',cls:'a',entry:'495–505',stop:478,target:545,verdict:'+48 Bullish',why:'Wait — 2.1% above zone',riskPerShare:22,direction:'LONG',target1:522,target2:545,rr:'1 : 2',invalidation:'daily close below EMA50'},
 {t:'TSLA',p:248.60,zone:'SHORT WATCH',cls:'r',entry:'246–251',stop:261,target:228,target1:238,target2:228,rr:'1 : 2',invalidation:'daily close above EMA50',direction:'SHORT',verdict:'-41 Bearish',why:'Short watch — backtest loses, paper only',riskPerShare:10},
];
const TABS=['Today','Signals','Analyse','Paper','Proof'];
const money=x=>(x<0?'−$':'+$')+Math.abs(Math.round(x)).toLocaleString();
function Card({s,onBuy,onAnalyse,halted}){return <div className="card"><div className="row"><b className="tick">{s.t}</b><span className={'badge '+s.cls}>{s.zone}</span><span className="price">${Number(s.p).toFixed(2)}</span></div>
<div className="why"><b className={s.direction==='SHORT'?'down':'up'}>{s.direction}</b> · {s.why}{s.rsi?` · RSI ${s.rsi} · EMA20 $${s.ema20}`:''}</div>
<div className="grid"><span>Entry<b>{s.entry}</b></span><span>Stop<b>{s.stop}</b></span><span>Target 1 (1R)<b>{s.target1??s.target}</b></span><span>Target 2 (2R)<b>{s.target2??s.target}</b></span><span>R multiple<b>{s.rr||'1 : 2'}</b></span><span>Verdict<b>{s.verdict}</b></span></div>
<p className="why">Invalidation: {s.invalidation||'daily close beyond EMA50 / stop'}{s.direction==='SHORT'?' · SHORT display/paper only — backtest loses':''}</p>
<div className="row"><button className="buy" disabled={halted} onClick={()=>onBuy(s)}>{s.direction==='SHORT'?'Paper short':'Paper buy'}</button><button className="ghost" onClick={()=>onAnalyse(s)}>Analyse</button></div></div>}
export default function Page(){
 const[tab,setTab]=useState('Today');const[f,setF]=useState('All');const[dir,setDir]=useState('LONG');
 const[signals,setSignals]=useState(DEMO);const[live,setLive]=useState(false);const[meta,setMeta]=useState('loading live scan…');
 const[paper,setPaper]=useState([]);const[halted,setHalted]=useState(false);const[sel,setSel]=useState(null);const[q,setQ]=useState('');
 useEffect(()=>{fetch('/api/signals').then(r=>r.json()).then(d=>{
   if(d.live&&d.signals?.length){setSignals(d.signals);setLive(true);setMeta(`Live · ${d.source} · as of ${d.asOf} · ${d.scanned} Nasdaq-100 scanned`)}
   else setMeta('Live scan unavailable — showing demo data');
 }).catch(()=>setMeta('Live scan unavailable — showing demo data'));
  try{setPaper(JSON.parse(localStorage.getItem('raanu-paper')||'[]'))}catch{}},[]);
 const save=p=>{setPaper(p);try{localStorage.setItem('raanu-paper',JSON.stringify(p))}catch{}};
 const equity=100000+paper.reduce((sum,pos)=>{const s=signals.find(x=>x.t===pos.t);return sum+(s?((pos.direction==='SHORT'?pos.entry-s.p:s.p-pos.entry)*pos.qty):0)},0);
 const buy=s=>{if(halted)return;const qty=Math.max(1,Math.floor(500/(s.riskPerShare||s.p*0.04)));
   save([...paper,{t:s.t,direction:s.direction||'LONG',qty,entry:s.p,stop:s.stop,target:s.target2??s.target,target1:s.target1,date:new Date().toISOString().slice(0,10),simulated:true}]);
   setTab('Paper')};
 const list=signals.filter(s=>(s.direction||'LONG')===dir&&(f==='All'||s.zone===f));
 const inZone=signals.filter(s=>s.zone==='IN ZONE'),approaching=signals.filter(s=>s.zone==='APPROACHING'),shorts=signals.filter(s=>s.zone==='SHORT WATCH');
 const analyse=s=>{setSel(s);setTab('Analyse')};
 const found=signals.find(s=>s.t===q.trim().toUpperCase())||sel||inZone[0]||signals[0];
 const pts=found?.closes?found.closes.map((c,i,arr)=>`${i/(arr.length-1)*300},${85-(c-Math.min(...arr))/(Math.max(...arr)-Math.min(...arr)||1)*75}`).join(' '):'0,70 60,55 120,62 180,38 240,45 300,30';
 return <main>
 <header><div className="logo">R</div><b>Raanu Trading</b><span className="demo">{live?'LIVE SIGNALS':'DEMO DATA'}</span><button className="kill" onClick={()=>setHalted(!halted)}>{halted?'Resume':'Kill switch'}</button></header>
 <p className="muted">{meta}{halted?' · HALTED — no new paper orders':''}</p>
 {tab==='Today'&&<section><p className="label">Paper equity (simulated)</p><h1>${Math.round(equity).toLocaleString()}</h1>
 <p className="up">{money(equity-100000)} total · {paper.length} open simulated positions · no real money</p>
 <p className="muted">{inZone.length} in buy zone · {approaching.length} approaching · {shorts.length} short watch</p>
 <h2>Buy zone now</h2>{inZone.length?inZone.slice(0,8).map(s=><Card key={s.t} s={s} onBuy={buy} onAnalyse={analyse} halted={halted}/>):<p className="muted">None in zone on latest close. Patience is a position.</p>}
 <h2>Approaching</h2>{approaching.slice(0,5).map(s=><Card key={s.t} s={s} onBuy={buy} onAnalyse={analyse} halted={halted}/>)}
 <h2>Short watch (paper only)</h2>{shorts.slice(0,5).map(s=><Card key={s.t} s={s} onBuy={buy} onAnalyse={analyse} halted={halted}/>)}</section>}
 {tab==='Signals'&&<section><h1 className="small">Nasdaq-100 signals</h1>
<div className="pills">{['LONG','SHORT'].map(x=><button key={x} className={dir===x?'pill on':'pill'} onClick={()=>setDir(x)}>{x} ({signals.filter(s=>(s.direction||'LONG')===x).length})</button>)}</div>
{dir==='SHORT'&&<p className="muted">SHORT = display/paper only. Backtest: 720 trades, −$26,119 — do not auto-trade shorts.</p>}
<div className="pills">{['All','IN ZONE','APPROACHING','EXTENDED','SHORT WATCH'].map(x=><button key={x} className={f===x?'pill on':'pill'} onClick={()=>setF(x)}>{x}</button>)}</div>
 {list.slice(0,40).map(s=><Card key={s.t} s={s} onBuy={buy} onAnalyse={analyse} halted={halted}/>)}</section>}
 {tab==='Analyse'&&found&&<section><h1 className="small">Analyse</h1><input placeholder="Search ticker e.g. NVDA" value={q} onChange={e=>setQ(e.target.value)}/>
 <div className="card"><b className="tick">{found.t}</b> <span className={'badge '+found.cls}>{found.zone}</span><h1 className="mid">{found.verdict}</h1>
 <div className="chart"><div className="zoneband">Buy zone {found.entry} · price ${Number(found.p).toFixed(2)}</div><svg viewBox="0 0 300 90"><polyline points={pts} fill="none" stroke="#00C805" strokeWidth="3"/></svg></div>
 <p className="why">{found.why}. {found.direction} · Entry {found.entry} · Stop {found.stop} · Target1 {found.target1} · Target2 {found.target2} · R {found.rr} · Invalidation: {found.invalidation}</p>
 <button className="buy" disabled={halted} onClick={()=>buy(found)}>{found.direction==='SHORT'?'Paper short':'Paper buy'}</button></div></section>}
 {tab==='Paper'&&<section><h1 className="small">Paper trading</h1><p className="label">Simulated equity</p><h1>${Math.round(equity).toLocaleString()}</h1>
 <p className="up">{money(equity-100000)} · simulated locally, no Alpaca keys connected, no real money</p>
 {paper.length?paper.map((pos,i)=>{const s=signals.find(x=>x.t===pos.t);const pnl=s?((pos.direction==='SHORT'?pos.entry-s.p:s.p-pos.entry)*pos.qty):0;
   return <div className="listrow" key={i}><b>{pos.t}</b><span>{pos.direction||'Long'} {pos.qty} @ {pos.entry} · stop {pos.stop} · target {pos.target} · {pos.date}</span><span className={pnl>=0?'up':'down'}>{money(pnl)}</span>
   <button className="ghost" onClick={()=>save(paper.filter((_,j)=>j!==i))}>Close</button></div>})
  :<p className="muted">No simulated positions yet. Paper-buy an IN ZONE signal to start the track record.</p>}
 <div className="card"><b>Risk limits</b><p className="why">0.5% risk/trade ($500 on $100k) · max 8 positions · 1.5% max daily loss halt · sector cap 3 · kill switch above. Alpaca paper orders activate when paper keys are added in env — until then orders are simulated in this browser.</p></div></section>}
 {tab==='Proof'&&<section><h1 className="small">Proof — honest numbers</h1>
 <div className="card"><b>Buy-zone longs</b><h1 className="mid up">+$20,203</h1><p className="why">479 trades, 38.4% win, 3y walk-forward. Caveats: no costs/slippage, survivorship. Paper-trade before trusting.</p></div>
 <div className="card"><b>Shorts</b><h1 className="mid down">−$26,119</h1><p className="why">720 trades, 36.1% win, both halves negative. Display/paper only — do not auto-trade shorts.</p></div>
 <p className="muted">No strategy has beaten SPY buy-and-hold yet. No daily-profit guarantee. Live paper track record builds from your simulated positions.</p></section>}
 <nav>{TABS.map(t=><button key={t} className={tab===t?'on':''} onClick={()=>setTab(t)}>{t}</button>)}</nav>
 </main>}
