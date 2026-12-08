const extraList = n => Array.from({length:n}, (_,i) => i);
const extraRand = n => {
  const draw = new Uint32Array(1);
  const cutoff = Math.floor(2**32 / n) * n;
  do { crypto.getRandomValues(draw); } while (draw[0] >= cutoff);
  return draw[0] % n;
};
const extraIndex = (s,p) => s.players.indexOf(p);
function extraTurn(s,p) {
  const i = extraIndex(s,p);
  if (i < 0 || s.complete || s.turn !== i) throw new Error('This move is not available.');
  return i;
}
const extraParse = (input,prefix,limit) => {
  if (typeof input !== 'string' || !input.startsWith(prefix) || !/^(0|[1-9]\d{0,2})$/.test(input.slice(prefix.length)))
    throw new Error('Choose a valid move.');
  const value = Number(input.slice(prefix.length));
  if (value >= limit) throw new Error('Choose a valid move.');
  return value;
};
const extraStatus = (s,i) => s.complete
  ? s.winner === null ? 'It’s a draw.' : s.winner === i ? 'You win!' : i < 0 ? `Player ${s.winner+1} wins!` : 'The other player wins.'
  : i === s.turn ? 'Your turn' : i < 0 ? `Player ${s.turn+1}’s turn` : 'Waiting for the other player';
const extraCell = (label,ariaLabel,tone,value,enabled) => ({label,ariaLabel,tone,value,disabled:!enabled});
const extraCoord = (i,n) => String.fromCharCode(65+i%n)+(Math.floor(i/n)+1);

function extraFleet() {
  let fleet = [];
  for (const length of [3,2]) {
    const candidates = [];
    for (const i of extraList(25)) {
      const row = Math.floor(i/5), col = i%5;
      if (col+length<=5) candidates.push(extraList(length).map(k=>i+k));
      if (row+length<=5) candidates.push(extraList(length).map(k=>i+k*5));
    }
    const options = candidates.filter(p => p.every(i => !fleet.includes(i)));
    fleet = [...fleet,...options[extraRand(options.length)]];
  }
  return fleet;
}
const extraSea = {
  title:'Sea Battle',category:'Board & Strategy',icon:'⚓',
  description:'Take turns scouting a 5×5 grid. Find all five spaces of your partner’s hidden fleet first.',
  init(players) { return {players:[...players],fleets:[extraFleet(),extraFleet()],shots:[[],[]],turn:0,complete:false,winner:null,last:null}; },
  move(s,p,input) {
    const i=extraTurn(s,p), at=extraParse(input,'sea:',25);
    if(s.shots[i].some(x=>x.at===at)) throw new Error('You already tried that square.');
    const hit=s.fleets[1-i].includes(at), shots=[...s.shots];
    shots[i]=[...shots[i],{at,hit}];
    const complete=shots[i].filter(x=>x.hit).length===5;
    return {...s,shots,complete,winner:complete?i:null,turn:complete?i:1-i,last:{by:i,at,hit}};
  },
  view(s,p) {
    const i=extraIndex(s,p);
    const own=i<0?[]:s.shots[i], hits=own.filter(x=>x.hit).length;
    const incoming=i<0?0:s.shots[1-i].filter(x=>x.hit).length;
    const cells=extraList(25).map(at => {
      const shot=own.find(x=>x.at===at), coord=extraCoord(at,5);
      return extraCell(shot ? shot.hit ? '✦' : '·' : coord,coord+(shot ? shot.hit ? ', hit' : ', miss' : ', untried'),
        shot?.hit?'matched':'', 'sea:'+at, i>=0&&s.turn===i&&!s.complete&&!shot);
    });
    return {status:extraStatus(s,i),detail:i<0?'Fleet positions stay hidden.':`Opponent fleet found: ${hits}/5 · Your fleet remaining: ${5-incoming}/5`,
      highlight:s.last?`${s.last.by===i?'Your shot':'Last shot'} at ${extraCoord(s.last.at,5)}: ${s.last.hit?'hit':'miss'}.`:'',
      cells,columns:5,complete:s.complete};
  }
};

function extraLightMask(at) {
  const row=Math.floor(at/4), col=at%4;
  return [[0,0],[-1,0],[1,0],[0,-1],[0,1]].reduce((mask,[dr,dc])=>{
    const r=row+dr,c=col+dc;
    return r>=0&&r<4&&c>=0&&c<4 ? mask | (1<<(r*4+c)) : mask;
  },0);
}
const extraLights = {
  title:'Lights Out Co-op',category:'Puzzles & Words',icon:'💡',
  description:'Work together to switch off every light. Each tap flips that tile and its neighbors.',
  init(players) {
    const tiles=extraList(16);
    let board=0;
    for(let i=0;i<5;i++) board^=extraLightMask(tiles.splice(extraRand(tiles.length),1)[0]);
    return {players:[...players],board:board||extraLightMask(5),moves:0,turn:0,complete:false,winner:null};
  },
  move(s,p,input) {
    const i=extraTurn(s,p),at=extraParse(input,'light:',16),board=s.board^extraLightMask(at);
    return {...s,board,moves:s.moves+1,turn:1-i,complete:board===0};
  },
  view(s,p) {
    const i=extraIndex(s,p);
    const cells=extraList(16).map(at=>{
      const on=Boolean(s.board&(1<<at));
      return extraCell(on?'●':'○',extraCoord(at,4)+(on?', on':', off'),on?'active':'','light:'+at,i>=0&&i===s.turn&&!s.complete);
    });
    return {status:s.complete?'You solved it together!':extraStatus(s,i),detail:`${cells.filter(c=>c.tone==='active').length} lights on · ${s.moves} moves`,cells,columns:4,complete:s.complete};
  }
};

const extraNumbers = {
  title:'Number Hunt',category:'Quick Duels',icon:'🔎',
  description:'Share higher-or-lower clues as you take turns guessing. Find the hidden number before your partner.',
  init(players) {return {players:[...players],answer:1+extraRand(100),low:1,high:100,turn:0,complete:false,winner:null,last:null};},
  move(s,p,input) {
    const i=extraTurn(s,p), guess=extraParse(input,'',101);
    if(guess<s.low||guess>s.high) throw new Error('Guess within the current range.');
    if(guess===s.answer) return {...s,complete:true,winner:i,last:{guess,clue:'Correct'}};
    const high=guess>s.answer;
    return {...s,low:high?s.low:guess+1,high:high?guess-1:s.high,turn:1-i,last:{guess,clue:high?'Lower':'Higher'}};
  },
  view(s,p) {
    const i=extraIndex(s,p);
    return {status:extraStatus(s,i),detail:s.complete?`The answer was ${s.last.guess}.`:`Possible numbers: ${s.low}–${s.high}`,
      highlight:s.last?`${s.last.guess}: ${s.last.clue}.`:'',complete:s.complete,
      ...(i===s.turn&&!s.complete?{input:{label:'Guess a whole number',maxLength:3}}:{})};
  }
};

const extraGap=(a,b)=>Math.max(Math.abs(a%4-b%4),Math.abs(Math.floor(a/4)-Math.floor(b/4)));
const extraCan=(board,from)=>board.some((x,k)=>x===null&&extraGap(from,k)<=2);
const extraHas=(board,who)=>board.some((x,k)=>x===who&&extraCan(board,k));
const extraTerritory = {
  title:'Territory Tiles',category:'Board & Strategy',icon:'◆',
  description:'Copy a piece one square or jump two. Flip neighboring pieces. Most tiles after 60 moves or when play ends wins.',
  init(players) {return {players:[...players],board:extraList(16).map(i=>i===0||i===15?0:i===3||i===12?1:null),selected:null,turn:0,moves:0,complete:false,winner:null};},
  move(s,p,input) {
    const i=extraTurn(s,p);
    if(typeof input==='string'&&input.startsWith('pick:')){
      const from=extraParse(input,'pick:',16);
      if(s.board[from]!==i||!extraCan(s.board,from)) throw new Error('Choose a movable piece of your own.');
      return {...s,selected:from};
    }
    const to=extraParse(input,'land:',16), from=s.selected;
    if(from===null||s.board[to]!==null||extraGap(from,to)>2) throw new Error('Choose an empty square one or two steps away.');
    const board=[...s.board],moves=s.moves+1;
    if(extraGap(from,to)===2) board[from]=null;
    board[to]=i;
    for(const k of extraList(16)) if(board[k]===1-i&&extraGap(to,k)===1) board[k]=i;
    const otherMoves=extraHas(board,1-i), ownMoves=extraHas(board,i);
    const a=board.filter(x=>x===0).length,b=board.filter(x=>x===1).length;
    const complete=!(a&&b)||!(otherMoves||ownMoves)||moves>=60;
    return {...s,board,selected:null,turn:otherMoves?1-i:i,moves,complete,winner:complete&&a!==b?Number(b>a):null};
  },
  view(s,p) {
    const i=extraIndex(s,p), active=i===s.turn&&!s.complete;
    const cells=s.board.map((tile,k) => {
      const mine=tile!==null&&tile===i, canPick=active&&mine&&extraCan(s.board,k), canLand=active&&tile===null&&s.selected!==null&&extraGap(s.selected,k)<=2;
      return extraCell(tile===0?'●':tile===1?'◆':canLand?'＋':'·',extraCoord(k,4)+', '+(tile===null?canLand?'valid destination':'empty':(tile===0?'circle':'diamond')+(k===s.selected?', selected':'')),
        k===s.selected?'selected':tile===0?'p1':tile===1?'p2':canLand?'legal':'',mine?'pick:'+k:'land:'+k,canPick||canLand);
    });
    return {status:extraStatus(s,i),detail:`● ${s.board.filter(x=>x===0).length} · ◆ ${s.board.filter(x=>x===1).length}`,
      highlight:s.complete?'':active?(s.selected===null?'Select one of your pieces.':'Choose a marked square to move.'):'',
      cells,columns:4,complete:s.complete};
  }
};

export const extras = Object.freeze({'sea-battle':extraSea,'lights-out-coop':extraLights,'number-hunt':extraNumbers,'territory-tiles':extraTerritory});
