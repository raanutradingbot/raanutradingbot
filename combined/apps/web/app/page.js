'use client';
import {useState} from 'react';
const SIGNALS=[
 {t:'NVDA',p:182.40,zone:'IN ZONE',cls:'g',entry:'180–184',stop:174,target:196,verdict:'+62 Bullish',why:'Pullback to rising EMA20 in uptrend'},
 {t:'AVGO',p:341.10,zone:'IN ZONE',cls:'g',entry:'336–345',stop:322,target:379,verdict:'+54 Bullish',why:'Leader dip, RSI recovering'},
 {t:'MSFT',p:512.30,zone:'APPROACHING',cls:'a',entry:'495–505',stop:478,target:545,verdict:'+48 Bullish',why:'Wait — 2.1% above zone'},
 {t:'META',p:598.00,zone:'EXTENDED',cls:'x',entry:'—',stop:'—',target:'—',verdict:'+35 Neutral',why:'Too extended — wait for pullback'},
 {t:'TSLA',p:248.60,zone:'SHORT WATCH',cls:'r',entry:'Paper only',stop:'—',target:'—',verdict:'-41 Bearish',why:'Short watch — backtest loses, paper only'},
];
const TABS=['Today','Signals','Analyse','Paper','Proof'];
function Card({s}){return <div className="card"><div className="row"><b className="tick">{s.t}</b><span className={'badge '+s.cls}>{s.zone}</span><span className="price">${s.p.toFixed(2)}</span></div>
<div className="why">{s.why}</div><div className="grid"><span>Entry<b>{s.entry}</b></span><span>Stop<b>{s.stop}</b></span><span>Target 2R<b>{s.target}</b></span><span>Verdict<b>{s.verdict}</b></span></div>
<div className="row"><button className="buy">Paper buy</button><button className="ghost">Analyse</button></div></div>}
export default function Page(){const[tab,setTab]=useState('Today');const[f,setF]=useState('All');
 const list=SIGNALS.filter(s=>f==='All'||s.zone===f);
 return <main>
 <header><div className="logo">R</div><b>Raanu Trading</b><span className="demo">DEMO DATA</span><button className="kill">Kill switch</button></header>
 {tab==='Today'&&<section><p className="label">Paper equity</p><h1>$102,431</h1><p className="up">Today +$412 (+0.4%) · Win 41% · Open risk 1.2%</p>
 <p className="muted">Market: SPY uptrend · QQQ sideways · as of demo</p><h2>Buy zone now</h2>{SIGNALS.filter(s=>s.zone==='IN ZONE').map(s=><Card key={s.t} s={s}/>)}
 <h2>Approaching</h2>{SIGNALS.filter(s=>s.zone==='APPROACHING').map(s=><Card key={s.t} s={s}/>)}</section>}
 {tab==='Signals'&&<section><h1 className="small">Nasdaq-100 signals</h1><div className="pills">{['All','IN ZONE','APPROACHING','EXTENDED','SHORT WATCH'].map(x=><button key={x} className={f===x?'pill on':'pill'} onClick={()=>setF(x)}>{x}</button>)}</div>
 {list.map(s=><Card key={s.t} s={s}/>)}</section>}
 {tab==='Analyse'&&<section><h1 className="small">Analyse</h1><input placeholder="Search ticker e.g. NVDA"/><div className="card"><b className="tick">NVDA</b> <span className="badge g">IN ZONE</span><h1 className="mid">+62 Bullish</h1>
 <div className="chart"><div className="zoneband">Buy zone 180–184</div><svg viewBox="0 0 300 90"><polyline points="0,70 60,55 120,62 180,38 240,45 300,30" fill="none" stroke="#00C805" strokeWidth="3"/></svg></div>
 <p className="why">Entry 180–184 · Stop 174 · Target 196 · Invalidation: close below EMA50</p></div></section>}
 {tab==='Paper'&&<section><h1 className="small">Paper trading</h1><p className="label">Equity</p><h1>$102,431</h1><p className="up">+$2,431 total · paper only, no real money</p>
 {[['NVDA','Long 25 @ 181.20','+$96'],['AVGO','Long 12 @ 338.50','+$31'],['MSFT','Closed','+$184']].map(r=><div className="listrow" key={r[0]}><b>{r[0]}</b><span>{r[1]}</span><span className="up">{r[2]}</span></div>)}
 <div className="card"><b>Risk limits</b><p className="why">0.5% risk/trade · max 8 positions · 1.5% max daily loss halt · sector cap 3 · kill switch above</p></div></section>}
 {tab==='Proof'&&<section><h1 className="small">Proof — honest numbers</h1>
 <div className="card"><b>Buy-zone longs</b><h1 className="mid up">+$20,203</h1><p className="why">479 trades, 38.4% win, 3y walk-forward. Caveats: no costs/slippage, survivorship. Paper-trade before trusting.</p></div>
 <div className="card"><b>Shorts</b><h1 className="mid down">−$26,119</h1><p className="why">720 trades, 36.1% win, both halves negative. Display/paper only — do not auto-trade shorts.</p></div>
 <p className="muted">No strategy has beaten SPY buy-and-hold yet. No daily-profit guarantee.</p></section>}
 <nav>{TABS.map(t=><button key={t} className={tab===t?'on':''} onClick={()=>setTab(t)}>{t}</button>)}</nav>
 </main>}
