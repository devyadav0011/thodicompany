import {test} from 'node:test';
import assert from 'node:assert/strict';
import {testDB} from './db.mjs';
import worker from '../dist/server/index.js';
const origin='https://thodi.test';
function setup(){
 const env={DB:testDB(),THODI_DEV_PILOT:'1'};
 return (device=crypto.randomUUID())=>{
   const member=crypto.randomUUID();
   const call=async(path,body)=>{
     const res=await worker.fetch(new Request(origin+path,{method:body?'POST':'GET',headers:{origin,'x-thodi-session':member,'x-thodi-device':device,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),env);
     return {status:res.status,body:await res.json()};
   };
   return {find:(lane='chat',adult=true)=>call('/api/match/find',{lane,adult}),cancel:()=>call('/api/match/cancel',{}),get:id=>call('/api/rooms/'+id),op:(id,op,value)=>call('/api/rooms/'+id+'/actions',{op,value}),join:id=>call('/api/rooms/'+id+'/join',{adult:true}),env,device};
 };
}
async function connect(a,b,lane='chat'){
 assert.equal((await a.find(lane)).body.waiting,true);
 const rb=(await b.find(lane)).body.room;assert.ok(rb);
 const ra=(await a.find(lane)).body.room;assert.ok(ra);
 assert.equal(ra.id,rb.id);assert.notEqual(ra.me,rb.me);
 return ra.id;
}
test('match is opt-in, one person per lane, anonymous, not joinable by invite',async()=>{
 const c=setup(),a=c(),b=c(),different=c();assert.equal((await a.find('ttt',false)).status,400);
 assert.equal((await different.find('chat')).body.waiting,true);
 const id=await connect(a,b,'rps');const r=await a.get(id);
 assert.equal(r.body.game.type,'rps');assert.equal(r.body.people[0].actor,undefined);assert.equal(r.body.people[0].key,undefined);
 assert.equal((await different.join(id)).status,401);
 assert.equal((await a.join(id)).status,403);
 assert.equal((await different.find('chat')).body.waiting,true);
});
test('plays Tic-Tac-Toe and exchanges text in one shared room',async()=>{
 const c=setup(),a=c(),b=c(),id=await connect(a,b,'ttt');
 assert.equal((await a.op(id,'chat','Hey! Ready for a game?')).status,200);
 assert.equal((await b.get(id)).body.messages[0].text,'Hey! Ready for a game?');
 assert.equal((await a.op(id,'chat','Fast follow-up')).status,409);
 assert.equal((await b.op(id,'chat','contact@example.org')).status,409);
 assert.equal((await b.op(id,'chat','https://example.org')).status,409);
 assert.equal((await b.op(id,'chat','Call 123 456 7890')).status,409);
 assert.equal((await b.op(id,'chat','Sure, let’s play!')).status,200);
 await a.op(id,'seat');await b.op(id,'seat');await b.op(id,'start');
 for(const [p,cell] of [[a,0],[b,3],[a,1],[b,4],[a,2]])assert.equal((await p.op(id,'mark',cell)).status,200);
 assert.equal((await b.get(id)).body.game.end.winner,(await a.get(id)).body.me);
});
test('report retains bounded excerpt, blocks both directions and tears down the match',async()=>{
 const c=setup(),a=c(),b=c(),different=c(),id=await connect(a,b);
 await b.op(id,'chat','Example synthetic message');
 assert.equal((await a.op(id,'report','Unsupported reason')).status,400);
 assert.equal((await a.op(id,'report','Spam')).body.left,true);
 assert.equal((await b.get(id)).status,404);
 const row=await a.env.DB.prepare('SELECT reason,excerpt FROM match_reports WHERE room_id=?').bind(id).first();
 assert.equal(row.reason,'Spam');assert.equal(JSON.parse(row.excerpt)[0].from,'other');
 assert.equal((await b.find()).body.waiting,true);
 assert.equal((await a.find()).body.waiting,true);
 const next=(await different.find()).body.room;
 assert.ok(next&&next.id!==id);
});
test('cancels queue, rejects same device and never allocates one person twice',async()=>{
 const c=setup(),a=c(),duplicate=c(a.device),b=c(),d=c();
 assert.equal((await a.find()).body.waiting,true);
 assert.equal((await duplicate.find()).status,409);
 await a.cancel();
 assert.equal((await b.find()).body.waiting,true);
 const results=await Promise.all([a.find(),d.find()]);
 assert.equal(results.filter(r=>r.body.room).length,1);
 const pair=(await b.find()).body.room;
 assert.equal(pair.id,results.find(r=>r.body.room).body.room.id);
});

test('all 25 game types are playable in random chat with consensual invites',async()=>{
 const {catalog}=await import('../worker/games/index.mjs');
 assert.equal(catalog.length,25);
 assert.equal(new Set(catalog.map(x=>x.id)).size,25);
 const c=setup(),a=c(),b=c(),observer=c(),id=await connect(a,b);
 assert.equal((await a.op(id,'chat','Pick any game!')).status,200);
 assert.equal((await observer.op(id,'arc-invite','ttt')).status,401);
 for(const spec of catalog){
   assert.equal((await a.op(id,'arc-invite',spec.id)).status,200,spec.id);
   assert.equal((await a.op(id,'arc-accept',spec.id)).status,409,spec.id);
   assert.equal((await b.get(id)).body.arcInvite.type,spec.id);
   const r=await b.op(id,'arc-accept',spec.id);assert.equal(r.status,200,spec.id);
   assert.equal(r.body.game.type,spec.id);assert.equal(r.body.game.started,true);
   assert.equal(r.body.game.players.length,2);assert.equal(r.body.game.data,undefined);
   assert.equal(r.body.messages[0].text,'Pick any game!');
   assert.equal((await b.op(id,'arc-end')).status,200);
 }
 assert.equal((await a.op(id,'arc-invite','connect-four')).status,200);
 assert.equal((await b.op(id,'arc-decline','connect-four')).status,200);
 assert.equal((await a.get(id)).body.arcInvite,undefined);
});

test('Connect Four synchronizes winning moves and rematch while both players keep chatting',async()=>{
 const c=setup(),a=c(),b=c(),id=await connect(a,b);
 await a.op(id,'arc-invite','connect-four');
 await b.op(id,'arc-accept','connect-four');
 await a.op(id,'chat','I have the first move.');
 for(let i=0;i<7;i++){
   const [p,q,index]=i%2?[b,a,1]:[a,b,0];
   const room=(await p.get(id)).body;
   const choice=room.game.arcade.choices[index];
   assert.equal((await q.op(id,'arc-move',choice.value)).status,409);
   assert.equal((await p.op(id,'arc-move',choice.value)).status,200);
   if(i===3)assert.equal((await b.op(id,'chat','Nice move!')).status,200);
 }
 const end=(await b.get(id)).body;
 assert.equal(end.game.arcade.complete,true);
 assert.equal(end.game.end.complete,true);
 assert.equal(end.messages[1].text,'Nice move!');
 const rematch=(await b.op(id,'next')).body;
 assert.equal(rematch.game.arcade.complete,false);
 assert.equal(rematch.messages.length,2);
});

test('Number Hunt shares each move with both players and keeps chat available through rematch',async()=>{
 const c=setup(),a=c(),b=c(),id=await connect(a,b);
 assert.equal((await a.op(id,'arc-invite','number-hunt')).status,200);
 assert.equal((await b.op(id,'arc-accept','number-hunt')).status,200);
 assert.equal((await b.op(id,'chat','Let’s narrow it down.')).status,200);
 let p=a,q=b,finished=false;
 for(let n=0;n<7;n++){
   const before=(await p.get(id)).body.game.arcade;
   const [,lo,hi]=before.detail.match(/(\d+)–(\d+)/);
   const guess=String(Math.floor((Number(lo)+Number(hi))/2));
   assert.equal((await q.op(id,'arc-move',guess)).status,409);
   const moved=await p.op(id,'arc-move',guess);
   assert.equal(moved.status,200);
   const shared=(await q.get(id)).body.game.arcade;
   assert.equal(moved.body.game.arcade.detail,shared.detail);
   if(shared.complete){finished=true;break;}
   [p,q]=[q,p];
 }
 assert.equal(finished,true);
 assert.equal((await a.get(id)).body.messages[0].text,'Let’s narrow it down.');
 assert.equal((await b.op(id,'next')).body.game.arcade.complete,false);
});
