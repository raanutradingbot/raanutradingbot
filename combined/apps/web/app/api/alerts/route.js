import {scan} from '../../lib/signals';
export const dynamic='force-dynamic';export const maxDuration=60;
// Telegram: ONLY confident EXECUTE READY long/short, short message.
// Dedupe: alert only on transition (ready today, not ready last session)
// + in-memory set so repeat cron/manual hits in a warm instance don't resend.
const sent=new Set();
export async function GET(req){
  const secret=process.env.CRON_SECRET;
  if(secret&&req.headers.get('authorization')!==`Bearer ${secret}`)
    return Response.json({error:'unauthorized'},{status:401});
  const dry=new URL(req.url).searchParams.get('dry')==='1';
  const {asOf,scanned,signals}=await scan();
  const ready=signals.filter(s=>s.executeReady);
  const fresh=ready.filter(s=>s.newReady&&!sent.has(`${asOf}:${s.t}:${s.direction}`));
  const lines=fresh.slice(0,10).map(s=>
    `${s.direction==='LONG'?'🟢':'🔴'} EXECUTE READY ${s.direction} ${s.t} $${s.p}\nEntry ${s.entry} · Stop ${s.stop} · Target ${s.target2} · R ${s.rr} · Conf ${s.confidence}`);
  const text=lines.length?lines.join('\n\n')+'\n\nPaper only. raanu-trading-preview.vercel.app':'';
  const token=process.env.TELEGRAM_BOT_TOKEN,chat=process.env.TELEGRAM_CHAT_ID;
  if(!lines.length)return Response.json({asOf,scanned,ready:ready.length,fresh:0,sent:false,note:'no new confident signals'});
  if(dry||!token||!chat)return Response.json({asOf,scanned,ready:ready.length,fresh:fresh.length,sent:false,dryRun:true,
    reason:dry?'dry=1':'TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID not set in Vercel env',message:text});
  const r=await fetch(`https://api.telegram.org/bot${token}/sendMessage`,{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id:chat,text})});
  const j=await r.json().catch(()=>({}));
  if(r.ok&&j.ok)fresh.forEach(s=>sent.add(`${asOf}:${s.t}:${s.direction}`));
  return Response.json({asOf,scanned,ready:ready.length,fresh:fresh.length,sent:!!(r.ok&&j.ok),telegramStatus:r.status});
}
