import test from 'node:test';
import assert from 'node:assert/strict';
import {duels} from '../worker/games/duels.mjs';

const players = ['m1','m2'];
test('Dice Duel requires turns, banks points, and ends at 30', () => {
  const g = duels['dice-duel'];
  let s = g.init(players);
  assert.throws(() => g.move(s,'m2','roll'), /Wait/);
  assert.throws(() => g.move(s,'m1','bank'), /bank/);
  s = g.move(s,'m1','roll');
  assert.ok(s.pot <= 6 && (s.pot >= 2 || s.turn === 1));
  s = {...g.init(players),pot: 3,scores: [27,8]};
  const next = g.move(s,'m1','bank');
  assert.deepEqual(s.scores,[27,8]);
  assert.deepEqual(next.scores,[30,8]);
  assert.equal(g.view(next,'m2').complete,true);
  assert.throws(() => g.move(next,'m1','roll'), /not available/);
});
test('Odds & Evens hides partner choice until both lock, toggles roles and scores three rounds', () => {
  const g = duels['odds-and-evens'];
  let s = g.init(players);
  assert.throws(() => g.move(s,'outsider','1'), /not available/);
  s = g.move(s,'m1','5');
  assert.notDeepEqual(g.view(s,'m1'),g.view(s,'m2'));
  assert.deepEqual(g.view(s,'m2'),g.view(g.move(g.init(players),'m1','2'),'m2'));
  assert.throws(() => g.move(s,'m1','3'), /locked/);
  s = g.move(s,'m2','2');
  assert.match(g.view(s,'m2').highlight,/5 \+ 2 = 7/);
  for(const value of ['1','2']){
    s = g.move(s,'m2',value);
    s = g.move(s,'m1','1');
  }
  assert.deepEqual(s.scores,[3,0]);
  assert.equal(g.view(s,'m1').status,'You win!');
});
test('Coin Call keeps the selected face secret until call, then rotates roles and scores', () => {
  const g = duels['coin-call'];
  let s = g.init(players);
  assert.throws(() => g.move(s,'m2','heads'), /Wait/);
  const starts = ['heads','tails'].map(side => g.move(s,'m1',side));
  assert.deepEqual(g.view(starts[0],'m2'),g.view(starts[1],'m2'));
  s = g.move(starts[0],'m2','heads');
  assert.equal(s.hider,1);
  assert.match(g.view(s,'m1').highlight,/heads called, heads revealed/);
  for(let i=0;i<3;i++){
    const hider = players[s.hider], caller = players[1-s.hider];
    s = g.move(s,hider,'tails');
    s = g.move(s,caller,hider==='m2'?'heads':'tails');
  }
  assert.deepEqual(s.scores,[0,4]);
  assert.equal(g.view(s,'m1').complete,true);
});
test('Codebreaker projects only guesses and clues and determines fewest guesses', () => {
  const g = duels.codebreaker;
  const s = g.init(players);
  assert.throws(() => g.move(s,'m1','111'),/different digits/);
  const hidden = g.move(s,'m1','123');
  assert.deepEqual(g.view(hidden,'m2'),g.view(g.move(s,'m1','987'),'m2'));
  assert.throws(() => g.move(hidden,'m1','456'),/Wait/);
  let final = g.move(hidden,'m2','456');
  final = g.move(final,'m1','654');
  assert.match(g.view(final,'m1').detail,/654: 1 exact, 2 misplaced/);
  assert.doesNotMatch(g.view(final,'m2').detail,/654/);
  final = g.move(final,'m1','456');
  assert.throws(() => g.move(final,'m1','234'),/finished/);
  final = g.move(final,'m2','123');
  assert.equal(g.view(final,'m1').status,'The other player wins.');
});
