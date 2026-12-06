// Counts one opted-in browser activation per rolling 30 days. Older daily totals
// are non-identifying; IDs are pruned on collection and authorized summary reads.
const metricsSources = new Set(['direct','whatsapp','linkedin','nimblux','instagram','telegram','discord','campus','google']);
const metricsModes = new Set(['solo','multiplayer']);
const metricsWindow = 30*86400_000;
const metricsHeaders = {
  'content-type':'application/json; charset=utf-8',
  'cache-control':'no-store',
  'x-content-type-options':'nosniff',
  'x-robots-tag':'noindex, nofollow',
};
function metricsReply(status,data){
  return new Response(JSON.stringify(data),{status,headers:metricsHeaders});
}
async function metricsDigest(v){
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)));
  return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
}
async function metricsSecretEqual(got,want){
  if(typeof want!=='string'||want.length<24||typeof got!=='string'||got.length>300)return false;
  const [a,b]=await Promise.all([metricsDigest(got),metricsDigest(want)]);
  let diff=0; for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
async function metricsReadPayload(req){
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return null;
  if(Number(req.headers.get('content-length')||0)>384)return null;
  const reader=req.body?.getReader(); if(!reader)return null;
  const decoder=new TextDecoder(); let chars='',size=0;
  for(;;){
    const {done,value}=await reader.read(); if(done)break;
    size+=value.byteLength; if(size>384){await reader.cancel();return null;}
    chars+=decoder.decode(value,{stream:true});
  }
  try{const x=JSON.parse(chars+decoder.decode());return x&&typeof x==='object'&&!Array.isArray(x)?x:null;}catch{return null;}
}
export async function handleMetrics(req,env,url){
  try{
    if(url.pathname==='/api/metrics/summary'){
      if(req.method!=='GET')return metricsReply(405,{error:'Method not allowed'});
      const secret=/^Bearer (.+)$/.exec(req.headers.get('authorization')||'')?.[1];
      if(!await metricsSecretEqual(secret,env?.METRICS_KEY))return metricsReply(404,{error:'Not found'});
      if(!env.DB)return metricsReply(503,{error:'Metrics unavailable'});
      const cutoff=Date.now()-metricsWindow;
      const recent=await env.DB.prepare('SELECT source,mode,COUNT(*) AS activations FROM metrics_receipts WHERE activated_at>? GROUP BY source,mode ORDER BY source,mode').bind(cutoff).all();
      const daily=await env.DB.prepare("SELECT activation_day AS day,source,mode,activations FROM metrics_daily_totals WHERE activation_day >= date('now','-90 days') ORDER BY activation_day DESC,source,mode").all();
      await env.DB.prepare('DELETE FROM metrics_receipts WHERE activated_at<=?').bind(cutoff).run();
      const rows=recent.results||[];
      return metricsReply(200,{metric:'opted-in browser activations',windowDays:30,activatedBrowsers:rows.reduce((n,r)=>n+r.activations,0),recentBySourceAndMode:rows,dailyActivationCounts:daily.results||[]});
    }
    if(url.pathname!=='/api/metrics/event')return metricsReply(404,{error:'Not found'});
    if(req.method!=='POST')return metricsReply(405,{error:'Method not allowed'});
    if(req.headers.get('origin')!==url.origin)return metricsReply(403,{error:'Origin not allowed'});
    if(['localhost','127.0.0.1','[::1]'].includes(url.hostname)|| url.searchParams.get('qa')==='1'||req.headers.get('dnt')==='1'||req.headers.get('sec-gpc')==='1')
      return metricsReply(202,{counted:false});
    const body=await metricsReadPayload(req);
    if(!body||body.consent!==true||!metricsModes.has(body.mode)||!metricsSources.has(body.source)||typeof body.browserId!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(body.browserId))
      return metricsReply(400,{error:'Invalid measurement'});
    if(!env?.DB)return metricsReply(503,{error:'Metrics unavailable'});
    const browserHash=await metricsDigest('thodi-metrics-v1:'+body.browserId);
    const now=Date.now();
    const result=await env.DB.batch([
      env.DB.prepare('DELETE FROM metrics_receipts WHERE activated_at<=?').bind(now-metricsWindow),
      env.DB.prepare('INSERT OR IGNORE INTO metrics_receipts(browser_hash,activated_at,source,mode) VALUES (?,?,?,?)').bind(browserHash,now,body.source,body.mode),
    ]);
    return metricsReply(202,{counted:Boolean(result[1]?.meta?.changes)});
  }catch{
    return metricsReply(503,{error:'Metrics unavailable'});
  }
}
