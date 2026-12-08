import {board} from './board.mjs';
import {puzzles} from './puzzles.mjs';
import {duels} from './duels.mjs';
import {extras} from './extras.mjs';

export const arcade = Object.freeze(Object.assign(Object.create(null),board,puzzles,duels,extras));
const classics = {
 ttt:{title:'Tic-Tac-Toe',category:'Board & Strategy',icon:'✕',description:'Claim three squares in a row.'},
 rps:{title:'Rock Paper Scissors',category:'Quick Duels',icon:'✊',description:'Make a hidden pick, then reveal together.'},
 vote:{title:'Would You Rather?',category:'Puzzles & Words',icon:'⇄',description:'Pick between two choices, then compare answers.'},
};
export const catalog = Object.entries({...classics,...arcade}).map(([id,{title,category,icon,description}])=>({id,title,category,icon,description}));
