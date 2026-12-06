const RESP = {
  'cache-control':'no-store', 'referrer-policy':'no-referrer',
  'x-content-type-options':'nosniff',
  'content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'",
  'permissions-policy':'camera=(), microphone=(), geolocation=()',
  'x-robots-tag':'noindex, nofollow'
};
const reasons={
  AUTH:'This browser needs to rejoin the room.', NOT_FOUND:'This invite expired or the room was closed.',
  BAD:'That action is not available.', FULL:'This room already has four people.',
  LOCK:'This room is locked by the host.', HOST:'Only the host can do that.',
  TWO:'Two players need to join the game first.', TURN:'That move is not available right now.',
  CHAT_BAD:'Use up to 240 characters. Links, emails and phone numbers aren’t allowed.', CHAT_SLOW:'Take a moment before sending another message.',
  CHAT_REACT:'That reaction or message isn’t available.',
  LIMIT:'You already host several active rooms.', BUSY:'The room changed. Try again.',
};
const rooms=['chai','quest','focus'], games=['ttt','vote','rps'];
const messageEmojis=['❤️','😂','👍','✨','☕','👋'];
const reactions=['☕','👋','✨','💜'];
const rps=['rock','paper','scissors'];
const names=['Lavender','Peach','Sage','Moon'];
const voteQuestions=[
 ['A tiny treehouse','A room full of books'],['Perfect chai','Always the right song'],
 ['Talk to plants','Understand cats'],['Visit the Moon','Explore the ocean'],
 ['Free movie night','Free midnight snacks'],['A rain soundtrack','A campfire soundtrack']
];
const wins=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const ttl=4*60*60*1000;
const uuid=(v)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const json=(body,code=200)=>new Response(JSON.stringify(body),{status:code,headers:{...RESP,'content-type':'application/json; charset=utf-8'}});
function fail(key,status=400){return json({error:reasons[key]||reasons.BAD},status)}
async function hash(v){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v));return Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('')}
function freshGame(type,index=0){
 return {type,players:[],cells:Array(9).fill(null),turn:0,end:null,index,started:false,ballots:{},choices:{},scores:{},round:1};
}
function safe(state,me){
 const game=state.game;
 const vote=game.type==='vote'&&game.started, duel=game.type==='rps'&&game.started;
 return {
   ...state,removed:undefined,timerEnd:undefined,me:me.id, people:state.people.map(({id,name,emoji})=>({id,name,emoji})),
   ...(state.messages?{messages:state.messages.map(({id,from,text,at,emojiBy})=>({
     id,from,text,at,
     reactions:messageEmojis.map(emoji=>({
       emoji,count:state.people.filter(p=>emojiBy?.[p.id]===emoji).length,mine:emojiBy?.[me.id]===emoji,
     })).filter(({count})=>count>0),
   }))}:{}),
   game:{type:game.type,players:game.players,cells:game.cells,turn:game.turn,end:game.end,
    started:game.started,scores:game.scores,round:game.round,
    ...(arcade[game.type]&&game.started?{arcade:arcade[game.type].view(game.data,me.id)}:{}),
    ...(vote?{options:voteQuestions[game.index],voted:Object.keys(game.ballots),mine:game.ballots[me.id]??null,counts:game.end?[0,1].map(v=>Object.values(game.ballots).filter(x=>x===v).length):null}:{}),
    ...(duel?{picked:Object.keys(game.choices),mine:game.choices[me.id]??null,shown:game.end?game.choices:null}:{}),
   },
 };
}
function apply(s,m,data){
 const g=s.game, id=m.id, host=s.host===id, op=data.op;
 if(op==='chat'){
   const text=cleanText(data.value);
   if(!text)return 'CHAT_BAD';
   s.messages ||= [];
   const last=s.messages.findLast(x=>x.from===id);
   if(last&&Date.now()-last.at<900)return 'CHAT_SLOW';
   s.messages.push({id:crypto.randomUUID(),from:id,text,at:Date.now()});
   s.messages=s.messages.slice(-40);return;
 }
 if(op==='chat-react'){
   const {id:messageId,emoji}=data.value||{};
   if(!uuid(messageId)||!messageEmojis.includes(emoji))return 'CHAT_REACT';
   const message=s.messages?.find(x=>x.id===messageId);
   if(!message)return 'CHAT_REACT';
   const active={};
   for(const person of s.people){
     if(messageEmojis.includes(message.emojiBy?.[person.id]))active[person.id]=message.emojiBy[person.id];
   }
   if(active[id]===emoji)delete active[id];
   else active[id]=emoji;
   message.emojiBy=active;
   return;
 }
 if(s.mode==='match'&&['lock','remove'].includes(op))return 'BAD';
 if(op==='arc-invite'){
   if(s.mode!=='match'||s.people.length!==2||s.arcInvite||g.started&&!g.end||!multiplayerCatalog.some(x=>x.id===data.value))return 'TURN';
   s.arcInvite={by:id,type:data.value};return;
 }
 if(op==='arc-decline'||op==='arc-accept'){
   if(s.mode!=='match'||s.people.length!==2||!s.arcInvite||data.value!==s.arcInvite.type)return 'TURN';
   if(op==='arc-accept'){
     if(s.arcInvite.by===id||data.value!==s.arcInvite.type)return 'TURN';
     const n=freshGame(s.arcInvite.type,g.index);
     n.players=[s.arcInvite.by,id];n.started=true;
     if(arcade[n.type])n.data=arcade[n.type].init(n.players);
     s.game=n;
   }
   delete s.arcInvite;return;
 }
 if(op==='arc-end'){
   if(s.mode!=='match'||!g.started||!g.players.includes(id))return 'TURN';
   s.game=freshGame('ttt',(g.index+1)%voteQuestions.length);delete s.arcInvite;return;
 }
 if(op==='arc-move'){
   if(!g.started||g.end||!arcade[g.type]||!g.players.includes(id)||typeof data.value!=='string'||data.value.length>72)return 'TURN';
   try{
     const next=arcade[g.type].move(structuredClone(g.data),id,data.value);
     g.data=next;
     if(arcade[g.type].view(next,id).complete)g.end={complete:true};
   }catch(error){return {message:error instanceof Error?error.message:reasons.TURN};}
   return;
 }
 if(s.arcInvite&&['seat','mark','pick','vote','select','start','next'].includes(op))return 'TURN';
 if(op==='reaction'){if(data.value!==null&&!reactions.includes(data.value))return 'BAD';m.emoji=data.value;return}
 if(op==='leave'){
   s.people=s.people.filter(p=>p.id!==id);
   if(!s.people.length){s.closed=true;return}
   if(host)s.host=s.people[0].id;
   if(g.players.includes(id))s.game=freshGame(g.type,g.index);
   return;
 }
 if(op==='seat'){
   if(g.started||!['ttt','rps'].includes(g.type))return 'TURN';
   if(g.players.includes(id)){g.players=g.players.filter(x=>x!==id);return}
   if(g.players.length>=2)return 'TWO';g.players.push(id);return;
 }
 if(op==='mark'){
   const pos=data.value;
   if(g.type!=='ttt'||!g.started||g.end||g.players[g.turn]!==id||!Number.isInteger(pos)||pos<0||pos>8||g.cells[pos]!==null)return 'TURN';
   g.cells[pos]=g.turn===0?'X':'O';
   if(wins.some(a=>a.every(i=>g.cells[i]===g.cells[pos])))g.end={winner:id};
   else if(g.cells.every(Boolean))g.end={draw:true};
   else g.turn=1-g.turn;
   return;
 }
 if(op==='pick'){
   if(g.type!=='rps'||!g.started||g.end||!g.players.includes(id)||!rps.includes(data.value)||g.choices[id])return 'TURN';
   g.choices[id]=data.value;
   if(g.players.every(p=>g.choices[p])){
     const [a,b]=g.players,i=rps.indexOf(g.choices[a]),j=rps.indexOf(g.choices[b]);
     g.end=i===j?{draw:true}:{winner:(i-j+3)%3===1?a:b};
     if(g.end.winner)g.scores[g.end.winner]=(g.scores[g.end.winner]||0)+1;
   }
   return;
 }
 if(op==='vote'){
   if(g.type!=='vote'||!g.started||g.end||!g.players.includes(id)||![0,1].includes(data.value)||Object.hasOwn(g.ballots,id))return 'TURN';
   g.ballots[id]=data.value;
   if(g.players.every(p=>Object.hasOwn(g.ballots,p)))g.end={revealed:true};
   return;
 }
 if(!host&&s.mode!=='match')return 'HOST';
 if(op==='close'){s.closed=true;return}
 if(op==='lock'){s.locked=!s.locked;return}
 if(op==='remove'){
   if(data.value===id||!s.people.some(p=>p.id===data.value))return 'BAD';
   const removed=s.people.find(p=>p.id===data.value);
   if(s.removed.length>=64)return 'LIMIT';
   s.removed.push(removed.key);
   s.people=s.people.filter(p=>p.id!==data.value);
   if(g.players.includes(data.value))s.game=freshGame(g.type,g.index);
   return;
 }
 if(op==='select'){if(s.mode==='match'&&g.started&&!g.end)return 'TURN';if(!games.includes(data.value))return 'BAD';if(g.type!==data.value)s.game=freshGame(data.value,g.index);return}
 if(op==='start'){
   if(g.started)return 'TURN';
   if(g.type==='vote')g.players=s.people.map(p=>p.id);
   if(g.players.length<2)return 'TWO';
   g.started=true;return;
 }
 if(op==='next'){
   if(!g.end)return 'TURN';
   const n=freshGame(g.type,(g.index+1)%voteQuestions.length);
   if(arcade[g.type]){
     n.players=[...g.players].reverse();n.started=true;n.round=g.round+1;
     n.data=arcade[g.type].init(n.players);s.game=n;return;
   }
   if(g.type!=='vote')n.players=g.type==='ttt'?[...g.players].reverse():g.players;
   n.round=g.round+1;n.scores=g.scores;s.game=n;return;
 }
 return 'BAD';
}
async function handle(req, env, ctx){
 const url=new URL(req.url);
 if(!url.pathname.startsWith('/api/'))return publicAsset(req,env,url.pathname);
 if(url.pathname.startsWith('/api/metrics/'))return handleMetrics(req,env,url);
 if(url.pathname==='/api/pilot')return pilotRoute(req,env);
 const isPublicMatch=/^\/api\/match\/(find|cancel)$/.test(url.pathname);
 const isMatchRoom=/^\/api\/connect\/rooms\/[0-9a-f-]+(?:\/actions)?$/.test(url.pathname);
 if(!isPublicMatch&&!isMatchRoom&&!await hasPilot(req,env))return json({error:restrict},403);
 if(!env?.DB)return json({error:'Shared rooms are temporarily unavailable.'},503);
 const db=env.DB,now=Date.now(), token=req.headers.get('x-thodi-session');
 if(!uuid(token))return fail('AUTH',401);
 if(req.method==='POST'&&req.headers.get('origin')!==url.origin)return fail('BAD',403);
 const key=await hash(token);
 let data={};
 if(req.method==='POST'){
   if(!req.headers.get('content-type')?.startsWith('application/json'))return fail('BAD',415);
   if(Number(req.headers.get('content-length')||0)>2048)return fail('BAD',413);
   const reader=req.body?.getReader();
   if(!reader)return fail('BAD');
   let size=0;const decoder=new TextDecoder();let raw='';
   for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();return fail('BAD',413)}raw+=decoder.decode(value,{stream:true})}
   try{data=JSON.parse(raw+decoder.decode())||{}}catch{return fail('BAD')}
 }
 const matchRoute=url.pathname.match(/^\/api\/match\/(find|cancel)$/);
 if(matchRoute){
   if(req.method!=='POST')return fail('BAD',405);
   const device=req.headers.get('x-thodi-device');
   if(!uuid(device))return fail('AUTH',401);
   return await matching(db,ctx,key,await hash(device),matchRoute[1],data,now);
 }
 if(req.method==='POST'&&url.pathname==='/api/rooms'){
   if(data.adult!==true||!rooms.includes(data.kind))return fail('BAD');
   const removed=db.prepare('DELETE FROM rooms WHERE expires_at < ?').bind(now).run().catch(()=>{});
   if(ctx?.waitUntil)ctx.waitUntil(removed);else await removed;
   const id=crypto.randomUUID(), me={id:crypto.randomUUID(),key,name:names[0],emoji:null};
   const s={id,kind:data.kind,people:[me],host:me.id,removed:[],locked:false,expiresAt:now+ttl,game:freshGame('ttt')};
   const ins=await db.prepare('INSERT INTO rooms (id,owner,expires_at,revision,payload) SELECT ?,?,?,0,? WHERE (SELECT COUNT(*) FROM rooms WHERE owner = ? AND expires_at > ?) < 6').bind(id,key,s.expiresAt,JSON.stringify(s),key,now).run();
   if(!ins.meta.changes)return fail('LIMIT',429);
   const {removed:omit,...publicState}=safe(s,me);return json(publicState,201);
 }
 const route=url.pathname.match(/^\/api\/(?:connect\/)?rooms\/([0-9a-f-]+)(?:\/(join|actions))?$/);
 if(!route||!uuid(route[1]))return fail('NOT_FOUND',404);
 const [,id,suffix]=route,isRead=req.method==='GET'&&!suffix,isJoin=req.method==='POST'&&suffix==='join',isAction=req.method==='POST'&&suffix==='actions';
 if(!isRead&&!isJoin&&!isAction)return fail('BAD',405);
 for(let attempt=0;attempt<5;attempt++){
   const entry=await db.prepare('SELECT payload,revision FROM rooms WHERE id = ? AND expires_at > ?').bind(id,now).first();
   if(!entry)return fail('NOT_FOUND',404);
   const state=JSON.parse(entry.payload);
   if(state.closed||(isMatchRoom&&state.mode!=='match'))return fail('NOT_FOUND',404);
   let me=state.people.find(p=>p.key===key);
   if(state.mode==='match'&&isJoin)return fail(me?'LOCK':'AUTH',me?403:401);
   if(me&&(isRead||isJoin)){const {removed:omit,...out}=safe(state,me);return json(out)}
   if(state.mode==='match'){
     if(!me)return fail('AUTH',401);
     if(isAction&&['leave','close','block','report'].includes(data.op)){
       if(!await endMatch(db,state,me,data,now))return fail('BAD');
       return json({left:true});
     }
   }
   if(isJoin){
     if(data.adult!==true)return fail('BAD');
     if(state.removed.includes(key))return fail('AUTH',403);
     if(state.locked)return fail('LOCK',403);
     if(state.people.length>=4)return fail('FULL',409);
     me={id:crypto.randomUUID(),key,name:names.find(n=>!state.people.some(p=>p.name===n)),emoji:null};state.people.push(me);
   }else if(!me)return fail('AUTH',401);
   else if(isAction){const error=apply(state,me,data);if(error)return typeof error==='object'?json({error:error.message},409):fail(error,error==='HOST'?403:409)}
   const saved=await db.prepare('UPDATE rooms SET payload=?,revision=revision+1 WHERE id=? AND revision=?').bind(JSON.stringify(state),id,entry.revision).run();
   if(!saved.meta.changes)continue;
   if(state.closed||data.op==='leave')return json({left:true});
   const {removed:omit,...out}=safe(state,me);return json(out);
 }
 return fail('BUSY',409);
}
export default {async fetch(req,env,ctx){try{return await handle(req,env,ctx)}catch{return json({error:'Shared rooms are temporarily unavailable. Try again.'},503)}}};
