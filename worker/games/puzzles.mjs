const CATEGORY='Puzzles & Words';
const make=(title,icon,description,init,move,view)=>({title,category:CATEGORY,icon,description,init,move,view});
const shuffled=(items)=>{
  const copy=[...items];
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
};
const seat=(s,p)=>{
  const v=s.players.indexOf(p);
  if(v<0)throw Error('Only the two players can play this game.');
  return v;
};
const check=(s,p)=>{
  const v=seat(s,p);
  if(s.done)throw Error('This round is finished.');
  if(v!==s.turn)throw Error('Wait for your turn.');
  return v;
};
const getIndex=(value,total,prefix='')=>{
  if(typeof value!=='string'||!value.startsWith(prefix))throw Error('Pick one of the available options.');
  const part=value.slice(prefix.length);
  if(!/^(0|[1-9]\d*)$/.test(part)||Number(part)>=total)throw Error('Pick one of the available options.');
  return Number(part);
};
const turnText=(s,p)=>s.players[s.turn]===p?'Your turn':'Partner’s turn';
const standings=(s,p)=>{
  const v=seat(s,p), [a,b]=[s.points[v],s.points[1-v]];
  return `You ${a} · Partner ${b}`;
};
const endScore=(s,p)=>s.points[0]===s.points[1]?'A tie!':s.points[seat(s,p)]>s.points[1-seat(s,p)]?'You win!':'Your partner wins!';

const memory=make('Memory Pairs','🃏','Flip two cards and remember their symbols. Find more pairs than your partner.',
  players=>({players,turn:0,deck:shuffled(['☕','🍓','🪴','🦉','⭐','🎈'].flatMap(x=>[x,x])),taken:Array(12).fill(false),open:[],points:[0,0],done:false}),
  (s,p,val)=>{
    const v=check(s,p);
    const i=getIndex(val,12), open=s.open.length===2?[]:s.open;
    if(s.taken[i]||open.includes(i))throw Error('Pick a face-down card.');
    if(open.length===0)return {...s,open:[i]};
    const a=open[0], points=[...s.points], taken=[...s.taken];
    if(s.deck[a]===s.deck[i]){
      points[v]++;taken[a]=taken[i]=true;
      return {...s,taken,points,open:[],done:taken.every(Boolean)};
    }
    return {...s,open:[a,i],turn:1-v};
  },
  (s,p)=>({
    status:s.done?endScore(s,p):turnText(s,p),
    detail:standings(s,p)+(s.open.length===2?' · No match. Pick a card to continue.':''),
    complete:s.done,columns:4,
    cells:s.deck.map((symbol,i)=>{
      const show=s.taken[i]||s.open.includes(i);
      return {label:show?symbol:'?',value:String(i),disabled:s.done||s.players[s.turn]!==p||s.taken[i]||(s.open.length===1&&show),tone:s.taken[i]?'success':show?'accent':undefined};
    })
  })
);

const BASIC=[1,2,3,4,3,4,1,2,2,1,4,3,4,3,2,1];
const sudoku=make('Mini Sudoku','🔢','Solve a 4×4 Sudoku together. Use 1–4 once per row, column and 2×2 box.',
  players=>{
    const permutation=shuffled([1,2,3,4]), solution=BASIC.map(n=>permutation[n-1]);
    const holes=[[1,3,4,6,9,11,12,14],[0,2,5,7,8,10,13,15]][Math.floor(Math.random()*2)];
    return {players,turn:0,solution,board:solution.map((n,i)=>holes.includes(i)?0:n),selected:-1,strikes:0,done:false,note:''};
  },
  (s,p,val)=>{
    const v=check(s,p);
    if(val.startsWith('cell:')){
      const i=getIndex(val,16,'cell:');
      if(s.board[i])throw Error('Choose an empty square.');
      return {...s,selected:i,note:''};
    }
    const n=getIndex(val,5,'num:');
    if(!n||s.selected<0||s.board[s.selected])throw Error('Choose an empty square first.');
    if(n!==s.solution[s.selected]){
      const strikes=s.strikes+1;
      return {...s,turn:1-v,selected:-1,strikes,done:strikes>=3,note:'That number doesn’t fit.'};
    }
    const board=[...s.board]; board[s.selected]=n;
    return {...s,board,selected:-1,turn:1-v,done:board.every(Boolean),note:'Nice placement!'};
  },
  (s,p)=>({
    status:s.done?(s.strikes>=3?'Out of guesses. Try another round.':'You solved it together!'):turnText(s,p),
    detail:`${s.strikes}/3 mistakes · ${s.note||'Pick an empty square, then a number.'}`,
    complete:s.done,columns:4,
    cells:s.board.map((n,i)=>({label:n?String(n):s.selected===i?'□':'·',value:`cell:${i}`,disabled:!!n||s.done||s.players[s.turn]!==p,tone:s.selected===i?'accent':undefined})),
    choices:s.selected<0||s.done?[]:[1,2,3,4].map(n=>({label:String(n),value:`num:${n}`,disabled:s.players[s.turn]!==p}))
  })
);

const WORDS=[
 ['TCEPKO','pocket','A little place to keep a key'],
 ['ELMABR','marble','A small glass ball'],
 ['NDEGAR','garden','A place to grow plants'],
 ['TCEKRO','rocket','A vehicle that can reach space'],
 ['NETPAL','planet','Earth is one'],
 ['FLEKAWNOS','snowflake','A tiny ice crystal'],
 ['MRAACE','camera','Used to take pictures'],
 ['LFRYFIE','firefly','An insect that lights up at night'],
 ['LREYTAI','reality','What is actually happening'],
 ['LPZZUE','puzzle','Something you solve']
];
const EMOJI=[
 ['🌧️ + 🏹',['Rainbow','Raincoat','Thunder','Umbrella'],0],
 ['🌊 + ⭐',['Shell','Starfish','Sailboat','Mermaid'],1],
 ['🌻 + ☀️',['Sunflower','Moonlight','Buttercup','Daybreak'],0],
 ['🍯 + 🐝',['Bear','Pollen','Honeybee','Beehive'],2],
 ['🌙 + 💡',['Nightlight','Sunrise','Flashlight','Lighthouse'],0],
 ['💡 + 🏡',['Roadside','Fire station','Lighthouse','Street lamp'],2],
 ['🍿 + 🎬',['Cinema','Kitchen','Concert','Picnic'],0],
 ['🍦 + 🎂',['Ice cream cake','Milkshake','Frozen yogurt','Cheesecake'],0]
];
const TRIVIA=[
 ['Which planet is known for its prominent rings?',['Earth','Mars','Saturn','Mercury'],2],
 ['What is the largest ocean?',['Indian','Pacific','Arctic','Atlantic'],1],
 ['How many sides does a hexagon have?',['4','5','6','8'],2],
 ['Which instrument usually has 88 keys?',['Violin','Piano','Flute','Sitar'],1],
 ['What is the chemical symbol for gold?',['Ag','Au','Fe','O'],1],
 ['Which mammal can sustain powered flight?',['Bat','Penguin','Flying squirrel','Ostrich'],0],
 ['What do caterpillars become?',['Butterflies or moths','Dragonflies','Fireflies','Spiders'],0],
 ['Which number is prime?',['15','21','29','39'],2],
 ['Which part of a plant normally takes up water from the soil?',['Leaves','Flowers','Roots','Fruit'],2],
 ['How many minutes are in three quarters of an hour?',['30','40','45','75'],2]
];
const RIDDLES=[
 ['What gets wetter the more it dries?',['towel']],
 ['What has a neck but no head?',['bottle','a bottle']],
 ['What can you break without touching it?',['promise','silence']],
 ['What has a face and two hands but no arms?',['clock','watch']],
 ['What has many teeth but cannot bite?',['comb','saw','zipper']],
 ['What can travel around the world while staying in a corner?',['stamp','postage stamp']],
 ['What has one eye but cannot see?',['needle','a needle']],
 ['The more you take, the more you leave behind. What are they?',['footsteps','footprints','steps']]
];
const normalized=x=>String(x).normalize('NFKC').toLowerCase().trim().replace(/[^a-z0-9 ]/g,'').replace(/\s+/g,' ').replace(/^(an?|the) /,'');
const quizInit=(players,size,bank,extra={})=>({players,turn:0,order:shuffled([...bank.keys()]).slice(0,size),at:0,done:false,points:[0,0],note:'',...extra});
const quizRow=(s,bank)=>bank[s.order[s.at]];
const advance=(s,patch={})=>({...s,...patch,at:s.at+1,done:s.at+1>=s.order.length,turn:1-s.turn});
const startView=(s,p,prompt,detail,status=s.done?endScore(s,p):turnText(s,p))=>({status,detail,highlight:s.done?undefined:prompt,complete:s.done});
const textGuess={label:'Type your answer',maxLength:50};
const scramble=make('Word Scramble','🔤','Take turns unscrambling the letters. Score one point for each word you solve.',
  players=>quizInit(players,6,WORDS),
  (s,p,v)=>{
    const index=check(s,p),[,answer]=quizRow(s,WORDS);
    if(!normalized(v))throw Error('Type a word.');
    const right=normalized(v)===answer,points=[...s.points];
    if(right)points[index]++;
    return advance(s,{points,note:right?'Correct!':`The word was ${answer}.`});
  },
  (s,p)=>{
    const [prompt,,hint]=quizRow(s,WORDS)||[];
    return {...startView(s,p,prompt,[standings(s,p),s.note,hint].filter(Boolean).join(' · ')),input:!s.done&&s.players[s.turn]===p?textGuess:undefined};
  }
);
const quickChoice=make('Emoji Decode','🧩','Decode emoji clues as a team. Can you solve at least five of six together?',
  players=>quizInit(players,6,EMOJI,{solved:0}),
  (s,p,v)=>{
    check(s,p);const [,options,answer]=quizRow(s,EMOJI),correct=getIndex(v,options.length)===answer;
    return advance(s,{solved:s.solved+Number(correct),note:correct?'Got it!':`That clue meant ${options[answer]}.`});
  },
  (s,p)=>{
    const [prompt,options]=quizRow(s,EMOJI)||[];
    return {...startView(s,p,prompt,[`Team score: ${s.solved}/${s.order.length}`,s.note].filter(Boolean).join(' · '),s.done?s.solved>=5?'You cracked the emoji round!':'Try again for five or more.':turnText(s,p)),choices:options?.map((label,i)=>({label,value:String(i),disabled:s.players[s.turn]!==p}))};
  }
);
const trivia=make('Trivia Duel','🎓','Alternate multiple-choice questions. Most correct answers wins.',
  players=>quizInit(players,8,TRIVIA),
  (s,p,v)=>{
    const player=check(s,p),[,options,answer]=quizRow(s,TRIVIA),right=getIndex(v,options.length)===answer,points=[...s.points];
    if(right)points[player]++;
    return advance(s,{points,note:right?'Correct!':`The answer was ${options[answer]}.`});
  },
  (s,p)=>{
    const [prompt,options]=quizRow(s,TRIVIA)||[];
    return {...startView(s,p,prompt,[standings(s,p),s.note].filter(Boolean).join(' · ')),choices:options?.map((label,i)=>({label,value:String(i),disabled:s.players[s.turn]!==p}))};
  }
);
const riddles=make('Riddle Relay','🔍','Try a riddle, then pass to your partner if you miss. Work together to solve four.',
  players=>quizInit(players,4,RIDDLES,{attempt:0,solved:0}),
  (s,p,v)=>{
    check(s,p);const [,answers]=quizRow(s,RIDDLES),guess=normalized(v);
    if(!guess)throw Error('Type an answer.');
    if(answers.some(answer=>normalized(answer)===guess))return advance(s,{attempt:0,solved:s.solved+1,note:'Solved!'});
    if(!s.attempt)return {...s,attempt:1,turn:1-s.turn,note:'Not quite. Pass the same riddle to your partner.'};
    return advance(s,{attempt:0,note:`One answer was ${answers[0]}.`});
  },
  (s,p)=>{
    const [prompt]=quizRow(s,RIDDLES)||[];
    return {...startView(s,p,prompt,[`Solved together: ${s.solved}/${s.order.length}`,s.note].filter(Boolean).join(' · '),s.done?s.solved===s.order.length?'Perfect relay!':'Relay complete.':turnText(s,p)),input:!s.done&&s.players[s.turn]===p?textGuess:undefined};
  }
);
export const puzzles={'memory-pairs':memory,'mini-sudoku':sudoku,'word-scramble':scramble,'emoji-decode':quickChoice,'trivia-duel':trivia,'riddle-relay':riddles};
