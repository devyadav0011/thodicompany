import test from 'node:test';
import assert from 'node:assert/strict';
import {puzzles} from '../worker/games/puzzles.mjs';

const players=['one','two'];
test('all puzzle games serialize and reject outsiders and out-of-turn moves',()=>{
  const entries=Object.entries(puzzles);
  assert.equal(entries.length,6);
  for(const [id,g] of entries){
    const s=JSON.parse(JSON.stringify(g.init(players)));
    assert.equal(g.category,'Puzzles & Words');
    assert.equal(g.view(s,'one').complete,false,id);
    assert.throws(()=>g.move(s,'outsider','0'),/only the two players/i,id);
    assert.throws(()=>g.move(s,'two','0'),/turn/i,id);
  }
});
test('Memory Pairs keeps cards secret, passes on misses and scores actual pairs',()=>{
  const g=puzzles['memory-pairs'];let s=g.init(players);
  assert.ok(g.view(s,'one').cells.every(c=>c.label==='?'));
  const a=s.deck.findIndex(card=>card!==s.deck[0]);
  s=g.move(s,'one','0');
  assert.equal(g.view(s,'two').cells[0].label,s.deck[0]);
  assert.throws(()=>g.move(s,'one','0'),/face-down/);
  s=g.move(s,'one',String(a));
  assert.equal(s.turn,1);
  assert.equal(g.view(s,'one').cells[a].label,s.deck[a]);
  for(const value of new Set(s.deck)){
    const pair=s.deck.map((x,i)=>x===value?i:-1).filter(i=>i>=0);
    for(const i of pair)s=g.move(s,'two',String(i));
  }
  assert.match(g.view(s,'two').status,/you win/i);
  assert.ok(g.view(s,'one').complete);
});
test('Mini Sudoku hides unrevealed answers and can be solved by alternating players',()=>{
  const g=puzzles['mini-sudoku'];let s=g.init(players);
  assert.ok(g.view(s,'one').cells.some(c=>c.label==='·'));
  assert.ok(!Object.hasOwn(g.view(s,'one'),'solution'));
  assert.throws(()=>g.move(s,'one','num:3'),/empty square first/);
  const countSolutions=(board)=>{
    const i=board.indexOf(0);
    if(i===-1)return 1;
    const row=j=>Math.floor(j/4), col=j=>j%4;
    const block=j=>Math.floor(row(j)/2)*2+Math.floor(col(j)/2);
    const forbidden=board.filter((_,j)=>row(j)===row(i)||col(j)===col(i)||block(j)===block(i));
    return [1,2,3,4].filter(n=>!forbidden.includes(n)).reduce((total,n)=>{
      const copy=[...board];copy[i]=n;return total+countSolutions(copy);
    },0);
  };
  assert.equal(countSolutions(s.board),1,'Sudoku must have exactly one solution');
  for(const i of s.board.keys()){
    if(s.board[i])continue;
    const p=players[s.turn];
    s=g.move(s,p,`cell:${i}`);
    assert.deepEqual(g.view(s,p).choices.map(c=>c.label),['1','2','3','4']);
    s=g.move(s,p,`num:${s.solution[i]}`);
  }
  assert.ok(g.view(s,'two').complete);
  assert.match(g.view(s,'one').status,/solved it together/);
});
test('Word Scramble alternates text turns, and clue letters match the answer',()=>{
  const g=puzzles['word-scramble'];
  for(const index of Array(10).keys()){
    let s={...g.init(players),order:[index]};
    const clue=g.view(s,'one').highlight;
    assert.equal(g.view(s,'two').input,undefined);
    assert.throws(()=>g.move(s,'one',' '),/type a word/i);
    s=g.move(s,'one','definitely wrong');
    const revealed=s.note.match(/was (\w+)/)[1];
    assert.deepEqual([...clue.toLowerCase()].sort(),[...revealed].sort(),revealed);
  }
});
test('Emoji Decode and Trivia accept only real options and finish their full rounds',()=>{
  for(const id of ['emoji-decode','trivia-duel']){
    const g=puzzles[id];let s=g.init(players);
    for(let i=0;i<s.order.length;i++){
      const p=players[s.turn], other=players[1-s.turn];
      assert.equal(g.view(s,p).choices.length,4);
      assert.ok(g.view(s,other).choices.every(c=>c.disabled));
      assert.throws(()=>g.move(s,p,'99'),/available options/);
      s=g.move(s,p,'0');
    }
    assert.ok(g.view(s,'one').complete,id);
    assert.equal(g.view(s,'two').highlight,undefined,id);
  }
});
test('Riddle Relay passes the same riddle once, then reveals and advances',()=>{
  const g=puzzles['riddle-relay'];let s={...g.init(players),order:[0,1]};
  const prompt=g.view(s,'one').highlight;
  assert.ok(!JSON.stringify(g.view(s,'one')).includes('towel'));
  s=g.move(s,'one','not it');
  assert.equal(s.turn,1);
  assert.equal(g.view(s,'two').highlight,prompt);
  s=g.move(s,'two','still not it');
  assert.match(g.view(s,'one').detail,/towel/);
  assert.notEqual(g.view(s,'one').highlight,prompt);
  s=g.move(s,'one','a bottle');
  assert.equal(s.solved,1);
  assert.ok(g.view(s,'one').complete);
});
