const lanes=['chat','ttt','rps','vote'];
const lease=22000;
const roomLife=30*60000;
const FIND='SELECT * FROM match_pairs WHERE (a=? OR b=?) AND expires_at>? ORDER BY created DESC LIMIT 1';
const PAIR=`
 INSERT INTO match_pairs (id,a,b,a_key,b_key,lane,created,expires_at)
 SELECT ?,q.actor,me.actor,q.member_key,me.member_key,me.lane,?,?
 FROM match_queue me JOIN match_queue q ON q.lane=me.lane
 WHERE me.actor=? AND me.expires_at>? AND q.expires_at>?
 AND q.actor<>me.actor AND q.member_key<>me.member_key
 AND NOT EXISTS (SELECT 1 FROM match_pairs p WHERE p.expires_at>?
   AND (p.a IN (me.actor,q.actor) OR p.b IN (me.actor,q.actor)))
 AND NOT EXISTS (SELECT 1 FROM match_blocks k WHERE (k.actor=me.actor AND k.target=q.actor)
   OR (k.actor=q.actor AND k.target=me.actor))
 ORDER BY q.started,q.actor LIMIT 1
`;
const reportReasons=['Harassment','Sexual content','Personal information','Spam','Other'];
async function matching(db,ctx,key,actor,operation,data,now){
 const existing=()=>db.prepare(FIND).bind(actor,actor,now).first();
 if(operation==='cancel'){
   const pair=await existing();
   if(pair&&((pair.a===actor?pair.a_key:pair.b_key)===key)){
     await db.batch([
       db.prepare('DELETE FROM match_queue WHERE actor IN (?,?)').bind(pair.a,pair.b),
       db.prepare('UPDATE match_pairs SET expires_at=? WHERE id=?').bind(now,pair.id),
       db.prepare('DELETE FROM rooms WHERE id=?').bind(pair.id)
     ]);
   }else await db.prepare('DELETE FROM match_queue WHERE actor=? AND member_key=?').bind(actor,key).run();
   return json({waiting:false});
 }
 if(operation!=='find')return fail('BAD',404);
 if(data.adult!==true||!lanes.includes(data.lane))return fail('BAD');
 let pair=await existing();
 if(!pair){
   const sid=crypto.randomUUID();
   await db.batch([
     db.prepare(`INSERT INTO match_queue(actor,member_key,lane,started,expires_at) VALUES (?,?,?,?,?)
       ON CONFLICT(actor) DO UPDATE SET member_key=excluded.member_key,lane=excluded.lane,
       started=CASE WHEN match_queue.lane=excluded.lane AND match_queue.member_key=excluded.member_key AND match_queue.expires_at>? THEN match_queue.started ELSE excluded.started END,
       expires_at=excluded.expires_at WHERE match_queue.member_key=excluded.member_key OR match_queue.expires_at<=?`).bind(actor,key,data.lane,now,now+lease,now,now),
     db.prepare(PAIR).bind(sid,now,now+roomLife,actor,now,now,now)
   ]);
   pair=await existing();
 }
 if(!pair){
   const owner=await db.prepare('SELECT member_key FROM match_queue WHERE actor=? AND expires_at>?').bind(actor,now).first();
   if(owner?.member_key!==key)return json({error:'Matching is open in another tab on this browser.'},409);
   await db.batch([
     db.prepare('DELETE FROM match_queue WHERE expires_at<?').bind(now-120000),
     db.prepare('DELETE FROM match_pairs WHERE expires_at<?').bind(now-3600000),
     db.prepare('DELETE FROM match_reports WHERE expires_at<?').bind(now),
     db.prepare('DELETE FROM rooms WHERE expires_at<?').bind(now)
   ]);
   return json({waiting:true});
 }
 if((pair.a===actor?pair.a_key:pair.b_key)!==key)return json({error:'This browser already has a match in another tab.'},409);
 const people=[
   {id:pair.id+'-a',key:pair.a_key,actor:pair.a,name:'Lavender',emoji:null},
   {id:pair.id+'-b',key:pair.b_key,actor:pair.b,name:'Peach',emoji:null}
 ];
 const s={id:pair.id,kind:'chai',mode:'match',lane:pair.lane,people,host:people[0].id,locked:true,
   expiresAt:pair.expires_at,messages:[],game:freshGame(pair.lane==='chat'?'ttt':pair.lane)};
 await db.prepare('INSERT OR IGNORE INTO rooms (id,owner,expires_at,revision,payload) VALUES (?,?,?,0,?)')
   .bind(s.id,'match',s.expiresAt,JSON.stringify(s)).run();
 const entry=await db.prepare('SELECT payload FROM rooms WHERE id=? AND expires_at>?').bind(s.id,now).first();
 const check=await db.prepare('SELECT id FROM match_pairs WHERE id=? AND expires_at>?').bind(s.id,now).first();
 if(!entry||!check||JSON.parse(entry.payload).closed)return json({waiting:true});
 const state=JSON.parse(entry.payload);
 return json({room:safe(state,state.people.find(x=>x.key===key))});
}
function cleanText(value){
 if(typeof value!=='string')return null;
 const text=value.normalize('NFKC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g,' ').trim();
 if(!text||Array.from(text).length>240)return null;
 // A basic friction measure, not a guarantee that users cannot share contact details.
 if(/https?:|www\.|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:\+?\d[().\s-]*){7,}|[a-z0-9-]+\.(?:com|in|org|net|me|gg|xyz)\b/i.test(text))return null;
 return text;
}
async function endMatch(db, state, member, data, now){
 const peer=state.people.find(p=>p.id!==member.id);
 if(!peer)return false;
 const statements=[];
 if(data.op==='block'||data.op==='report'){
   statements.push(db.prepare('INSERT OR IGNORE INTO match_blocks(actor,target,created) VALUES (?,?,?)').bind(member.actor,peer.actor,now));
 }
 if(data.op==='report'){
   if(!reportReasons.includes(data.value))return false;
   const excerpt=(state.messages||[]).slice(-8).map(m=>({from:m.from===member.id?'reporter':'other',text:m.text}));
   statements.push(db.prepare('INSERT OR IGNORE INTO match_reports(id,room_id,reporter,reason,excerpt,expires_at) VALUES (?,?,?,?,?,?)')
     .bind(state.id+':'+member.actor,state.id,member.actor,data.value,JSON.stringify(excerpt),now+7*86400000));
 }
 statements.push(db.prepare('DELETE FROM match_queue WHERE actor IN (?,?)').bind(member.actor,peer.actor));
 statements.push(db.prepare('UPDATE match_pairs SET expires_at=? WHERE id=?').bind(now,state.id));
 // Remove the room and unsaved chat immediately. A report retains a limited excerpt separately.
 statements.push(db.prepare('DELETE FROM rooms WHERE id=?').bind(state.id));
 await db.batch(statements);return true;
}
