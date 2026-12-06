import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {testDB} from './db.mjs';
const origin='https://thodi.test';
const pilotCode='synthetic-unit-test-code-not-production';
const env={DB:testDB(),THODI_PILOT_CODE:pilotCode,GOOGLE_SITE_VERIFICATION:'Synthetic_Google_Token_42'};
const session=crypto.randomUUID();
const call=(path,options={})=>worker.fetch(new Request(origin+path,{...options,headers:{origin,'x-thodi-session':session,...(options.headers||{})}}),env);
test('Public launch homepage can be indexed; API stays gated and noindex',async()=>{
 const page=await call('/');assert.equal(page.status,200);assert.equal(page.headers.get('x-robots-tag'),null);
 const html=await page.text();assert.match(html,/rel="canonical" href="https:\/\/thodi-company\.feistyboard32\.chatgpt\.site\//);assert.doesNotMatch(html,/name="robots"[^>]*noindex/);assert.match(html,/google-site-verification[^>]*Synthetic_Google_Token/);
 const sitemap=await call('/sitemap.xml');assert.equal(sitemap.status,200);assert.match(await sitemap.text(),/<loc>https:\/\/thodi-company\.feistyboard32\.chatgpt\.site\/<\/loc>/);
 assert.match(await (await call('/robots.txt')).text(),/Disallow: \/api\//);
 const gated=await call('/api/rooms');assert.equal(gated.status,403);assert.match(gated.headers.get('x-robots-tag'),/noindex/);
});
test('Pilot requires an issued, signed cookie and rejects foreign origins',async()=>{
 const unlock=(body,headers={})=>call('/api/pilot',{method:'POST',body,headers:{'content-type':'text/plain',...headers}});
 assert.equal((await unlock('wrong')).status,403);
 assert.equal((await unlock(pilotCode,{origin:'https://foreign.test'})).status,403);
 assert.equal((await (await call('/api/pilot')).json()).allowed,false);
 const token=await unlock(pilotCode);assert.equal(token.status,200);
 const cookie=token.headers.get('set-cookie');assert.match(cookie,/HttpOnly/);assert.match(cookie,/Secure/);
 const verified=await call('/api/pilot',{headers:{cookie:cookie.split(';')[0]}});
 assert.equal((await verified.json()).allowed,true);
 assert.equal((await (await call('/api/pilot',{headers:{cookie:cookie.split(';')[0]+'x'}})).json()).allowed,false);
 const room=await call('/api/rooms',{method:'POST',body:JSON.stringify({adult:true,kind:'focus'}),headers:{cookie:cookie.split(';')[0],'content-type':'application/json'}});
 assert.equal(room.status,201);
});

test('adults can match, chat, play and block without a pilot code; private rooms stay private',async()=>{
 const makeClient=()=>{
   const id=crypto.randomUUID(),device=crypto.randomUUID();
   return (path,body,extra={})=>call(path,{
     method:body?'POST':'GET',
     ...(body?{body:JSON.stringify(body)}:{}),
     headers:{'content-type':'application/json','x-thodi-session':id,'x-thodi-device':device,...extra},
   });
 };
 const a=makeClient(),b=makeClient(),observer=makeClient();
 assert.equal((await a('/api/match/find',{adult:false,lane:'chat'})).status,400);
 assert.equal((await a('/api/match/find',{adult:true,lane:'chat'},{origin:'https://foreign.test'})).status,403);
 assert.equal((await a('/api/rooms',{adult:true,kind:'focus'})).status,403);
 assert.equal((await (await a('/api/match/find',{adult:true,lane:'chat'})).json()).waiting,true);
 const matched=(await (await b('/api/match/find',{adult:true,lane:'chat'})).json()).room;
 assert.ok(matched);
 const path='/api/connect/rooms/'+matched.id;
 assert.equal((await observer(path)).status,401);
 assert.equal((await a(path)).status,200);
 assert.equal((await a(path+'/actions',{op:'chat',value:'Hello, want to play?'})).status,200);
 assert.equal((await (await b(path)).json()).messages[0].text,'Hello, want to play?');
 assert.equal((await a(path+'/actions',{op:'arc-invite',value:'connect-four'})).status,200);
 assert.equal((await (await b(path+'/actions',{op:'arc-accept',value:'connect-four'})).json()).game.started,true);
 assert.equal((await b(path+'/actions',{op:'block'})).status,200);
 assert.equal((await a(path)).status,404);
 const cookie=(await call('/api/pilot',{method:'POST',body:pilotCode,headers:{'content-type':'text/plain'}})).headers.get('set-cookie').split(';')[0];
 const privateRoom=(await (await a('/api/rooms',{adult:true,kind:'focus'},{cookie})).json()).id;
 assert.equal((await a('/api/connect/rooms/'+privateRoom)).status,404);
 assert.equal((await a('/api/rooms/'+privateRoom)).status,403);
});
