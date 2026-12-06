import { test } from 'node:test';
import assert from 'node:assert/strict';
import { board } from '../worker/games/board.mjs';

const P=['a','b'];
const play=(g,s,i)=>g.move(s,P[s.turn],String(i));
const simulate=(g,limit=300)=>{
  let s=g.init(P), count=0;
  while(s.winner===null && count++<limit){
    const v=g.view(s,P[s.turn]);
    const options=[...(v.cells??[]),...(v.choices??[])].filter(x=>!x.disabled&&typeof x.value==='string');
    assert.ok(options.length,'nonfinal state must have a move');
    const meaningful=options.filter(x=>x.tone!=='selected');
    const ix=s.selected!=null?Math.max(0,meaningful.findIndex(x=>x.tone==='legal')):count%meaningful.length;
    s=play(g,s,meaningful[ix].value);
  }
  assert.notEqual(s.winner,null);
};

test('all eight board games reject spectators and invalid inputs and render JSON-safe views',()=>{
  assert.equal(Object.keys(board).length,8);
  for(const [id,g] of Object.entries(board)){
    const s=g.init(P);
    const json=JSON.stringify(s);
    assert.deepEqual(JSON.parse(json),s,id);
    assert.throws(()=>g.move(s,'b','0'),/turn/i,id);
    assert.throws(()=>g.move(s,'stranger','0'),/turn/i,id);
    assert.throws(()=>g.move(s,'a','garbage'),undefined,id);
    const v=g.view(s,'b');
    assert.ok([...v.cells??[],...v.choices??[]].every(x=>x.disabled),id);
    assert.equal(JSON.stringify(s),json,id);
  }
});
test('Connect Four applies gravity and crowns vertical winner',()=>{
  const g=board['connect-four'];let s=g.init(P);
  for(const c of [0,1,0,1,0,1,0])s=play(g,s,c);
  assert.equal(s.winner,0);
  assert.deepEqual([35,28,21,14].map(i=>s.board[i]),[0,0,0,0]);
  assert.match(g.view(s,'a').status,/win/i);
  assert.throws(()=>g.move(s,'b','2'),/over/i);
});
test('Gomoku crowns a diagonal of five and rejects occupied squares',()=>{
  const g=board.gomoku;let s=g.init(P);
  s=play(g,s,0);
  assert.throws(()=>play(g,s,0),/taken/);
  for(const c of [2,10,3,20,4,30,5,40])s=play(g,s,c);
  assert.equal(s.winner,0);
});
test('Reversi requires legal flips and reaches end of game',()=>{
  const g=board.reversi;let s=g.init(P);
  assert.throws(()=>play(g,s,0),/flip/);
  s=play(g,s,19);
  assert.equal(s.board[27],0);
  assert.equal(s.board.filter(v=>v===0).length,4);
  simulate(g);
});
test('Dots & Boxes awards an extra turn for a closed box',()=>{
  const g=board['dots-and-boxes'];let s=g.init(P);
  for(const c of [1,7,9,15])s=play(g,s,c);
  assert.equal(s.board[8],1);
  assert.equal(s.turn,1);
  assert.throws(()=>play(g,s,15),/unused/);
  simulate(g);
});
test('Hex wins via the proper diagonal adjacency and the assigned opposing edges',()=>{
  const g=board.hex;let s=g.init(P);
  for(const c of [4,0,8,1,12,2,16,3,20])s=play(g,s,c);
  assert.equal(s.winner,0);
  simulate(g);
});
test('Nim and Take 21 use their distinct last-move rules',()=>{
  const n=board.nim,t=board['take-21'];
  let s=n.init(P);
  assert.throws(()=>play(n,s,'0:4'),/enough/);
  for(const c of ['0:3','1:5','2:7'])s=play(n,s,c);
  assert.equal(s.winner,0);
  s=t.init(P);
  for(let i=0;i<7;i++)s=play(t,s,3);
  assert.equal(s.winner,1);
});
test('Mini Checkers selects then moves, jumps an opponent and crowns at far edge',()=>{
  const g=board['mini-checkers'];let s=g.init(P);
  assert.throws(()=>play(g,s,13),/first/);
  s=play(g,s,6);
  assert.equal(s.turn,0);
  s=play(g,s,13);
  assert.equal(s.turn,1);
  const custom=g.init(P);
  custom.board.fill(null);custom.board[18]=0;custom.board[25]=1;
  s=play(g,play(g,custom,18),32);
  assert.equal(s.board[25],null);
  assert.equal(s.board[32],2);
  assert.equal(s.winner,0);
});
