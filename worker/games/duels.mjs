const duelCategory = 'Quick Duels';
const duelPlayerIndex = (state, player) => state.players.indexOf(player);
const duelChoice = (label, value, disabled = false) => ({label, value, disabled});
function duelMake(players, fields) {
  return {players: [...players], ...fields};
}
function duelActive(state, player) {
  const index = duelPlayerIndex(state, player);
  if (index < 0 || state.complete) throw new Error('This move is not available.');
  return index;
}
function duelTurn(state, player, turn = state.turn) {
  if (duelActive(state, player) !== turn) throw new Error('Wait for the other player.');
}
function duelWinner(index, winner) {
  return index < 0 ? `Player ${winner + 1} wins!` : index === winner ? 'You win!' : 'The other player wins.';
}
function duelScore(state, index) {
  return index < 0
    ? `Player 1: ${state.scores[0]} · Player 2: ${state.scores[1]}`
    : `You: ${state.scores[index]} · Partner: ${state.scores[1 - index]}`;
}
function duelRoll() {
  const bits = new Uint32Array(1);
  // Reject the two excess uint32 values for an unbiased six-sided roll.
  do { crypto.getRandomValues(bits); } while (bits[0] >= 4294967292);
  return bits[0] % 6 + 1;
}

const duelDice = {
  title: 'Dice Duel', category: duelCategory, icon: '🎲',
  description: 'Roll to build your turn score, or bank it. Roll a 1 and you lose the turn points. First to 30 wins.',
  init(players) {
    return duelMake(players, {scores: [0, 0], turn: 0, pot: 0, last: null, complete: false});
  },
  move(state, player, input) {
    duelTurn(state, player);
    const next = {...state};
    if (input === 'roll') {
      const die = duelRoll();
      next.last = die === 1 ? 'Rolled 1: turn points lost.' : `Rolled ${die}.`;
      next.pot = die === 1 ? 0 : state.pot + die;
      if (die === 1) next.turn = 1 - state.turn;
    } else if (input === 'bank' && state.pot > 0) {
      next.scores = [...state.scores];
      next.scores[state.turn] += state.pot;
      next.complete = next.scores[state.turn] >= 30;
      next.last = `Banked ${state.pot} points.`;
      next.pot = 0;
      if (!next.complete) next.turn = 1 - state.turn;
    } else throw new Error('Choose Roll or bank the points from this turn.');
    return next;
  },
  view(state, player) {
    const index = duelPlayerIndex(state, player), active = index === state.turn;
    return {
      status: state.complete ? duelWinner(index, state.turn) : active ? 'Your turn' : index < 0 ? `Player ${state.turn + 1}’s turn` : 'Waiting for the other player',
      detail: duelScore(state,index),
      highlight: [`Points at risk: ${state.pot}`,state.last].filter(Boolean).join(' · '),
      ...(state.complete ? {} : {choices: [duelChoice('Roll', 'roll', !active), duelChoice('Bank points', 'bank', !active || !state.pot)]}),
      complete: state.complete
    };
  }
};

const duelOdd = {
  title: 'Odds & Evens', category: duelCategory, icon: '✋',
  description: 'Secretly pick 1–5 fingers. The sum decides whether Odds or Evens wins. Roles swap each round; first to 3 wins.',
  init(players) {
    return duelMake(players, {scores: [0, 0], picks: [null, null], odd: 0, round: 1, last: null, complete: false});
  },
  move(state, player, input) {
    const index = duelActive(state, player);
    if (!/^[1-5]$/.test(input)) throw new Error('Pick a number from 1 to 5.');
    if (state.picks[index] !== null) throw new Error('Your pick is locked for this round.');
    const picks = [...state.picks];
    picks[index] = Number(input);
    if (picks.includes(null)) return {...state, picks};
    const sum = picks[0] + picks[1], won = sum % 2 ? state.odd : 1 - state.odd;
    const scores = [...state.scores];
    scores[won]++;
    const complete = scores[won] >= 3;
    return {...state, picks: [null, null], scores, odd: complete ? state.odd : 1 - state.odd, round: state.round + Number(!complete),
      last: {picks, sum, won}, complete};
  },
  view(state, player) {
    const index = duelPlayerIndex(state, player), canPick = index >= 0 && state.picks[index] === null;
    const status = state.complete ? duelWinner(index,state.last.won)
      : index < 0 ? `Round ${state.round}`
      : `Round ${state.round} · You’re ${index === state.odd ? 'Odds' : 'Evens'}${canPick ? '. Pick 1–5.' : `. You picked ${state.picks[index]}. Waiting for the other player.`}`;
    return {status, detail: duelScore(state,index),
      ...(state.last ? {highlight: `Last round: ${state.last.picks.join(' + ')} = ${state.last.sum} (${state.last.sum % 2 ? 'odd' : 'even'}).`} : {}),
      ...(state.complete ? {} : {choices: [1,2,3,4,5].map(n => duelChoice(String(n),String(n),!canPick))}),
      complete: state.complete};
  }
};
const duelCoin = {
  title: 'Coin Call', category: duelCategory, icon: '🪙',
  description: 'One player hides a coin side, the other calls it. Match earns the caller a point; a miss earns the hider one. First to 4 wins.',
  init(players) {
    return duelMake(players, {scores: [0,0], hider: 0, hidden: null, round: 1, last: null, complete: false});
  },
  move(state, player, input) {
    const index = duelActive(state, player);
    if (input !== 'heads' && input !== 'tails') throw new Error('Choose heads or tails.');
    if (index === state.hider) {
      if (state.hidden !== null) throw new Error('Your hidden side is locked.');
      return {...state, hidden: input};
    }
    if (state.hidden === null) throw new Error('Wait until the other player hides a coin side.');
    const won = input === state.hidden ? index : state.hider;
    const scores = [...state.scores];
    scores[won]++;
    const complete = scores[won] >= 4;
    return {...state, scores, hidden: null, hider: complete ? state.hider : index, round: state.round + Number(!complete),
      last: {shown: state.hidden, called: input, won}, complete};
  },
  view(state, player) {
    const index = duelPlayerIndex(state, player), isHider = index === state.hider;
    const canChoose = index >= 0 && (isHider ? state.hidden === null : state.hidden !== null);
    return {
      status: state.complete ? duelWinner(index,state.last.won)
        : index < 0 ? `Round ${state.round} · ${state.hidden ? 'Waiting for the call' : 'Waiting for the coin'}`
        : `Round ${state.round} · ${isHider ? state.hidden ? 'Side hidden. Waiting for their call.' : 'Hide a coin side.' : state.hidden ? 'Call their coin side.' : 'Waiting for them to hide a side.'}`,
      detail: duelScore(state,index),
      ...(state.last ? {highlight: `Last round: ${state.last.called} called, ${state.last.shown} revealed.`} : {}),
      ...(state.complete ? {} : {choices: ['heads','tails'].map(side => duelChoice(side === 'heads' ? 'Heads' : 'Tails',side,!canChoose))}),
      complete: state.complete
    };
  }
};
const duelCode = {
  title: 'Codebreaker', category: duelCategory, icon: '🔐',
  description: 'Set a secret three-digit code. Find your partner’s code in six guesses with exact and misplaced clues. Fewest guesses wins.',
  init(players) {
    return duelMake(players, {codes: [null,null], histories: [[],[]], results: [null,null], complete: false});
  },
  move(state, player, input) {
    const index = duelActive(state, player);
    if (!/^[0-9]{3}$/.test(input) || new Set(input).size !== 3) throw new Error('Enter three different digits (0–9).');
    if (state.codes[index] === null) {
      const codes = [...state.codes];
      codes[index] = input;
      return {...state, codes};
    }
    if (state.codes[1 - index] === null) throw new Error('Wait for the other player to set a code.');
    if (state.results[index] !== null) throw new Error('You’ve finished your guesses.');
    const target = state.codes[1-index];
    const exact = Array.from(input).filter((digit,i) => digit === target[i]).length;
    const misplaced = Array.from(input).filter(digit => target.includes(digit)).length - exact;
    const histories = [...state.histories];
    histories[index] = [...histories[index], {guess: input,exact,misplaced}];
    const results = [...state.results], attempts = histories[index].length;
    if (exact === 3) results[index] = attempts;
    else if (attempts >= 6) results[index] = 7;
    return {...state, histories, results, complete: !results.includes(null)};
  },
  view(state, player) {
    const index = duelPlayerIndex(state, player);
    const winner = state.results[0] === state.results[1] ? -1 : state.results[0] < state.results[1] ? 0 : 1;
    const status = state.complete ? winner === -1 ? 'It’s a draw.' : duelWinner(index,winner)
      : index < 0 ? 'Players are cracking their codes.'
      : state.codes[index] === null ? 'Set your secret code.'
      : state.codes[1-index] === null ? 'Code locked. Waiting for the other player.'
      : state.results[index] !== null ? state.results[index] === 7 ? 'No guesses left. Waiting for the other player.' : 'You cracked it! Waiting for the other player.'
      : `Guess ${state.histories[index].length + 1} of 6`;
    const history = index < 0 ? [] : state.histories[index];
    return {status,
      detail: history.length
        ? history.map(row => `${row.guess}: ${row.exact} exact, ${row.misplaced} misplaced`).join(' · ')
        : 'Use three different digits. Exact = right digit and place; misplaced = right digit, wrong place.',
      ...(index >= 0 && !state.complete && state.results[index] === null && (state.codes[index] === null || state.codes[1-index] !== null)
        ? {input: {label: state.codes[index] === null ? 'Set three-digit code' : 'Enter a three-digit guess', maxLength: 3}} : {}),
      ...(state.complete ? {highlight: state.results.map((n,i) => `${index === i ? 'You' : index < 0 ? 'Player ' + (i + 1) : 'Partner'}: ${n === 7 ? 'not cracked' : n + ' guesses'}`).join(' · ')} : {}),
      complete: state.complete};
  }
};

export const duels = {
  'dice-duel': duelDice,
  'odds-and-evens': duelOdd,
  'coin-call': duelCoin,
  codebreaker: duelCode
};
