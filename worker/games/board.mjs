const category = 'Board & Strategy';
const error = (message) => { throw new Error(message); };
const turn = (s, p) => {
  if (s.winner !== null) error('This game is over.');
  if (s.players[s.turn] !== p) error('Wait for your turn.');
  return structuredClone(s);
};
const finish = (s, winner) => { s.winner = winner; };
const next = (s) => { s.turn = 1 - s.turn; };
const status = (s,p) => s.winner === 'draw' ? 'It’s a draw.' : s.winner !== null ? (s.players[s.winner] === p ? 'You win!' : 'Your partner wins.') : s.players[s.turn] === p ? 'Your turn.' : 'Your partner’s turn.';
const active = (s,p) => s.winner === null && s.players[s.turn] === p;
const base = (players) => ({ players: [...players], turn: 0, winner: null });
const parse = (input, limit) => {
  if (typeof input !== 'string' || !/^\d{1,3}$/.test(input) || Number(input) >= limit) error('That move isn’t available.');
  return Number(input);
};
const grid = (players,n) => ({ ...base(players), board: Array(n).fill(null) });
const inBounds = (x,y,w,h) => x >= 0 && x < w && y >= 0 && y < h;
const plainCell = (label, value, disabled, tone) => ({ label, value, disabled, tone });
const token = (n) => n === null ? '·' : n === 0 ? '●' : '○';
const tone = (n) => n === null ? undefined : 'p'+(n+1);
const headings = (title,icon,description) => ({ title,category,icon,description });
const viewGrid = (s,p,w,legal=()=>false) => ({
  status:status(s,p), columns:w, complete:s.winner!==null,
  cells:s.board.map((v,i)=>plainCell(token(v),String(i),!active(s,p)||!legal(i),tone(v))),
});

function line(b,i,w,h,length,player) {
  const x=i%w,y=Math.floor(i/w);
  return [[1,0],[0,1],[1,1],[1,-1]].some(([dx,dy])=>{
    let count=1;
    for(const sign of [-1,1]){
      let u=x+dx*sign,v=y+dy*sign;
      while(inBounds(u,v,w,h) && b[v*w+u]===player){count++;u+=dx*sign;v+=dy*sign;}
    }
    return count>=length;
  });
}
function endPlacement(s, won) {
  if(won) finish(s,s.turn);
  else if(s.board.every(v=>v!==null)) finish(s,'draw');
  else next(s);
  return s;
}
const connectFour = {
  ...headings('Connect Four','🟡','Drop a piece into a column. Connect four before your partner does.'),
  init:(p)=>grid(p,42),
  move(current,p,val){
    const s=turn(current,p), c=parse(val,7);
    for(let row=5;row>=0;row--){
      const i=row*7+c;
      if(s.board[i]===null){s.board[i]=s.turn;return endPlacement(s,line(s.board,i,7,6,4,s.turn));}
    }
    error('That column is full.');
  },
  view(s,p){return {...viewGrid(s,p,7), choices:Array.from({length:7},(_,i)=>({label:'Drop '+(i+1),value:String(i),disabled:!active(s,p)||s.board[i]!==null}))};},
};
const gomoku = {
  ...headings('Gomoku','⚫','Place stones on a 9×9 board. Five or more in a straight line wins.'),
  init:(p)=>grid(p,81),
  move(current,p,val){
    const s=turn(current,p), i=parse(val,81);
    if(s.board[i]!==null) error('That square is taken.');
    s.board[i]=s.turn;return endPlacement(s,line(s.board,i,9,9,5,s.turn));
  },
  view:(s,p)=>viewGrid(s,p,9,(i)=>s.board[i]===null),
};
function reversiFlips(b,i,player) {
  if (b[i]!==null) return [];
  const x=i%8,y=Math.floor(i/8), all=[];
  for(const dy of [-1,0,1]) for(const dx of [-1,0,1]) {
    if(!dx&&!dy) continue;
    const pile=[];let u=x+dx,v=y+dy;
    while(inBounds(u,v,8,8)&&b[v*8+u]===1-player){pile.push(v*8+u);u+=dx;v+=dy;}
    if(inBounds(u,v,8,8)&&b[v*8+u]===player) all.push(...pile);
  }
  return all;
}
const anyReversi=(b,t)=>b.some((_,i)=>reversiFlips(b,i,t).length>0);
const reversi = {
  ...headings('Reversi','⚪','Trap your partner’s discs in a line to flip them. Most discs wins.'),
  init(p){const s=grid(p,64); s.board[27]=s.board[36]=1;s.board[28]=s.board[35]=0;return s;},
  move(current,p,val){
    const s=turn(current,p), i=parse(val,64), flips=reversiFlips(s.board,i,s.turn);
    if(!flips.length) error('Play a square that flips at least one disc.');
    for(const n of [i,...flips]) s.board[n]=s.turn;
    if(anyReversi(s.board,1-s.turn)) next(s);
    else if(!anyReversi(s.board,s.turn)){
      const a=s.board.filter(v=>v===0).length,b=s.board.filter(v=>v===1).length;
      finish(s,a===b?'draw':a>b?0:1);
    }
    return s;
  },
  view(s,p){
    const v=viewGrid(s,p,8,(i)=>reversiFlips(s.board,i,s.turn).length>0);
    v.status+=' ● '+s.board.filter(x=>x===0).length+' / ○ '+s.board.filter(x=>x===1).length;
    return v;
  },
};
const D=7;
function dotType(i){
  const x=i%D,y=Math.floor(i/D);
  return x%2 ? (y%2?'box':'h') : (y%2?'v':'dot');
}
const countBoxes=(b,t)=>b.filter((v,i)=>v===t&&dotType(i)==='box').length;
const dots = {
  ...headings('Dots & Boxes','🟦','Draw one edge. Completing a box scores a point and gives you another turn.'),
  init:(p)=>grid(p,D*D),
  move(current,p,val) {
    const s=turn(current,p), i=parse(val,D*D), kind=dotType(i);
    if(!['h','v'].includes(kind)||s.board[i]!==null) error('Choose an unused edge.');
    s.board[i]=s.turn;
    const row=Math.floor(i/D),col=i%D;
    const boxes=kind==='h'?[row>0?i-D:-1,row<D-1?i+D:-1]:[col>0?i-1:-1,col<D-1?i+1:-1];
    let scored=false;
    for(const n of boxes) if(n>=0&&[n-1,n+1,n-D,n+D].every(e=>s.board[e]!==null)){s.board[n]=s.turn;scored=true;}
    const a=countBoxes(s.board,0),b=countBoxes(s.board,1);
    if(a+b===9)finish(s,a===b?'draw':a>b?0:1);
    else if(!scored) next(s);
    return s;
  },
  view(s,p){
    return { status:status(s,p)+' Boxes: ● '+countBoxes(s.board,0)+' / ○ '+countBoxes(s.board,1)+'.',columns:D,complete:s.winner!==null,
      cells:s.board.map((v,i)=>{
        const k=dotType(i),isEdge=k==='h'||k==='v'; const txt=k==='dot'?'•':k==='box'?(v===null?'□':token(v)):k==='h'?(v===null?'⋯':'━'):(v===null?'⋮':'┃');
        return plainCell(txt,String(i),!isEdge||v!==null||!active(s,p),tone(v));
      }),
    };
  },
};
const H=5;
function crossed(b,t) {
  const open=[],seen=new Set();
  for(let k=0;k<H;k++){const i=t===0?k:k*H;if(b[i]===t)open.push(i);}
  while(open.length){
    const i=open.pop(),x=i%H,y=Math.floor(i/H);
    if(seen.has(i))continue;seen.add(i);
    if(t===0?y===H-1:x===H-1)return true;
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,1]]){
      const u=x+dx,v=y+dy,j=v*H+u;
      if(inBounds(u,v,H,H)&&b[j]===t&&!seen.has(j))open.push(j);
    }
  }
  return false;
}
const hex = {
  ...headings('Hex','⬡','Build a connected path: ● top to bottom, ○ left to right. Neighbors include the ↗ and ↙ diagonals.'),
  init:(p)=>grid(p,H*H),
  move(current,p,val){
    const s=turn(current,p),i=parse(val,H*H);
    if(s.board[i]!==null)error('That cell is taken.');
    s.board[i]=s.turn;return endPlacement(s,crossed(s.board,s.turn));
  },
  view(s,p){
    const v=viewGrid(s,p,H,(i)=>s.board[i]===null);
    v.status+=' You connect '+(s.players[0]===p?'top to bottom.':'left to right.');
    return v;
  },
};
const nim = {
  ...headings('Three-Pile Nim','🪨','Take any number of stones from one pile. The last stone wins.'),
  init:(p)=>({...base(p),piles:[3,5,7]}),
  move(current,p,input){
    const s=turn(current,p);
    if(typeof input!=='string'||!/^[0-2]:[1-7]$/.test(input))error('Choose stones from one pile.');
    const [i,n]=input.split(':').map(Number);
    if(n>s.piles[i])error('Not enough stones in that pile.');
    s.piles[i]-=n;
    if(s.piles.every(n=>n===0))finish(s,s.turn);else next(s);
    return s;
  },
  view(s,p){return {
    status:status(s,p)+' Piles: '+s.piles.join(' / ')+'.',complete:s.winner!==null,
    choices:s.piles.flatMap((n,i)=>Array.from({length:n},(_,v)=>({label:String.fromCharCode(65+i)+': take '+(v+1),value:i+':'+(v+1),disabled:!active(s,p)}))),
  };},
};
const take21 = {
  ...headings('Take 21','🔢','Add one, two or three to the total. The person who lands on 21 loses.'),
  init:(p)=>({...base(p),total:0}),
  move(current,p,input){
    const s=turn(current,p); const n=parse(input,4);
    if(n<1||s.total+n>21)error('Add 1–3 without going past 21.');
    s.total+=n;
    if(s.total===21)finish(s,1-s.turn);else next(s);
    return s;
  },
  view(s,p){return {status:status(s,p)+' Total: '+s.total+' / 21.',complete:s.winner!==null,choices:[1,2,3].map(n=>({label:'+'+n,value:String(n),disabled:!active(s,p)||s.total+n>21}))};},
};
const C=6;
const pieceOwner=(x)=>x==null?null:x%2;
function checkersMoves(b,i,player){
  const piece=b[i];
  if(pieceOwner(piece)!==player)return [];
  const x=i%C,y=Math.floor(i/C),king=piece>=2;
  const directions=king?[-1,1]:[player===0?1:-1], result=[];
  for(const dy of directions)for(const dx of [-1,1]){
    const u=x+dx,v=y+dy,mid=v*C+u;
    if(!inBounds(u,v,C,C))continue;
    if(b[mid]===null)result.push([mid,null]);
    else if(pieceOwner(b[mid])===1-player){
      const endX=u+dx,endY=v+dy,end=endY*C+endX;
      if(inBounds(endX,endY,C,C)&&b[end]===null)result.push([end,mid]);
    }
  }
  return result;
}
const checkers = {
  ...headings('Mini Checkers','♟️','A 6×6 game. Move forward diagonally or make one optional jump. Reaching the far row crowns a king.'),
  init(p){
    const s={...grid(p,C*C),selected:null,quiet:0};
    for(let i=0;i<C*C;i++){const x=i%C,y=Math.floor(i/C);if((x+y)%2&&(y<2||y>=4))s.board[i]=y<2?0:1;}
    return s;
  },
  move(current,p,input){
    const s=turn(current,p),i=parse(input,C*C);
    if(pieceOwner(s.board[i])===s.turn){
      if(!checkersMoves(s.board,i,s.turn).length)error('That piece cannot move.');
      s.selected=s.selected===i?null:i;return s;
    }
    if(s.selected===null)error('Choose one of your pieces first.');
    const m=checkersMoves(s.board,s.selected,s.turn).find(([end])=>i===end);
    if(!m)error('Choose a highlighted destination.');
    const [,captured]=m, old=s.board[s.selected],y=Math.floor(i/C);
    const promoting=old<2&&(s.turn===0?y===C-1:y===0);
    s.board[i]=promoting?old+2:old;
    s.board[s.selected]=null;s.selected=null;
    if(captured!==null)s.board[captured]=null;
    s.quiet=(captured!==null||promoting)?0:s.quiet+1;
    if(!s.board.some((_,j)=>checkersMoves(s.board,j,1-s.turn).length>0)) finish(s,s.turn);
    else if(s.quiet>=60)finish(s,'draw');
    else next(s);
    return s;
  },
  view(s,p){
    const targets=new Set(s.selected===null?[]:checkersMoves(s.board,s.selected,s.turn).map(([i])=>i));
    return {status:status(s,p)+(active(s,p)?(s.selected===null?' Pick a piece.':' Pick its destination.'):''),
      columns:C,complete:s.winner!==null,cells:s.board.map((piece,i)=>{
        const allowed=targets.has(i)||checkersMoves(s.board,i,s.turn).length>0;
        const dark=(i%C+Math.floor(i/C))%2;
        return plainCell(piece===null?(dark?'·':' '):piece>=2?(piece%2?'♔':'♚'):token(piece),String(i),!active(s,p)||!allowed,i===s.selected?'selected':targets.has(i)?'legal':tone(pieceOwner(piece)));
      }),
    };
  },
};
export const board = {'connect-four':connectFour,gomoku,reversi,'dots-and-boxes':dots,hex,nim,'take-21':take21,'mini-checkers':checkers};
