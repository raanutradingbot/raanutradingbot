'use client';
import {useState,useEffect,useRef} from 'react';
const DEMO=[
 {t:'NVDA',p:182.40,zone:'IN ZONE',cls:'g',entry:'180–184',stop:174,target:196,verdict:'+62 Bullish',why:'Pullback to rising EMA20 in uptrend',riskPerShare:8,direction:'LONG',target1:190,target2:196,rr:'1 : 2',invalidation:'daily close below EMA50'},
 {t:'MSFT',p:512.30,zone:'APPROACHING',cls:'a',entry:'495–505',stop:478,target:545,verdict:'+48 Bullish',why:'Wait — 2.1% above zone',riskPerShare:22,direction:'LONG',target1:522,target2:545,rr:'1 : 2',invalidation:'daily close below EMA50'},
 {t:'TSLA',p:248.60,zone:'SHORT WATCH',cls:'r',entry:'246–251',stop:261,target:228,target1:238,target2:228,rr:'1 : 2',invalidation:'daily close above EMA50',direction:'SHORT',verdict:'-41 Bearish',why:'Short watch — backtest loses, paper only',riskPerShare:10},
];
const TABS=[['Home','⌂'],['Watchlist','☰'],['Portfolio','▦'],['Orders','▤'],['Proof','◈']];
const usd2=x=>'$'+Number(x).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const money=x=>(x<0?'−$':'+$')+Math.abs(Math.round(x)).toLocaleString();
const px=x=>'$'+Number(x).toFixed(2);
function Switch({on,onChange,label,sub,danger}){
 return <button type="button" className="switchrow" onClick={()=>onChange(!on)} aria-pressed={on}>
  <span><b>{label}</b>{sub&&<small>{sub}</small>}</span>
  <span className={'switch'+(on?' on':'')+(danger?' danger':'')}><span className="knob"/></span>
  <b className={on?(danger?'down':'up'):'muted'}>{on?'ON':'OFF'}</b></button>}
function MiniSwitch({on,onChange,label}){
 return <button type="button" className="miniswitch" onClick={()=>onChange(!on)} aria-pressed={on} aria-label={label+' '+(on?'on':'off')}>
  <span className="minilabel">{label}</span>
  <span className={'switch mini'+(on?' on':'')}><span className="knob"/></span>
  <b className={on?'up':'muted'}>{on?'ON':'OFF'}</b></button>}
function KillPill({halted,onToggle}){
 return <button type="button" className={'killpill'+(halted?' halted':'')} onClick={onToggle}
  aria-pressed={halted} aria-label={halted?'Kill switch on, trading halted. Tap to resume':'Kill switch off, trading on. Tap to halt new trades'}
  title={halted?'Kill switch ON — no new trades. Tap to resume':'Kill switch OFF — tap to stop new trades'}>
  <span className="killdot"/>
  <span className="killlabel">{halted?'Halted':'Trading'}</span>
  <span className="killtrack"><span className="killknob"/></span>
 </button>}
// --- Date clustering: executions/orders/closed trades grouped by Berlin date ---
const dateKey=v=>{if(!v)return 'unknown';
 if(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v))return v;
 const d=new Date(v);if(isNaN(d))return 'unknown';
 return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(d)};
const fmtDay=key=>{if(key==='unknown')return 'No date';
 const today=dateKey(new Date());
 const yest=dateKey(new Date(Date.now()-86400000));
 const label=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',weekday:'short',day:'numeric',month:'short',year:'numeric'}).format(new Date(key+'T12:00:00Z'));
 return key===today?`Today · ${label}`:key===yest?`Yesterday · ${label}`:label};
const fmtTime=v=>v?new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',hour:'2-digit',minute:'2-digit'}).format(new Date(v)):'';
function groupByDate(items,getDate,getPnl){
 const map=new Map();
 for(const item of items){const key=dateKey(getDate(item));
  if(!map.has(key))map.set(key,{key,items:[],pnl:0,hasPnl:false});
  const g=map.get(key);g.items.push(item);
  const p=getPnl?getPnl(item):null;
  if(p!=null&&!isNaN(p)){g.pnl+=p;g.hasPnl=true}}
 return [...map.values()].sort((a,b)=>b.key.localeCompare(a.key))}
function DateGroup({group,noun,pnlLabel='Day P&L',children}){
 const[open,setOpen]=useState(false); // collapsed by default
 const pnl=group.hasPnl?group.pnl:null;
 return <div className="dategroup">
  <button type="button" className="datehead" aria-expanded={open} onClick={()=>setOpen(!open)}>
   <span className="chev">{open?'▾':'▸'}</span>
   <span className="datelabel">{fmtDay(group.key)}</span>
   <span className="countpill">{group.items.length} {noun}{group.items.length===1?'':'s'}</span>
   <span className={'daypnl '+(pnl==null?'muted':pnl>=0?'up':'down')} title={pnlLabel}>{pnl==null?'—':money(pnl)}</span>
  </button>
  {open&&<div className="datebody">{children}</div>}
 </div>}
const fmtMonth=key=>key==='unknown'?'No date':new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',month:'long',year:'numeric'}).format(new Date(key+'-15T12:00:00Z'));
function MonthGroup({month,noun,children}){
 const[open,setOpen]=useState(false); // month collapsed by default
 const pnl=month.hasPnl?month.pnl:null;
 return <div className="monthgroup">
  <button type="button" className="datehead monthhead" aria-expanded={open} onClick={()=>setOpen(!open)}>
   <span className="chev">{open?'▾':'▸'}</span>
   <span className="datelabel">{fmtMonth(month.key)}</span>
   <span className="countpill">{month.count} {noun}{month.count===1?'':'s'}</span>
   <span className={'daypnl '+(pnl==null?'muted':pnl>=0?'up':'down')}>{pnl==null?'—':money(pnl)}</span>
  </button>
  {open&&<div className="monthbody">{children}</div>}
 </div>}
function GroupedByMonthDate({groups,noun,pnlLabel,prefix,renderItems}){
 const map=new Map();
 for(const g of groups){const mk=g.key==='unknown'?'unknown':g.key.slice(0,7);
  if(!map.has(mk))map.set(mk,{key:mk,groups:[],count:0,pnl:0,hasPnl:false});
  const m=map.get(mk);m.groups.push(g);m.count+=g.items.length;
  if(g.hasPnl){m.pnl+=g.pnl;m.hasPnl=true}}
 const months=[...map.values()].sort((a,b)=>b.key.localeCompare(a.key));
 return <>{months.map(m=><MonthGroup key={prefix+'-m-'+m.key} month={m} noun={noun}>
  {m.groups.map(g=><DateGroup key={prefix+'-'+g.key} noun={noun} pnlLabel={pnlLabel} group={g}>{renderItems(g)}</DateGroup>)}
 </MonthGroup>)}</>}
function Card({s,onExecute,onAnalyse,onWhy,halted}){
 const[open,setOpen]=useState(false);const short=s.direction==='SHORT';
 return <div className={'watchrow'+(s.executeReady?' ready':'')}>
  <button type="button" className="watchline" aria-expanded={open} onClick={()=>setOpen(!open)}>
   <span className="watchmain"><b>{s.t}</b><small className={short?'down':'up'}>{short?'SHORT':'LONG'}{s.executeReady?' · READY':''}</small></span>
   <span className="watchmid"><b>{px(s.p)}</b><small>Entry {s.entry}</small></span>
   <span className="watchtarget"><small>Target</small><b>{px(s.target2??s.target)}</b></span>
  </button>
  <span className="cardbtns"><button className="whybtn" onClick={()=>onWhy&&onWhy(s)}>Why?</button>
  <button className={short?'execute short smallbtn':'execute smallbtn'} disabled={halted} onClick={()=>onExecute(s)}>Execute</button></span>
  {open&&<div className="details">
   <div className="grid simplegrid"><span>Entry<b>{s.entry}</b></span><span>Stop<b>{px(s.stop)}</b></span><span>Target<b>{px(s.target2??s.target)}</b></span></div>
   <p className="why">{s.zone}{s.confidence!=null?` · confidence ${s.confidence}`:''} · {s.verdict}</p>
   <p className="why">{s.why}</p>
   {s.targetReason&&<p className="why">Target: {s.targetReason}</p>}
   <p className="why">Exit if: {s.invalidation||'daily close beyond EMA50 / stop'}{short?' · Paper only':''}</p>
   <button className="ghost" onClick={()=>onAnalyse(s)}>Analyse</button>
  </div>}
 </div>}
function AlpacaPositions({positions,meta2,quotes,dayPnl,onToggleProtection,onExit,onTrailing}){
 const[open,setOpen]=useState(true); // depot list visible
 const[openPos,setOpenPos]=useState(null); // each position collapsed to one line
 const total=positions.reduce((a,x)=>a+(x.unrealizedPnl||0),0);
 return <div className="poswrap"><button type="button" className="datehead sectionhead compacthead" aria-expanded={open} onClick={()=>setOpen(!open)}>
  <span className="chev">{open?'▾':'▸'}</span><span className="datelabel">Positions</span>
  <span className="countpill">{positions.length}</span>
  <span className={'daypnl '+(total>=0?'up':'down')}>{money(total)}</span></button>
 {open&&(positions.length?<div className="poslist">{positions.map(pos=>{const m=meta2[pos.symbol]||{};const liveP=quotes[pos.symbol]?.price;const expanded=openPos===pos.symbol;
  return <div className="posrow" key={pos.symbol}>
  <button type="button" className="posline" aria-expanded={expanded} onClick={()=>setOpenPos(expanded?null:pos.symbol)}>
   <span className="chev">{expanded?'▾':'▸'}</span><b className="postick">{pos.symbol}</b>
   <span className={'badge mini '+(pos.side==='short'?'r':'g')}>{pos.side==='short'?'SHORT':'LONG'}</span>
   <span className="posmeta">{Math.abs(pos.qty)} shares</span><span className="posvalue">${Math.round(Math.abs(pos.marketValue)).toLocaleString()}</span>
   <span className={'pospnl '+(pos.unrealizedPnl>=0?'up':'down')}>{money(pos.unrealizedPnl)} <small>({pos.unrealizedPct>=0?'+':''}{Number(pos.unrealizedPct).toFixed(1)}%)</small></span></button>
  {expanded&&<div className="posdetail">
  <div className="grid compactgrid"><span>Stop<b>{m.stop?px(m.stop):'—'}</b></span><span>Target 1<b>{m.target1?px(m.target1):'—'}</b></span><span>Target 2<b>{m.target?px(m.target):'—'}</b></span><span>Value<b>${Math.round(Math.abs(pos.marketValue)).toLocaleString()}</b></span></div>
  <div className="switchtrio">
   <MiniSwitch label="Stop loss" on={!!m.stopLossOn} onChange={v=>onToggleProtection(pos,'stop',v)}/>
   <MiniSwitch label="Target" on={!!m.targetOn} onChange={v=>onToggleProtection(pos,'target',v)}/>
   <MiniSwitch label="Trailing" on={m.trailingOn!==false} onChange={v=>onTrailing(pos,m,v)}/>
  </div>
  <div className="posactions"><span className="posmeta">Day P&amp;L {money(dayPnl)}{liveP?' · live':''}</span><button className="exit small" onClick={()=>onExit(pos)}>■ Exit {money(pos.unrealizedPnl)}</button></div>
  </div>}
  </div>})}</div>
 :<p className="muted posempty">No Alpaca positions yet. Tap ▶ Execute on any signal — it goes to Alpaca paper.</p>)}
 </div>}


// Zerodha Kite-style holdings row: Qty/Avg, symbol, invested, LTP (day%), P&L.
function KiteRow({symbol,side,qty,buy,now,pnl,pct,dayPct,children}){
 const[open,setOpen]=useState(false);
 const invested=buy*Math.abs(qty), current=now*Math.abs(qty);
 return <div className="kiterow">
  <button type="button" className="kitehit" aria-expanded={open} onClick={()=>setOpen(!open)}>
   <span className="kitetop"><span>Qty. {qty} &nbsp;•&nbsp; Avg. {Number(buy).toFixed(2)}</span>
    <span className={pct>=0?'up':'down'}>{pct>=0?'+':''}{Number(pct).toFixed(2)}%</span></span>
   <span className="kitemid"><b>{symbol}</b>{side==='SHORT'&&<span className="badge mini r">SHORT</span>}
    <b className={pnl>=0?'up':'down'}>{pnl>=0?'+':'−'}{usd2(Math.abs(pnl)).slice(0)}</b></span>
   <span className="kitebot"><span>Invested {usd2(invested)}</span>
    <span>LTP {Number(now).toFixed(2)} {dayPct!=null&&<span className={dayPct>=0?'up':'down'}>({dayPct>=0?'+':''}{Number(dayPct).toFixed(2)}%)</span>}</span></span>
  </button>
  {open&&children}
 </div>}
function KiteSummary({invested,current,pnl}){
 const pct=invested?pnl/invested*100:0;
 return <div className="kitesummary">
  <div className="ksrow"><span>Invested</span><span>Current</span></div>
  <div className="ksrow ksvals"><span>{usd2(invested)}</span><span>{usd2(current)}</span></div>
  <div className="ksdiv"/>
  <div className="ksrow kspnl"><span>P&amp;L</span>
   <span className={pnl>=0?'up':'down'}>{pnl>=0?'+':'−'}{usd2(Math.abs(pnl))}
    <span className={'kspill '+(pnl>=0?'upbg':'downbg')}>{pct>=0?'+':''}{pct.toFixed(2)}%</span></span></div>
 </div>}
function IndexStrip({indices}){
 if(!indices?.length)return null;
 const at=indices.map(i=>i.at).filter(Boolean).sort().pop();
 const session=indices[0]?.session;
 return <><div className="indexstrip">{indices.map(i=><span key={i.sym} className="indexitem">
  <small>{i.name}</small>
  <span className={i.change>=0?'up':'down'}>{i.price.toLocaleString(undefined,{minimumFractionDigits:2})} {i.change>=0?'+':''}{i.change.toFixed(2)} ({i.pct>=0?'+':''}{i.pct.toFixed(2)}%)</span>
 </span>)}</div>
 {at&&<p className="muted indexasof">{session?session+' · ':''}live as of {fmtDay(dateKey(at))} {fmtTime(at)} Berlin</p>}</>}
// "What I bought" — always visible in Depot, even when empty. Plain depot style:
// symbol, shares, buy price, now price, value, P&L. Tap a row for switches/Exit.
function BoughtRow({symbol,side,qty,buy,now,value,pnl,pct,children}){
 const[open,setOpen]=useState(false);
 return <div className="boughtrow">
  <button type="button" className="boughtline" aria-expanded={open} onClick={()=>setOpen(!open)}>
   <span className="boughtmain"><b>{symbol}</b><small className={side==='SHORT'?'down':'up'}>{side}</small></span>
   <span className="boughtpnl"><b className={pnl>=0?'up':'down'}>{money(pnl)}</b><small className={pnl>=0?'up':'down'}>{pct>=0?'+':''}{Number(pct).toFixed(1)}%</small></span>
  </button>
  <div className="boughtgrid">
   <span>Shares<b>{qty}</b></span>
   <span>Bought at<b>{px(buy)}</b></span>
   <span>Now<b>{px(now)}</b></span>
   <span>Value<b>${Math.round(Math.abs(value)).toLocaleString()}</b></span>
  </div>
  {open&&children}
 </div>}
function MyOpenTrades({alpPositions,meta2,quotes,paper,priceOf,pnlOf,onToggleProtection,onExitAlpaca,onTrailing,onPatch,onExitSim}){
 const[filter,setFilter]=useState('');
 const count=alpPositions.length+paper.length;
 const total=alpPositions.reduce((a,x)=>a+(x.unrealizedPnl||0),0)+paper.reduce((a,x)=>a+pnlOf(x),0);
 const invested=alpPositions.reduce((a,x)=>a+Math.abs(x.avgEntry*x.qty),0)+paper.reduce((a,x)=>a+x.entry*x.qty,0);
 const current=alpPositions.reduce((a,x)=>a+Math.abs((quotes[x.symbol]?.price??x.current)*x.qty),0)
   +paper.reduce((a,x)=>a+(priceOf(x.t)??x.entry)*x.qty,0);
 return <section className="kitewrap">
  <KiteSummary invested={invested} current={current} pnl={total}/>
  <div className="kitetools">
   <input className="kitesearch" placeholder="Search holdings" value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Search holdings"/>
   <span className="kitepill">Equity ▾</span>
  </div>
  <p className="muted boughtsub">What I bought — tap a holding for stop / target / Exit.</p>
  {count===0
   ?<div className="boughtempty"><b>You have bought nothing yet.</b><p className="muted">0 open trades. When you tap Execute on a signal, what you bought will show here: shares, buy price, now price, value and profit/loss.</p></div>
   :<div className="kitelist">
    {alpPositions.filter(pos=>pos.symbol.includes(filter.trim().toUpperCase())).map(pos=>{const m=meta2[pos.symbol]||{};const now=quotes[pos.symbol]?.price??pos.current;const qty=Math.abs(pos.qty);
      const value=now!=null?now*qty:Math.abs(pos.marketValue);
      return <KiteRow key={'a'+pos.symbol} symbol={pos.symbol} side={pos.side==='short'?'SHORT':'LONG'}
        qty={qty} buy={pos.avgEntry} now={now??pos.current} pnl={pos.unrealizedPnl} pct={pos.unrealizedPct} dayPct={pos.changeToday}>
       <div className="posdetail">
        <div className="grid compactgrid"><span>Stop<b>{m.stop?px(m.stop):'—'}</b></span><span>Target 1<b>{m.target1?px(m.target1):'—'}</b></span><span>Target 2<b>{m.target?px(m.target):'—'}</b></span><span>Value<b>${Math.round(Math.abs(value)).toLocaleString()}</b></span></div>
        <div className="switchtrio">
         <MiniSwitch label="Stop loss" on={!!m.stopLossOn} onChange={v=>onToggleProtection(pos,'stop',v)}/>
         <MiniSwitch label="Target" on={!!m.targetOn} onChange={v=>onToggleProtection(pos,'target',v)}/>
         <MiniSwitch label="Trailing" on={m.trailingOn!==false} onChange={v=>onTrailing(pos,m,v)}/>
        </div>
        <div className="posactions"><span className="posmeta">Alpaca paper{quotes[pos.symbol]?.price?' · live price':''}</span>
         <button className="exit small" onClick={()=>onExitAlpaca(pos)}>■ Exit {money(pos.unrealizedPnl)}</button></div>
       </div>
      </KiteRow>})}
    {paper.filter(pos=>pos.t.includes(filter.trim().toUpperCase())).map(pos=>{const now=priceOf(pos.t)??pos.entry;const pnl=pnlOf(pos);
      const pct=(pos.direction==='SHORT'?pos.entry-now:now-pos.entry)/pos.entry*100;
      return <KiteRow key={'s'+pos.id} symbol={pos.t} side={pos.direction}
        qty={pos.qty} buy={pos.entry} now={now} pnl={pnl} pct={pct} dayPct={null}>
       <div className="posdetail">
        <div className="grid compactgrid"><span>Stop<b>{px(pos.stop)}{pos.trailingOn?' ↥':''}</b></span><span>Target 1<b>{pos.target1?px(pos.target1):'—'}</b></span><span>Target 2<b>{px(pos.target)}</b></span><span>Value<b>${Math.round(now*pos.qty).toLocaleString()}</b></span></div>
        <div className="switchtrio">
         <MiniSwitch label="Stop loss" on={!!pos.stopLossOn} onChange={v=>onPatch(pos,{stopLossOn:v})}/>
         <MiniSwitch label="Target" on={!!pos.targetOn} onChange={v=>onPatch(pos,{targetOn:v})}/>
         <MiniSwitch label="Trailing" on={!!pos.trailingOn} onChange={v=>onPatch(pos,{trailingOn:v,stopLossOn:v?true:pos.stopLossOn})}/>
        </div>
        <div className="posactions"><span className="posmeta">Simulated · bought {pos.date}</span>
         <button className="exit small" onClick={()=>onExitSim(pos)}>■ Exit {money(pnl)}</button></div>
       </div>
      </KiteRow>})}
   </div>}
 </section>}
function RecentBuys({orders,paper,closed,quotes,priceOf}){
 const fills=(orders||[]).filter(o=>o.side==='buy'&&(o.filledQty>0)&&o.filledAvg)
   .slice().sort((a,b)=>String(b.filledAt||b.submittedAt).localeCompare(String(a.filledAt||a.submittedAt))).slice(0,8);
 const simBuys=[...paper.map(x=>({symbol:x.t,qty:x.qty,price:x.entry,when:x.date,sim:true})),
   ...closed.map(x=>({symbol:x.t,qty:x.qty,price:x.entry,when:x.date,sim:true}))].slice(0,8);
 const rows=fills.length?fills.map(o=>({symbol:o.symbol,qty:o.filledQty,price:o.filledAvg,when:o.filledAt||o.submittedAt}))
   :simBuys;
 const[liveQ,setLiveQ]=useState({});
 const symKey=[...new Set(rows.map(r=>r.symbol))].join(',');
 useEffect(()=>{if(!symKey)return;let stop=false;
  const load=()=>fetch('/api/alpaca/quotes?symbols='+symKey).then(r=>r.json())
    .then(d=>{if(!stop&&d.quotes)setLiveQ(prev=>({...prev,...d.quotes}))}).catch(()=>{});
  load();const id=setInterval(load,15000);return()=>{stop=true;clearInterval(id)}},[symKey]);
 return <section className="boughtwrap">
  <div className="boughthead"><h2>Recent buys</h2><span className="countpill">{rows.length}</span></div>
  <p className="muted boughtsub">Buy price → current price, profit/loss live.</p>
  {rows.length
   ?<div className="kitelist">{rows.map((r,i)=>{
      const now=liveQ[r.symbol]?.price??quotes?.[r.symbol]?.price??(priceOf?priceOf(r.symbol):null)??r.price;
      const pnl=(now-r.price)*r.qty, pct=r.price?(now-r.price)/r.price*100:0;
      return <div className="kiterow" key={i}>
       <div className="kitetop"><span>Qty. {r.qty} &nbsp;•&nbsp; Bought @ {Number(r.price).toFixed(2)}</span>
        <span className={pct>=0?'up':'down'}>{pct>=0?'+':''}{pct.toFixed(2)}%</span></div>
       <div className="kitemid"><b>{r.symbol}</b>
        <b className={pnl>=0?'up':'down'}>{pnl>=0?'+':'−'}{usd2(Math.abs(pnl))}</b></div>
       <div className="kitebot"><span>Invested {usd2(r.qty*r.price)}{r.sim?' · simulated':''}</span>
        <span>Now {Number(now).toFixed(2)} · Value {usd2(now*r.qty)}</span></div>
       <div className="kitebot"><span>{r.when?fmtDay(dateKey(r.when))+(String(r.when).includes('T')?' · '+fmtTime(r.when):''):''}</span>
        <span className="muted">{liveQ[r.symbol]?'live quote':'latest price'}</span></div>
      </div>})}</div>
   :<p className="muted boughtempty">No buys yet. Your recent buys will show here.</p>}
 </section>}
function SimTrade({pos,p,pnl,onPatch,onExit}){
 const[expanded,setExpanded]=useState(false);
 const pct=p?((pos.direction==='SHORT'?pos.entry-p:p-pos.entry)/pos.entry*100):0;
 return <div className="posrow">
  <button type="button" className="posline" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
   <span className="chev">{expanded?'▾':'▸'}</span><b className="postick">{pos.t}</b>
   <span className={'badge mini '+(pos.direction==='SHORT'?'r':'g')}>{pos.direction}</span>
   <span className="posmeta">{pos.qty} shares</span><span className="posvalue">${Math.round((p??pos.entry)*pos.qty).toLocaleString()}</span>
   <span className={'pospnl '+(pnl>=0?'up':'down')}>{money(pnl)} <small>({pct>=0?'+':''}{pct.toFixed(1)}%)</small></span></button>
  {expanded&&<div className="posdetail">
   <div className="grid compactgrid"><span>Stop<b>{px(pos.stop)}{pos.trailingOn?' ↥':''}</b></span><span>Target 1<b>{pos.target1?px(pos.target1):'—'}</b></span><span>Target 2<b>{px(pos.target)}</b></span><span>Value<b>${Math.round((p??pos.entry)*pos.qty).toLocaleString()}</b></span></div>
   <div className="switchtrio">
    <MiniSwitch label="Stop loss" on={!!pos.stopLossOn} onChange={v=>onPatch(pos,{stopLossOn:v})}/>
    <MiniSwitch label="Target" on={!!pos.targetOn} onChange={v=>onPatch(pos,{targetOn:v})}/>
    <MiniSwitch label="Trailing" on={!!pos.trailingOn} onChange={v=>onPatch(pos,{trailingOn:v,stopLossOn:v?true:pos.stopLossOn})}/>
   </div>
   <div className="posactions"><span className="posmeta">Opened {pos.date}</span><button className="exit small" onClick={()=>onExit(pos)}>■ Exit {money(pnl)}</button></div>
  </div>}
 </div>}
function EquityBreakdown({alp,alpUnrealized}){
 const s=alp?.summary;if(!s)return null;
 const cell=(label,val,sub)=><span>{label}<b className={val==null?'':val>=0?'up':'down'}>{val==null?'—':(label.startsWith('Original')||label.startsWith('Cash')?'$'+Math.round(val).toLocaleString():money(val))}</b>{sub&&<small>{sub}</small>}</span>;
 const[open,setOpen]=useState(false);return <div className="card simple"><button type="button" className="expandhead" aria-expanded={open} onClick={()=>setOpen(!open)}><b>Money details</b><span>{open?'Hide':'Show'}</span></button>{open&&<>
  <div className="grid">
   {cell('Original value',s.original,'Alpaca paper start')}
   {cell('Booked profit',s.bookedPnl,'realised, already in cash')}
   {cell('Open P&L',s.openPnl??alpUnrealized,'still in positions')}
   {cell('Total P&L',s.totalPnl,'booked + open')}
  </div>
  <p className="why">Equity ${Math.round(s.equity).toLocaleString()} = Original ${Math.round(s.original).toLocaleString()} {money(s.bookedPnl)} booked {money(s.openPnl??alpUnrealized)} open. Cash ${Math.round(s.cash).toLocaleString()} + positions ${Math.round(s.positionsValue).toLocaleString()}.</p>
  {s.bookedToday!=null&&<p className="why">Booked today: <b className={s.bookedToday>=0?'up':'down'}>{money(s.bookedToday)}</b>{s.sellsToday?` from ${s.sellsToday} sell${s.sellsToday===1?'':'s'} (${'$'+Math.round(s.proceedsToday||0).toLocaleString()} proceeds into cash)`:''}. Selling moves profit from Open to Booked — it is already counted in equity, not added on top.</p>}</>}
 </div>}
export default function Page(){
 const[tab,setTab]=useState('Portfolio');const[holdTab,setHoldTab]=useState('Holdings');const[indices,setIndices]=useState([]);const[f,setF]=useState('All');const[dir,setDir]=useState('LONG');
 const[signals,setSignals]=useState(DEMO);const[live,setLive]=useState(false);const[meta,setMeta]=useState('Loading…');
 const[paper,setPaper]=useState([]);const[closed,setClosed]=useState([]);
 const[settings,setSettings]=useState({stopLoss:true,target:true,trailing:true,halted:false,risk:500});
 const[sel,setSel]=useState(null);const[q,setQ]=useState('');
 const[confirm,setConfirm]=useState(null);const[whySig,setWhySig]=useState(null); // {s, stopLoss,target,trailing,risk}
 const[toast,setToast]=useState('');
 const[alp,setAlp]=useState(null);const[learn,setLearn]=useState(null); // {connected,account,positions,orders,reason}
 const[quotes,setQuotes]=useState({}); // live IEX latest trade by symbol
 const[meta2,setMeta2]=useState({}); // local stop/target meta for Alpaca positions
 const alpacaOn=!!alp?.connected;
 const loaded=useRef(false);
 const halted=settings.halted;
 const loadSignals=()=>fetch('/api/signals').then(r=>r.json()).then(d=>{
   if(d.live&&d.signals?.length){setSignals(d.signals);setLive(true);setMeta(`Signals from ${d.asOf} close · Nasdaq-100`)}
   else setMeta('Demo data');
 }).catch(()=>setMeta('Demo data'));
 const loadAlpaca=()=>fetch('/api/alpaca/account').then(r=>r.json()).then(d=>{
   setAlp(d);
   if(d.connected){
     const syms=[...new Set([...(d.positions||[]).map(p=>p.symbol)])];
     if(syms.length)fetch('/api/alpaca/quotes?symbols='+syms.join(',')).then(r=>r.json()).then(q=>{if(q.quotes)setQuotes(prev=>({...prev,...q.quotes}))}).catch(()=>{});
   }
 }).catch(()=>setAlp({connected:false,reason:'Alpaca check failed'}));
 useEffect(()=>{if(tab==='Proof'&&!learn)fetch('/api/learning').then(r=>r.json()).then(d=>{if(d.live)setLearn(d)}).catch(()=>{})},[tab]);
 useEffect(()=>{loadSignals();loadAlpaca();const loadIdx=()=>fetch('/api/indices').then(r=>r.json()).then(d=>setIndices(d.indices||[])).catch(()=>{});loadIdx();const id3=setInterval(loadIdx,60000);const id=setInterval(loadSignals,60000);const id2=setInterval(loadAlpaca,15000);
  try{let pp=JSON.parse(localStorage.getItem('raanu-paper')||'[]');
      setClosed(JSON.parse(localStorage.getItem('raanu-closed')||'[]'));
      let mm=JSON.parse(localStorage.getItem('raanu-alpaca-meta')||'{}');
      const st=JSON.parse(localStorage.getItem('raanu-settings')||'null');
      if(!localStorage.getItem('raanu-defaults-v2')){
        // Prakash rule: stop loss + trailing ON by default for every trade, existing included.
        pp=pp.map(x=>({...x,stopLossOn:true,trailingOn:true,targetOn:true}));
        mm=Object.fromEntries(Object.entries(mm).map(([k,v])=>[k,{...v,stopLossOn:true,trailingOn:true,targetOn:true}]));
        localStorage.setItem('raanu-paper',JSON.stringify(pp));
        localStorage.setItem('raanu-alpaca-meta',JSON.stringify(mm));
        localStorage.setItem('raanu-defaults-v2','1');
        if(st){st.stopLoss=true;st.trailing=true;st.target=true;localStorage.setItem('raanu-settings',JSON.stringify(st));}
      }
      setPaper(pp);setMeta2(mm);
      if(st)setSettings(s=>({...s,...st}));}catch{}
  loaded.current=true;return()=>{clearInterval(id);clearInterval(id2);clearInterval(id3)}},[]);
 const saveMeta=m=>{setMeta2(m);try{localStorage.setItem('raanu-alpaca-meta',JSON.stringify(m))}catch{}};
 const save=(p,c=closed)=>{setPaper(p);setClosed(c);try{localStorage.setItem('raanu-paper',JSON.stringify(p));localStorage.setItem('raanu-closed',JSON.stringify(c))}catch{}};
 const saveSettings=st=>{setSettings(st);try{localStorage.setItem('raanu-settings',JSON.stringify(st))}catch{}};
 const priceOf=t=>quotes[t]?.price??signals.find(x=>x.t===t)?.p;
 const pnlOf=pos=>{const p=priceOf(pos.t);return p==null?0:(pos.direction==='SHORT'?pos.entry-p:p-pos.entry)*pos.qty};
 const realized=closed.reduce((a,c)=>a+(c.pnl||0),0);
 const unrealized=paper.reduce((a,pos)=>a+pnlOf(pos),0);
 const alpPositions=alpacaOn?(alp.positions||[]):[];
 const alpUnrealized=alpPositions.reduce((a,p)=>a+(p.unrealizedPnl||0),0);
 const equity=alpacaOn?alp.account.equity:100000+realized+unrealized;
 const equityBase=alpacaOn?alp.account.lastEquity:100000;
 const say=m=>{setToast(m);setTimeout(()=>setToast(''),4000)};
 // Auto-exit + trailing stop, checked whenever prices/settings/positions change.
 useEffect(()=>{if(!loaded.current||!paper.length)return;
  let changed=false;const still=[];const exits=[];
  for(const pos of paper){
   const p=priceOf(pos.t);if(p==null){still.push(pos);continue}
   const long=pos.direction!=='SHORT';
   let stop=pos.stop;
   if(settings.trailing!==false&&pos.trailingOn){
     const dist=pos.riskPerShare||Math.abs(pos.entry-pos.stop);
     const trailed=long?Math.max(stop,p-dist):Math.min(stop,p+dist);
     if(trailed!==stop){stop=Math.round(trailed*100)/100;changed=true}
   }
   const slOn=pos.stopLossOn&&settings.stopLoss;
   const tgOn=pos.targetOn&&settings.target;
   const hitStop=slOn&&(long?p<=stop:p>=stop);
   const hitTarget=tgOn&&(long?p>=pos.target:p<=pos.target);
   if(hitStop||hitTarget){
     const exitPrice=hitStop?stop:pos.target;
     const pnl=(long?exitPrice-pos.entry:pos.entry-exitPrice)*pos.qty;
     exits.push({...pos,exitPrice,pnl:Math.round(pnl),exitReason:hitStop?(pos.trailingOn&&stop!==pos.stop?'Trailing stop hit':'Stop loss hit'):'Target hit',exitDate:new Date().toISOString().slice(0,10)});
     changed=true;
   } else still.push(stop!==pos.stop?{...pos,stop}:pos);
  }
  if(changed){save(still,[...exits,...closed]);
    if(exits.length)say(exits.map(e=>`${e.t} auto-exit: ${e.exitReason} ${money(e.pnl)}`).join(' · '));}
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[signals,settings.stopLoss,settings.target]);
 useEffect(()=>{if(!alpacaOn)return;const syms=[...new Set([...paper.map(p=>p.t),...alpPositions.map(p=>p.symbol)])];
   if(!syms.length)return;const f=()=>fetch('/api/alpaca/quotes?symbols='+syms.join(',')).then(r=>r.json()).then(q=>{if(q.quotes)setQuotes(prev=>({...prev,...q.quotes}))}).catch(()=>{});
   f();const id=setInterval(f,15000);return()=>clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[alpacaOn,paper.length,alpPositions.length]);
 // Alpaca trailing-stop monitor: default ON for every position (existing included).
 // Tracks high-water (long) / low-water (short); exits via Alpaca when price retraces
 // trailDist from the extreme, locking in profit. Runs while app is open (15s quotes);
 // the Alpaca bracket stop leg remains the hard floor for new trades.
 const trailBusy=useRef({});
 useEffect(()=>{if(!alpacaOn||!alpPositions.length)return;
  let mm={...meta2};let changed=false;
  for(const p of alpPositions){
   const price=quotes[p.symbol]?.price??p.current;if(!price)continue;
   const long=p.side!=='short';
   let m=mm[p.symbol];
   if(!m){ // existing position, no meta: migrate ON, 4% trail/stop, 8% target
     m={stop:Math.round(p.avgEntry*(long?0.96:1.04)*100)/100,target:Math.round(p.avgEntry*(long?1.08:0.92)*100)/100,
        stopLossOn:true,targetOn:true,trailingOn:true,direction:long?'LONG':'SHORT',
        entry:p.avgEntry,highWater:price,trailDist:Math.abs(p.avgEntry*0.04)};
     mm[p.symbol]=m;changed=true;
   }
   if(m.trailingOn===undefined){m={...m,trailingOn:true,stopLossOn:true};mm[p.symbol]=m;changed=true}
   if(!m.trailingOn||!settings.trailing)continue;
   const dist=m.trailDist||Math.abs((m.entry||p.avgEntry)*0.04);
   const hw=m.highWater??price;
   const newHw=long?Math.max(hw,price):Math.min(hw,price);
   if(newHw!==hw){mm[p.symbol]={...m,highWater:newHw};changed=true}
   const trailStop=long?newHw-dist:newHw+dist;
   const hit=long?price<=trailStop&&newHw>(m.entry||p.avgEntry):price>=trailStop&&newHw<(m.entry||p.avgEntry);
   if(hit&&!trailBusy.current[p.symbol]){
     trailBusy.current[p.symbol]=true;
     say(`Trailing stop hit ${p.symbol} @ ${px(price)} — booking profit, exiting on Alpaca`);
     fetch('/api/alpaca/exit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({symbol:p.symbol})})
       .then(()=>setTimeout(loadAlpaca,1500)).catch(()=>{});
   }
  }
  if(changed)saveMeta(mm);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[quotes,alpacaOn,alpPositions.length,settings.trailing]);
 const openConfirm=s=>{if(halted)return;setConfirm({s,stopLoss:true,target:true,trailing:true,risk:settings.risk})};
 const execute=async()=>{const{s,stopLoss,target,trailing,risk}=confirm;
   const riskPerShare=s.riskPerShare||Math.abs(s.p-s.stop)||s.p*0.04;
   const qty=Math.max(1,Math.floor(risk/riskPerShare));
   if(alpacaOn){
     say(`Sending ${s.direction||'LONG'} ${s.t} × ${qty} to Alpaca paper…`);
     try{
       const r=await fetch('/api/alpaca/orders',{method:'POST',headers:{'Content-Type':'application/json'},
         body:JSON.stringify({symbol:s.t,qty,direction:s.direction||'LONG',stop:s.stop,target:s.target2??s.target,stopLossOn:stopLoss,targetOn:target})});
       const d=await r.json();
       if(!d.ok){say(`Alpaca rejected: ${d.error}`);return}
       saveMeta({...meta2,[s.t]:{stop:s.stop,initialStop:s.stop,target:s.target2??s.target,target1:s.target1,stopLossOn:stopLoss,targetOn:target,trailingOn:trailing,direction:s.direction||'LONG',entry:s.p,highWater:s.p,trailDist:riskPerShare}});
       setConfirm(null);setTab('Portfolio');say(`Alpaca paper order ${d.order.status}: ${s.direction||'LONG'} ${s.t} × ${qty}${stopLoss?' · stop '+px(s.stop):''}${target?' · target '+px(s.target2??s.target):''}`);
       setTimeout(loadAlpaca,1500);return;
     }catch(e){say('Alpaca order failed — not executed');return}
   }
   const pos={id:Date.now(),t:s.t,direction:s.direction||'LONG',qty,entry:s.p,stop:s.stop,initialStop:s.stop,
     target:s.target2??s.target,target1:s.target1,riskPerShare,riskDollars:Math.round(qty*riskPerShare),
     stopLossOn:stopLoss,targetOn:target,trailingOn:trailing,
     date:new Date().toISOString().slice(0,10),simulated:true};
   save([pos,...paper]);setConfirm(null);setTab('Portfolio');
   say(`Executed ${pos.direction} ${pos.t} × ${qty} @ ${px(s.p)} — simulated (Alpaca not connected)`)};
 const exitAlpaca=async p=>{
   say(`Exiting ${p.symbol} on Alpaca paper…`);
   try{const r=await fetch('/api/alpaca/exit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({symbol:p.symbol})});
     const d=await r.json();say(d.ok?`Exit order ${d.order.status} for ${p.symbol}`:`Exit failed: ${d.error}`);setTimeout(loadAlpaca,1500);
   }catch{say('Exit failed')}};
 const toggleProtection=async(p,kind,on)=>{
   const m=meta2[p.symbol]||{};const price=kind==='stop'?m.stop:m.target;
   saveMeta({...meta2,[p.symbol]:{...m,[kind==='stop'?'stopLossOn':'targetOn']:on}});
   try{const r=await fetch('/api/alpaca/protection',{method:'POST',headers:{'Content-Type':'application/json'},
     body:JSON.stringify({symbol:p.symbol,kind,on,price,qty:Math.abs(p.qty),direction:p.side==='short'?'SHORT':'LONG'})});
     const d=await r.json();say(d.ok?`${p.symbol} ${kind==='stop'?'stop loss':'target'} ${on?'ON':'OFF'} on Alpaca`:`${d.error}`);setTimeout(loadAlpaca,1200);
   }catch{say('Protection toggle failed')}};
 const exitTrade=pos=>{const p=priceOf(pos.t)??pos.entry;const pnl=pnlOf(pos);
   save(paper.filter(x=>x.id!==pos.id),[{...pos,exitPrice:p,pnl:Math.round(pnl),exitReason:'Manual exit',exitDate:new Date().toISOString().slice(0,10)},...closed]);
   say(`Exited ${pos.t} ${money(pnl)}`)};
 const closeAll=()=>{if(!paper.length)return;
   const exits=paper.map(pos=>({...pos,exitPrice:priceOf(pos.t)??pos.entry,pnl:Math.round(pnlOf(pos)),exitReason:'Close all',exitDate:new Date().toISOString().slice(0,10)}));
   save([], [...exits,...closed]);say(`Closed all ${exits.length} trades ${money(exits.reduce((a,e)=>a+e.pnl,0))}`)};
 const patchPos=(pos,patch)=>save(paper.map(x=>x.id===pos.id?{...x,...patch}:x));
 const list=signals.filter(s=>(s.direction||'LONG')===dir&&s.executeReady); // Watchlist: confident signals only, never the full list
 const pendingOrders=(alpacaOn?(alp.orders||[]):[]).filter(o=>['accepted','held','new','pending_new','partially_filled'].includes(o.status)&&!(o.filledQty>0));
 const ready=signals.filter(s=>s.executeReady);
 const buySignals=signals.filter(s=>(s.direction||'LONG')==='LONG'&&(s.executeReady||s.zone==='IN ZONE'))
   .sort((a,b)=>(b.executeReady-a.executeReady)||((b.confidence||0)-(a.confidence||0))).slice(0,5);
 const sellSignals=signals.filter(s=>s.direction==='SHORT'&&(s.executeReady||s.zone==='SHORT WATCH'))
   .sort((a,b)=>(b.executeReady-a.executeReady)||((b.confidence||0)-(a.confidence||0))).slice(0,5);
 const inZone=signals.filter(s=>s.zone==='IN ZONE'),approaching=signals.filter(s=>s.zone==='APPROACHING'),shorts=signals.filter(s=>s.zone==='SHORT WATCH');
 const analyse=s=>{setSel(s);setTab('Analyse')};
 const found=signals.find(s=>s.t===q.trim().toUpperCase())||sel||inZone[0]||signals[0];
 const pts=found?.closes?found.closes.map((c,i,arr)=>`${i/(arr.length-1)*300},${85-(c-Math.min(...arr))/(Math.max(...arr)-Math.min(...arr)||1)*75}`).join(' '):'0,70 60,55 120,62 180,38 240,45 300,30';
 const cq=confirm?Math.max(1,Math.floor(confirm.risk/(confirm.s.riskPerShare||Math.abs(confirm.s.p-confirm.s.stop)||confirm.s.p*0.04))):0;
 return <main>
 <header><img className="logo" src="/icons/mark.png" alt="Raanu" width="40" height="40"/><b>Raanu Trading</b><span className="demo">{alpacaOn?'PAPER':live?'LIVE':'DEMO'}</span>
 <KillPill halted={halted} onToggle={()=>saveSettings({...settings,halted:!halted})}/></header>
 {(tab==='Portfolio'||tab==='Home')&&<IndexStrip indices={indices}/>}
 <p className="muted metaspan">{meta}{halted?' · Trading halted':''}</p>
 {toast&&<div className="toast">{toast}</div>}
 {tab==='Home'&&<section>
 <p className="label">Paper money</p><h1>${Math.round(equity).toLocaleString()}</h1>
 {alpacaOn
  ?<p className={alp.account.dayPnl>=0?'up bigline':'down bigline'}>{money(alp.account.dayPnl)} today</p>
  :<p className={equity>=100000?'up bigline':'down bigline'}>{money(equity-100000)} total</p>}
 <button className="ghost big" onClick={()=>setTab('Portfolio')}>Open Portfolio — {alpPositions.length+paper.length} holdings</button>
 <h2>Ready to trade</h2>
 {ready.length?ready.slice(0,5).map(s=><Card key={'h'+s.t} s={s} onExecute={openConfirm} onAnalyse={analyse} onWhy={setWhySig} halted={halted}/>)
  :<p className="muted">Nothing ready now. Telegram will alert you.</p>}
 </section>}
 {tab==='Watchlist'&&<section><h1 className="small">Watchlist</h1>
<div className="pills">{['LONG','SHORT'].map(x=><button key={x} className={dir===x?'pill on':'pill'} onClick={()=>setDir(x)}>Confident {x} ({signals.filter(s=>(s.direction||'LONG')===x&&s.executeReady).length})</button>)}</div>
<p className="muted">Only real, confident signals. No full list.{dir==='SHORT'?' Paper only.':''}</p>
 {list.length?list.map(s=><Card key={s.t} s={s} onExecute={openConfirm} onAnalyse={analyse} onWhy={setWhySig} halted={halted}/>)
  :<p className="muted boughtempty"><b>No confident {dir} signal now.</b><br/>When a real movement signal is ready, it will show here and on Telegram.</p>}</section>}
 {tab==='Analyse'&&found&&<section><button className="ghost" onClick={()=>setTab('Watchlist')}>← Watchlist</button><h1 className="small">Analyse</h1><input placeholder="Search ticker e.g. NVDA" value={q} onChange={e=>setQ(e.target.value)}/>
 <div className="card"><b className="tick">{found.t}</b> <span className={'badge '+found.cls}>{found.zone}</span><h1 className="mid">{found.verdict}</h1>
 <div className="chart"><div className="zoneband">Buy zone {found.entry} · price {px(found.p)}</div><svg viewBox="0 0 300 90"><polyline points={pts} fill="none" stroke="#00C805" strokeWidth="3"/></svg></div>
 <div className="grid simplegrid"><span>Entry<b>{found.entry}</b></span><span>Stop<b>{px(found.stop)}</b></span><span>Target<b>{px(found.target2??found.target)}</b></span></div><p className="why">{found.why}</p>
 <button className={found.direction==='SHORT'?'execute short':'execute'} disabled={halted} onClick={()=>openConfirm(found)}>Execute {found.direction||'LONG'}</button></div></section>}
 {tab==='Portfolio'&&<section>
 <div className="holdtabs">
  <button className={holdTab==='Holdings'?'holdtab on':'holdtab'} onClick={()=>setHoldTab('Holdings')}>Holdings <span className="holdcount">{alpPositions.length+paper.length}</span></button>
  <button className={holdTab==='Positions'?'holdtab on':'holdtab'} onClick={()=>setHoldTab('Positions')}>Positions <span className="holdcount">{pendingOrders.length}</span></button>
 </div>
 {holdTab==='Positions'&&<div className="kitelist">{pendingOrders.length?pendingOrders.map(o=><div className="kiterow plain" key={o.id}>
   <div className="kitemid"><b>{o.symbol}</b><span className={o.side==='buy'?'up':'down'}>{o.side.toUpperCase()} {o.qty}</span></div>
   <div className="kitebot"><span>{o.type}{o.stopPrice?` · stop ${px(o.stopPrice)}`:''}{o.limitPrice?` · limit ${px(o.limitPrice)}`:''}</span><span className="muted">{o.status} · fills at market open</span></div>
  </div>):<p className="muted boughtempty">No pending orders. Executed orders waiting for market open will show here.</p>}</div>}
 {holdTab==='Holdings'&&<>
 {alpacaOn&&<EquityBreakdown alp={alp} alpUnrealized={alpUnrealized}/>}
 <MyOpenTrades alpPositions={alpPositions} meta2={meta2} quotes={quotes} paper={paper} priceOf={priceOf} pnlOf={pnlOf}
   onToggleProtection={toggleProtection} onExitAlpaca={exitAlpaca}
   onTrailing={(pos,m,v)=>saveMeta({...meta2,[pos.symbol]:{...m,trailingOn:v,stopLossOn:v?true:m.stopLossOn}})}
   onPatch={patchPos} onExitSim={exitTrade}/>
 <h2 className="sighead up">Buy signals <span className="countpill">{buySignals.length}</span></h2>
 {buySignals.length?buySignals.map(s=><Card key={'b'+s.t} s={s} onExecute={openConfirm} onAnalyse={analyse} onWhy={setWhySig} halted={halted}/>)
  :<p className="muted">No buy signal now. Telegram will alert you when one is ready.</p>}
 <h2 className="sighead down">Sell signals <span className="countpill">{sellSignals.length}</span></h2>
 <p className="muted boughtsub">Short / sell setups — paper only. To sell a holding, tap it above and press Exit.</p>
 {sellSignals.length?sellSignals.map(s=><Card key={'s'+s.t} s={s} onExecute={openConfirm} onAnalyse={analyse} onWhy={setWhySig} halted={halted}/>)
  :<p className="muted">No sell signal now.</p>}
 <RecentBuys orders={alpacaOn?(alp.orders||[]):[]} paper={paper} closed={closed} quotes={quotes} priceOf={priceOf}/>
 </>}
 {!alpacaOn&&<> <h2>Ready to trade</h2>
 {ready.length?ready.slice(0,8).map(s=><Card key={'r'+s.t} s={s} onExecute={openConfirm} onAnalyse={analyse} onWhy={setWhySig} halted={halted}/>)
  :<p className="muted">Nothing ready now. Telegram will alert you.</p>}
 <button className="ghost big" onClick={()=>setTab('Watchlist')}>See all signals</button>
</>}
 {alpacaOn&&<>
 <h2>Ready to trade</h2>
 {ready.length?ready.slice(0,8).map(s=><Card key={'r'+s.t} s={s} onExecute={openConfirm} onAnalyse={analyse} onWhy={setWhySig} halted={halted}/>)
  :<p className="muted">Nothing ready now. Telegram will alert you.</p>}
 <button className="ghost big" onClick={()=>setTab('Watchlist')}>See all signals</button>
 </>}
 <details className="card simple"><summary><b>Settings</b></summary>
  <Switch label="Stop loss (all trades)" sub="Auto-exit when price hits stop" on={settings.stopLoss} onChange={v=>saveSettings({...settings,stopLoss:v})}/>
  <Switch label="Target (all trades)" sub="Auto-exit when price hits Target 2" on={settings.target} onChange={v=>saveSettings({...settings,target:v})}/>
  <Switch label="Trailing stop (new trades)" sub="ON by default for every trade — stop follows price to book profit" on={settings.trailing} onChange={v=>saveSettings({...settings,trailing:v})}/>
  <Switch danger label="Kill switch" sub={halted?'ON — new trades stopped, exits still work':'OFF — tap to stop all new trades'} on={halted} onChange={v=>saveSettings({...settings,halted:v})}/>
  {paper.length>0&&<button className="exitall" onClick={closeAll}>Exit ALL trades ({paper.length})</button>}
 </details>
 <details className="card simple"><summary><b>Risk limits</b></summary><p className="why">Risk $250 / $500 / $1,000 per trade. Stop + trailing ON by default.</p></details></section>}
 {tab==='Orders'&&<section><h1 className="small">Orders</h1> {(alp.orders||[]).length>0&&<><h2>Executions</h2>
 {<GroupedByMonthDate groups={groupByDate(alp.orders,o=>o.filledAt||o.submittedAt||o.createdAt,()=>null).map(g=>({...g,pnl:alp.dailyPnl?.[g.key]??0,hasPnl:alp.dailyPnl?.[g.key]!=null}))} noun="order" pnlLabel="Alpaca account day P&L" prefix="ord" renderItems={g=><>
    {g.items.map(o=><div className="listrow" key={o.id}><b>{o.symbol}</b><span>{o.side} {o.qty} {o.type}{o.filledAvg?` @ ${px(o.filledAvg)}`:''}{o.filledAt||o.submittedAt?` · ${fmtTime(o.filledAt||o.submittedAt)}`:''}</span><span className="muted">{o.status}</span></div>)}
   </>}/>}</>}

 {closed.length>0&&<><h2>Closed trades</h2>
 {<GroupedByMonthDate groups={groupByDate(closed,c=>c.exitDate||c.date,c=>c.pnl)} noun="trade" pnlLabel="Realised P&L closed this date" prefix="closed" renderItems={g=><>
  {g.items.map((c,i)=><div className="listrow" key={g.key+'-'+i}><b>{c.t}</b><span>{c.direction} {c.qty} @ {px(c.entry)} → {px(c.exitPrice)} · {c.exitReason}</span><span className={c.pnl>=0?'up':'down'}>{money(c.pnl)}</span></div>)}
 </>}/>}</>}

 {!alpacaOn&&!closed.length&&<p className="muted">No orders yet.</p>}</section>}
 {tab==='Proof'&&<section><h1 className="small">Proof</h1>
 <div className="card"><b>🧠 Continuous learning — weekly re-test</b>
 {learn?<>
  <p className="why">Last run {learn.asOf} · {learn.tickers} Nasdaq-100 stocks · {learn.period.start} → {learn.period.end} (train 1y / test 1y out-of-sample) · QQQ buy-hold {learn.qqqBuyHoldPct>0?'+':''}{learn.qqqBuyHoldPct}%</p>
  <p className="why"><b className="white">Market regime:</b> VIX {learn.regime.vix} ({learn.regime.vixState}) · QQQ {learn.regime.qqqAboveEma200?'above':'below'} EMA200</p>
  <p className="why"><b className="white">Verdict:</b> {learn.promotion.note}</p>
 </>:<p className="why">Loading weekly scoreboard…</p>}
 </div>
 {learn&&<div className="card"><b>Strategy scoreboard (out-of-sample test year)</b>
  {learn.scoreboard.map(x=><div className="listrow" key={x.id}><b>{x.id==='winner'?'🏆 ':''}{x.name}</b>
   <span>test {x.test.returnPct>0?'+':''}{x.test.returnPct}% · PF {x.test.profitFactor} · {x.test.winPct}% win · {x.test.trades} trades · DD {x.test.maxDdPct}%</span>
   <span className={x.test.returnPct>=0?'up':'down'}>{x.test.returnPct>0?'+':''}{x.test.returnPct}%</span></div>)}
  <p className="why">{learn.rules}</p>
  <p className="why"><b className="white">Parameter stability:</b> {learn.stabilityVerdict}</p>
 </div>}
 {learn?.paper?.connected&&<div className="card"><b>Paper outcomes since {learn.paper.baseline.date}</b>
  <h1 className={'mid '+(learn.paper.equityChange>=0?'up':'down')}>{money(learn.paper.equityChange)} ({learn.paper.equityChangePct}%)</h1>
  <p className="why">Equity ${Math.round(learn.paper.equity).toLocaleString()} vs baseline $96,602 · {learn.paper.closedSinceBaseline} closed trades{learn.paper.winPct!=null?` · ${learn.paper.winPct}% win · avg ${learn.paper.avgR}R`:''} · {learn.paper.openPositions} open. {learn.paper.note}</p></div>}
 <div className="card"><b>🏆 Winner: Momentum + RSI 50–65</b><h1 className="mid up">+30.9% / 2 years</h1><p className="why">409 trades · 42.5% win · profit factor 1.23 · Sharpe 0.83 · max drawdown −18.4%. Train +9.3%, test (out-of-sample) +19.2%. With costs/slippage, next-open entry, stop 1.5×ATR, target 2R. QQQ +29.9% same period — edge is small, not magic.</p></div>
 <div className="card"><b>Composite challenger</b><p className="why">Momentum/breakout + RSI + relative strength vs QQQ + volume + VIX regime + QQQ trend + earnings-spike avoidance: train +16.8% but test −1.7% — overfit, NOT promoted. Winner stays. Weekly learning re-tests it; promotion only on out-of-sample evidence.</p></div>
 <div className="card"><b>80% win rate?</b><p className="why">Smaller 0.5R targets raised win rate to ~66% but lost money (PF 0.74–0.90). We optimise expectancy/profit factor, not win %. No guarantee.</p></div>
 <div className="card"><b>January test starts</b><h1 className="mid">$96,602</h1><p className="why">Start: 30 Dec 2026. January test vs this baseline. No real money until reviewed.</p></div>
 <p className="muted">No daily-profit guarantee. Learning runs weekly (Sat 10:00 UTC).</p></section>}
 {whySig&&<div className="sheetwrap" onClick={()=>setWhySig(null)}><div className="sheet" onClick={e=>e.stopPropagation()}>
  <div className="row"><b className="tick">{whySig.t}</b><span className={'badge '+(whySig.direction==='SHORT'?'r':'g')}>{whySig.direction||'LONG'}</span><span className="price">{px(whySig.p)}</span></div>
  <h2 className="whytitle">Why this {whySig.direction==='SHORT'?'sell':'buy'} signal?</h2>
  <p className="why"><b className="white">Strategy:</b> {whySig.direction==='SHORT'
    ?'Short watch — rally into a falling EMA20 in a confirmed downtrend. Shorts lost in backtest, so paper only.'
    :(whySig.strategy||'Momentum winner — 20-day return above 10%, RSI 50–65, confirmed uptrend. Best walk-forward strategy in 2-year test.')}</p>
  <p className="why"><b className="white">Today:</b> {whySig.zone}{whySig.confidence!=null?` · confidence ${whySig.confidence}`:''} · {whySig.verdict}. {whySig.why}</p>
  <div className="grid simplegrid"><span>Entry<b>{whySig.entry}</b></span><span>Stop loss<b>{px(whySig.stop)}</b></span><span>Target<b>{px(whySig.target2??whySig.target)}</b></span></div>
  {whySig.targetReason&&<p className="why"><b className="white">Target from history:</b> {whySig.targetReason}</p>}
  <p className="why"><b className="white">Risk : reward</b> {whySig.rr||'1 : 2'} · Stop loss + trailing stop ON by default, so profit is booked as price moves.</p>
  <p className="why"><b className="white">Signal is wrong if:</b> {whySig.invalidation||'daily close beyond EMA50 / stop'}.</p>
  <p className="why muted">Backtest proof is in the Proof tab. No daily-profit guarantee — January paper test decides.</p>
  <button className={whySig.direction==='SHORT'?'execute short big':'execute big'} disabled={halted} onClick={()=>{const s=whySig;setWhySig(null);openConfirm(s)}}>Execute {whySig.direction||'LONG'} {whySig.t}</button>
  <button className="ghost big" onClick={()=>setWhySig(null)}>Close</button>
 </div></div>}
 {confirm&&<div className="sheetwrap" onClick={()=>setConfirm(null)}><div className="sheet" onClick={e=>e.stopPropagation()}>
  <div className="row"><b className="tick">{confirm.s.t}</b><span className={'badge '+(confirm.s.direction==='SHORT'?'r':'g')}>{confirm.s.direction}</span><span className="price">{px(confirm.s.p)}</span></div>
  <p className="why">Paper only — no real money.</p>
  <div className="grid">
   <span>Entry<b>{px(confirm.s.p)}</b></span>
   <span>Stop loss<b>{px(confirm.s.stop)}</b></span>
   <span>Target<b>{px(confirm.s.target2??confirm.s.target)}</b></span>
   <span>Shares<b>{cq}</b></span>
   <span>Risk if stop hits<b className="down">−${Math.round(cq*(confirm.s.riskPerShare||Math.abs(confirm.s.p-confirm.s.stop))).toLocaleString()}</b></span>
   <span>Profit at target<b className="up">+${Math.round(cq*Math.abs((confirm.s.target2??confirm.s.target)-confirm.s.p)).toLocaleString()}</b></span>
   <span>Trade value<b>${Math.round(cq*confirm.s.p).toLocaleString()}</b></span>
  </div>
  {confirm.s.targetReason&&<details><summary className="muted">Why this target?</summary><p className="why">{confirm.s.targetReason}</p></details>}
  <p className="label">Risk per trade</p>
  <div className="pills">{[250,500,1000].map(r=><button key={r} className={confirm.risk===r?'pill on':'pill'} onClick={()=>setConfirm({...confirm,risk:r})}>${r}</button>)}</div>
  <Switch label="Stop loss" sub={`Exit at ${px(confirm.s.stop)}`} on={confirm.stopLoss} onChange={v=>setConfirm({...confirm,stopLoss:v})}/>
  <Switch label="Target exit" sub={`Exit at ${px(confirm.s.target2??confirm.s.target)}`} on={confirm.target} onChange={v=>setConfirm({...confirm,target:v})}/>
  <Switch label="Trailing stop" sub="Stop follows price up" on={confirm.trailing} onChange={v=>setConfirm({...confirm,trailing:v,stopLoss:v?true:confirm.stopLoss})}/>
  <button className={confirm.s.direction==='SHORT'?'execute short big':'execute big'} onClick={execute}>Execute {confirm.s.direction} {confirm.s.t}</button>
  <button className="ghost big" onClick={()=>setConfirm(null)}>Cancel</button>
 </div></div>}
 {tab==='Portfolio'&&<div className="daypnlbar"><span>Day's P&amp;L</span>
  <b className={(alpacaOn?alp.account.dayPnl:equity-equityBase)>=0?'up':'down'}>
   {money(alpacaOn?alp.account.dayPnl:equity-equityBase)} &nbsp;{equityBase?(((alpacaOn?alp.account.dayPnl:equity-equityBase)/equityBase*100).toFixed(2)):0} %</b></div>}
 <nav>{TABS.map(([t,icon])=><button key={t} className={tab===t?'on':''} onClick={()=>setTab(t)}>
  <span className="navicon">{icon}</span>{t}{t==='Portfolio'&&(paper.length+alpPositions.length)?` (${paper.length+alpPositions.length})`:''}</button>)}</nav>
 </main>}
