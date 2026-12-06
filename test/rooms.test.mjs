import {test} from 'node:test';
import assert from 'node:assert/strict';
import { testDB } from './db.mjs';
import worker from '../dist/server/index.js';
const clients=()=>{
 const env={DB:testDB(),THODI_DEV_PILOT:'1'},origin='https://thodi.test';
 return (...ids)=>ids.map(()=> {
  const token=crypto.randomUUID();
  return async(path,body,header={})=>{
   const r=await worker.fetch(new Request(origin+path,{method:body?'POST':'GET',headers:{'x-thodi-session':token,origin,...(body?{'content-type':'application/json'}:{}),...header},...(body?{body:JSON.stringify(body)}:{})}),env);
   return {status:r.status,data:await r.json()};
  };
 });
};
const create=async(call)=>{const r=await call('/api/rooms',{kind:'chai',adult:true});assert.equal(r.status,201);return '/api/rooms/'+r.data.id;};
const turn=(call,path,op,value)=>call(path+'/actions',{op,value});
test('Private invitation, max capacity, host lock, remove and close',async()=>{
 const [a,b,c,d,e]=clients()(1,2,3,4,5), path=await create(a);
 assert.equal((await b(path)).status,401);
 assert.equal((await b(path+'/join',{adult:false})).status,400);
 await turn(a,path,'lock');
 assert.equal((await b(path+'/join',{adult:true})).status,403);
 await turn(a,path,'lock');
 const bs=(await b(path+'/join',{adult:true})).data;
 assert.equal(bs.people.length,2);
 assert.equal(bs.people[0].key,undefined);
 assert.equal(bs.removed,undefined);
 assert.equal((await turn(b,path,'close')).status,403);
 await Promise.all([c(path+'/join',{adult:true}),d(path+'/join',{adult:true})]);
 assert.equal((await a(path)).data.people.length,4);
 assert.equal((await e(path+'/join',{adult:true})).status,409);
 await turn(a,path,'remove',bs.me);
 assert.equal((await b(path+'/join',{adult:true})).status,403);
 assert.equal((await turn(a,path,'close')).data.left,true);
 assert.equal((await c(path)).status,404);
});
test('Room reactions sync and older timer actions are unavailable',async()=>{
 const [a,b]=clients()(1,2),path=await create(a);
 await b(path+'/join',{adult:true});
 assert.equal((await turn(a,path,'timer')).status,409);
 await turn(b,path,'reaction','💜');
 assert.ok((await a(path)).data.people.some(p=>p.emoji==='💜'));
 assert.equal((await b(path)).data.timerEnd,undefined);
});
test('Tic-Tac-Toe seats, enforced turns, winning state, and rematch',async()=>{
 const [a,b]=clients()(1,2),path=await create(a);
 await b(path+'/join',{adult:true});
 const aId=(await a(path)).data.me;
 assert.equal((await turn(a,path,'start')).status,409);
 await turn(a,path,'seat');await turn(b,path,'seat');await turn(a,path,'start');
 assert.equal((await turn(b,path,'mark',0)).status,409);
 for(const [player, pos] of [[a,0],[b,3],[a,1],[b,4],[a,2]])assert.equal((await turn(player,path,'mark',pos)).status,200);
 assert.equal((await b(path)).data.game.end.winner,aId);
 assert.equal((await turn(b,path,'mark',8)).status,409);
 assert.deepEqual((await turn(a,path,'next')).data.game.cells,Array(9).fill(null));
});
test('Group vote stays private until all vote, then shows counts',async()=>{
 const [a,b,c]=clients()(1,2,3),path=await create(a);
 await Promise.all([b(path+'/join',{adult:true}),c(path+'/join',{adult:true})]);
 await turn(a,path,'select','vote');await turn(a,path,'start');
 await turn(a,path,'vote',0);await turn(b,path,'vote',1);
 const midway=(await c(path)).data.game;assert.equal(midway.voted.length,2);assert.equal(midway.counts,null);assert.equal(midway.ballots,undefined);
 await turn(c,path,'vote',1);
 assert.deepEqual((await a(path)).data.game.counts,[1,2]);
});
test('Rock Paper Scissors hides picks, awards score, retains score into next round',async()=>{
 const [a,b]=clients()(1,2),path=await create(a);
 await b(path+'/join',{adult:true});
 await turn(a,path,'select','rps');await turn(a,path,'seat');await turn(b,path,'seat');await turn(a,path,'start');
 const aId=(await turn(a,path,'pick','rock')).data.me;
 const before=(await b(path)).data.game;
 assert.equal(before.shown,null);assert.equal(before.mine,null);assert.equal(before.choices,undefined);
 assert.equal((await turn(b,path,'pick','scissors')).data.game.end.winner,aId);
 assert.equal((await turn(a,path,'next')).data.game.scores[aId],1);
});
test('Origin rejected; host transfer and expiry are enforced',async()=>{
 const [a,b]=clients()(1,2),path=await create(a);
 assert.equal((await b(path+'/join',{adult:true},{origin:'https://unrelated.test'})).status,403);
 const bId=(await b(path+'/join',{adult:true})).data.me;
 await turn(a,path,'leave');
 assert.equal((await b(path)).data.host,bId);
 const now=Date.now, future=now()+5*60*60*1000;
 try{Date.now=()=>future;assert.equal((await b(path)).status,404);}finally{Date.now=now;}
});
