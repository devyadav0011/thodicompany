import {Readable} from 'node:stream';
import pg from 'pg';
import {attachDatabasePool,waitUntil} from '@vercel/functions';
import worker from '../dist/server/index.js';
import {createPostgresDb,initializePostgres} from '../postgres/adapter.mjs';

const databaseUrl=[process.env.DATABASE_URL,process.env.POSTGRES_URL,process.env.DATABASE_URL_POOLED].find(value=>/^postgres(?:ql)?:\/\//.test(value??''));
const pool=databaseUrl?new pg.Pool({
  connectionString:databaseUrl,
  max:4,
  idleTimeoutMillis:5000,
  connectionTimeoutMillis:9000,
  statement_timeout:8000,
}):null;
if(pool){
  attachDatabasePool(pool);
  pool.on('error',e=>console.error('Postgres pool error',e.code||e.name));
}
const environment={
  DB:pool?createPostgresDb(pool):undefined,
  SITE_ORIGIN:process.env.THODI_SITE_URL||(process.env.VERCEL_PROJECT_PRODUCTION_URL?'https://'+process.env.VERCEL_PROJECT_PRODUCTION_URL:undefined),
  THODI_PILOT_CODE:process.env.THODI_PILOT_CODE,
  METRICS_KEY:process.env.METRICS_KEY,
  GOOGLE_SITE_VERIFICATION:process.env.GOOGLE_SITE_VERIFICATION,
};

export function requestUrl(path, host, protocol='https'){
  if(typeof host!=='string'||!/^[a-z\d.-]+(?::\d{1,5})?$/i.test(host))throw new Error('Invalid host');
  const origin=(protocol==='http'?'http':'https')+'://'+host;
  const url=new URL(path,origin);
  if(url.origin!==origin.toLowerCase())throw new Error('Invalid request URL');
  if(url.pathname==='/api/entry'){
    const route=url.searchParams.getAll('__thodi_route').at(-1);
    if(route===undefined||route.startsWith('/')||route.includes('\\')||route.includes('\0'))throw new Error('Invalid route');
    url.pathname=route==='__home'?'/':'/'+route;
  }
  url.searchParams.delete('__thodi_route');
  return url;
}

export default async function handler(request,response){
  try{
    const url=requestUrl(request.url,request.headers.host,request.headers['x-forwarded-proto']);
    if(url.pathname==='/api/health'&&['GET','HEAD'].includes(request.method)){
      let ready=false;
      if(pool){
        try{await initializePostgres(pool);await pool.query('SELECT 1');ready=true}
        catch(e){
          const reason=String(e.message??'').replace(/(?:postgres(?:ql)?|prisma\+postgres):\/\/[^\s]+/gi,'[connection URL]').replace(/(password|token|api[_-]?key|user(?:name)?)\s*[=:]\s*[^\s,;]+/gi,'$1=[redacted]').slice(0,220);
          console.error('Postgres readiness issue',e.code||e.name,reason);
        }
      }
      response.writeHead(ready?200:503,{'content-type':'application/json','cache-control':'no-store','x-robots-tag':'noindex, nofollow'});
      response.end(request.method==='HEAD'?undefined:JSON.stringify({status:ready?'ok':'unavailable'}));return;
    }
    const result=await worker.fetch(new Request(url,{
      method:request.method,headers:request.headers,
      ...(['GET','HEAD'].includes(request.method)?{}:{body:Readable.toWeb(request),duplex:'half'}),
    }),environment,{waitUntil});
    response.writeHead(result.status,Object.fromEntries(result.headers));
    response.end(result.body?Buffer.from(await result.arrayBuffer()):undefined);
  }catch(e){
    console.error('Thodi handler error',e.code||e.name);
    if(!response.headersSent)response.writeHead(500,{'content-type':'application/json','cache-control':'no-store'});
    response.end(JSON.stringify({error:'Thodi Company is temporarily unavailable.'}));
  }
}
