import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handleMetrics} from '../worker/metrics.mjs';

function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync(new URL('../drizzle/0002_metrics.sql',import.meta.url),'utf8'));
 const prepare=sql=>{
   const query=(...args)=>({
      async run(){return this.sync();},
      sync(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}};},
      async all(){return {results:db.prepare(sql).all(...args)};},
   });
   return {...query(),bind:query};
 };
 const DB={prepare,async batch(stmts){db.exec('BEGIN');try{const out=stmts.map(s=>s.sync());db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e;}}};
 const key='test-key-not-for-any-hosted-site';
 const env={DB,METRICS_KEY:key};
 const origin='https://thodi.test';
 const body={consent:true,source:'nimblux',mode:'solo',browserId:crypto.randomUUID()};
 async function call(path,payload,headers={},host=origin){
  const url=new URL(path,host);const req=new Request(url,{method:payload===undefined?'GET':'POST',
   headers:{origin:host,'content-type':'application/json',...headers},
   ...(payload===undefined?{}:{body:JSON.stringify(payload)})});
  const r=await handleMetrics(req,env,url);
  return {status:r.status,result:await r.json(),headers:r.headers};
 }
 return {db,key,body,call};
}
test('aggregates one opted-in browser per 30 days; stores only hashed ID',async()=>{
 const {db,key,body,call}=fixture();
 assert.equal((await call('/api/metrics/event',body)).result.counted,true);
 assert.equal((await call('/api/metrics/event',{...body,mode:'multiplayer'})).result.counted,false);
 const entry=db.prepare('SELECT * FROM metrics_receipts').get();
 assert.notEqual(entry.browser_hash,body.browserId);
 assert.equal(entry.browser_hash.length,64);
 assert.deepEqual(Object.keys(entry),['browser_hash','activated_at','source','mode']);
 const summary=await call('/api/metrics/summary',undefined,{authorization:'Bearer '+key});
 assert.equal(summary.status,200);
 assert.equal(summary.result.activatedBrowsers,1);
 assert.equal(summary.result.dailyActivationCounts[0].activations,1);
 assert.equal(JSON.stringify(summary.result).includes(entry.browser_hash),false);
 db.prepare('UPDATE metrics_receipts SET activated_at = 1').run();
 assert.equal((await call('/api/metrics/event',body)).result.counted,true);
});
test('rejects unauthenticated reads, cross-origin writes, unapproved source and missing consent',async()=>{
 const {body,call}=fixture();
 assert.equal((await call('/api/metrics/summary')).status,404);
 assert.equal((await call('/api/metrics/event',body,{origin:'https://bad.test'})).status,403);
 assert.equal((await call('/api/metrics/event',{...body,source:'custom-personal-string'})).status,400);
 assert.equal((await call('/api/metrics/event',{...body,consent:false})).status,400);
 const resp=await call('/api/metrics/event',body);
 assert.equal(resp.headers.get('x-robots-tag'),'noindex, nofollow');
});
test('excludes QA, localhost and browser privacy signals',async()=>{
 const {body,call}=fixture();
 for(const [path,headers,host] of [
   ['/api/metrics/event?qa=1',{},undefined],
   ['/api/metrics/event',{dnt:'1'},undefined],
   ['/api/metrics/event',{'sec-gpc':'1'},undefined],
   ['/api/metrics/event',{},'http://localhost:4173']
 ]){
  const r=await call(path,body,headers,host);
  assert.equal(r.status,202);
  assert.equal(r.result.counted,false);
 }
});
