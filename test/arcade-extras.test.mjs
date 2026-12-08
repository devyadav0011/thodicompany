import test from 'node:test';
import assert from 'node:assert/strict';
import {extras} from '../worker/games/extras.mjs';
const players=['alpha','beta'], other='observer';

test('new games return usable, serializable views and reject invalid or spectator moves',()=>{
 for(const [id,g] of Object.entries(extras)){
  const s=g.init(players);
  assert.throws(()=>g.move(s,other,'0'),undefined,id);
  assert.throws(()=>g.move(s,players[1],'0'),undefined,id);
  assert.throws(()=>g.move(s,players[0],'invalid'),undefined,id);
  assert.equal(JSON.parse(JSON.stringify(g.view(s,players[0]))).status,'Your turn');
  assert.ok(g.view(s,other).cells?.every(c=>c.disabled) ?? !g.view(s,other).input);
 }
});

test('Sea Battle hides untouched fleet placements, alternates turns and ends on the fifth hit',()=>{
 const g=extras['sea-battle'];
 let s=g.init(players);
 assert.ok(s.fleets.every(f=>new Set(f).size===5&&f.every(i=>i>=0&&i<25)));
 const first=g.view(s,players[0]);
 const changed={...s,fleets:[s.fleets[0],s.fleets[1].map(i=>(i+1)%25)]};
 assert.deepEqual(first,g.view(changed,players[0]));
 const misses=Array.from({length:25},(_,i)=>i).filter(i=>!s.fleets[0].includes(i));
 for(let i=0;i<5;i++){
  s=g.move(s,players[0],'sea:'+s.fleets[1][i]);
  assert.equal(g.view(s,players[0]).cells.filter(c=>c.label==='✦').length,i+1);
  if(i<4){
   s=g.move(s,players[1],'sea:'+misses[i]);
   assert.throws(()=>g.move(s,players[0],'sea:'+s.fleets[1][i]),/already/);
  }
 }
 assert.equal(s.complete,true);
 assert.equal(g.view(s,players[0]).status,'You win!');
 assert.ok(g.view(s,players[1]).cells.every(c=>c.disabled));
});

test('Lights Out starts solvable and two players complete the same board',()=>{
 const g=extras['lights-out-coop'],start=g.init(players);
 const masks=Array.from({length:16},(_,i)=>g.move({...start,board:0},players[0],'light:'+i).board);
 const lookup=new Map([[0,[]]]);
 for(let i=0;i<16;i++) for(const [mask,moves] of [...lookup]) {
  if(!lookup.has(mask^masks[i])) lookup.set(mask^masks[i],[...moves,i]);
 }
 assert.notEqual(start.board,0);
 const solution=lookup.get(start.board);
 assert.ok(solution?.length);
 const end=solution.reduce((s,i)=>g.move(s,players[s.turn],'light:'+i),start);
 assert.equal(end.board,0);
 assert.equal(g.view(end,players[1]).status,'You solved it together!');
 assert.throws(()=>g.move(end,players[end.turn],'light:0'));
});

test('Number Hunt hides the answer, tightens the shared bounds, and declares the winner',()=>{
 const g=extras['number-hunt'];
 let s={...g.init(players),answer:62};
 assert.deepEqual(g.view(s,players[0]),g.view({...s,answer:94},players[0]));
 s=g.move(s,players[0],'25');
 assert.equal(s.low,26);
 s=g.move(s,players[1],'80');
 assert.equal(s.high,79);
 assert.throws(()=>g.move(s,players[0],'80'),/range/);
 assert.equal(g.view(s,players[1]).input,undefined);
 s=g.move(s,players[0],'62');
 assert.equal(g.view(s,players[0]).status,'You win!');
 assert.equal(g.view(s,players[1]).detail,'The answer was 62.');
});

test('Territory Tiles clones on one step, jumps on two, flips neighbors and scores a finish',()=>{
 const g=extras['territory-tiles'],fresh=g.init(players);
 let s=g.move(fresh,players[0],'pick:0');
 assert.throws(()=>g.move(s,players[0],'land:11'),/empty square/);
 s=g.move(s,players[0],'land:1');
 assert.equal(s.board[0],0);
 assert.equal(s.board[1],0);
 assert.equal(s.turn,1);
 s=g.move(g.move(s,players[1],'pick:3'),players[1],'land:5');
 assert.equal(s.board[3],null);
 assert.equal(s.board[5],1);
 assert.equal(s.board[0],1);
 assert.equal(s.board[1],1);
 const board=Array(16).fill(0);board[0]=null;board[5]=1;
 s=g.move({...fresh,board,selected:1},players[0],'land:0');
 assert.equal(s.complete,true);
 assert.equal(s.winner,0);
 assert.equal(s.board[5],0);
});
