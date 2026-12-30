import {scan} from '../../lib/signals';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
// Live scan, cached at the edge for 1h. Vercel Cron (vercel.json) warms it
// after the US close on weekdays; on-demand requests reuse the cache.
export async function GET(){
  try{
    const data=await scan();
    if(!data.signals.length) throw new Error('no signals');
    return Response.json({live:true,...data},{headers:{'Cache-Control':'public, s-maxage=3600, stale-while-revalidate=86400'}});
  }catch(e){
    return Response.json({live:false,error:String(e),signals:[]},{status:502});
  }
}
