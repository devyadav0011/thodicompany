import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {testDB} from './db.mjs';
const origin='https://thodi.test';
function setup(env){
  const session=crypto.randomUUID(),device=crypto.randomUUID();
  return async (path,body)=>{
    const r=await worker.fetch(new Request(origin+path,{
      method:body?'POST':'GET',
      ...(body?{body:JSON.stringify(body)}:{}),
      headers:{origin,'x-thodi-session':session,'x-thodi-device':device,'content-type':'application/json'},
    }),env);
    return {status:r.status,body:await r.json()};
  };
}
test('members can add, switch, and remove emoji on a message without exposing reaction identities',async()=>{
  const env={DB:testDB()},a=setup(env),b=setup(env),other=setup(env);
  assert.equal((await a('/api/match/find',{adult:true,lane:'chat'})).body.waiting,true);
  const room=(await b('/api/match/find',{adult:true,lane:'chat'})).body.room;
  const path='/api/connect/rooms/'+room.id;
  const written=await a(path+'/actions',{op:'chat',value:'Hello there!'});
  const {id}=written.body.messages[0];
  assert.deepEqual(written.body.messages[0].reactions,[]);
  const react=(client,emoji,msgId=id)=>client(path+'/actions',{op:'chat-react',value:{id:msgId,emoji}});
  assert.equal((await react(other,'❤️')).status,401);
  assert.equal((await react(b,'❤️','invalid')).status,409);
  assert.equal((await react(b,'❤️',crypto.randomUUID())).status,409);
  assert.equal((await react(b,'bad emoji')).status,409);
  assert.equal((await react(b,'❤️')).body.messages[0].reactions[0].mine,true);
  assert.deepEqual((await a(path)).body.messages[0].reactions,[{emoji:'❤️',count:1,mine:false}]);
  assert.deepEqual((await react(a,'❤️')).body.messages[0].reactions,[{emoji:'❤️',count:2,mine:true}]);
  assert.deepEqual((await react(b,'😂')).body.messages[0].reactions,[{emoji:'❤️',count:1,mine:false},{emoji:'😂',count:1,mine:true}]);
  assert.deepEqual((await react(b,'😂')).body.messages[0].reactions,[{emoji:'❤️',count:1,mine:false}]);
  assert.deepEqual((await react(a,'❤️')).body.messages[0].reactions,[]);
  const final=(await react(a,'👍')).body.messages[0];
  assert.equal(final.text,'Hello there!');
  assert.equal(final.emojiBy,undefined);
  assert.equal((await b(path+'/actions',{op:'report',value:'Spam'})).status,200);
  const saved=await env.DB.prepare('SELECT excerpt FROM match_reports WHERE room_id=?').bind(room.id).first();
  assert.deepEqual(JSON.parse(saved.excerpt),[{from:'other',text:'Hello there!'}]);
});
