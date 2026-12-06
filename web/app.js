
"use strict";
const $=s=>document.querySelector(s), d=$("#dialog"), panel=$("#panel"), title=$("#dialog-title");
let pending, picks;
try{picks=JSON.parse(localStorage.getItem("thodi-picks-v1"))||{}}catch{picks={}}
function persist(){try{localStorage.setItem("thodi-picks-v1",JSON.stringify(picks));return true}catch{return false}}
function button(text,handler,parent=panel){const b=document.createElement("button");b.type="button";b.className="control";b.textContent=text;b.onclick=handler;parent.append(b);return b}
function para(text,cls="panel-info",parent=panel){const p=document.createElement("p");p.className=cls;p.textContent=text;parent.append(p);return p}
function row(cls="row"){const e=document.createElement("div");e.className=cls;panel.append(e);return e}
function status(){const e=para("","status");e.setAttribute("role","status");return e}
function markSoloPlayed(){window.dispatchEvent(new CustomEvent("thodi:activation",{detail:{mode:"solo"}}))}
function tidy(){clearTimeout(pending)}
function open(name){tidy();title.textContent=name;panel.replaceChildren();if(!d.open)d.showModal()}
$("#close").onclick=()=>d.close();
d.addEventListener("close",tidy);
d.addEventListener("click",e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()}});
const rooms={chai:{name:"Chai & Chill",prompts:["What’s your go-to comfort snack?","What song would you play on a quiet evening?","What’s one small thing that made today better?"]},quest:{name:"Mini Quest",prompts:["Invent the worst possible name for a café.","Pitch a movie about a missing sock in one line.","Sketch a mascot for a club that doesn’t exist."]},focus:{name:"Small Reset",prompts:["Put one thing back where it belongs.","Make a tiny doodle of whatever’s closest to you.","Write one sentence about something you want to try."]}};
function room(id){
 const x=rooms[id];open(x.name);para("Just for you. No one else is connected.");
 let pi=0;
 const prompt=para(x.prompts[0],"box");
 const controls=row();
 button("Another idea",()=>{pi=(pi+1)%x.prompts.length;prompt.textContent=x.prompts[pi]},controls);
 const pick=button(picks[id]?"Remove from My picks":"Add to My picks",()=>{if(picks[id])delete picks[id];else picks[id]=true;const ok=persist();pick.textContent=picks[id]?"Remove from My picks":"Add to My picks";note.textContent=ok?(picks[id]?"Saved on this browser.":"Removed from My picks."):"Updated for this tab only; storage is unavailable."},controls);
 const note=status();
}
document.querySelectorAll("[data-room]").forEach(b=>b.onclick=()=>room(b.dataset.room));
$("#saved").onclick=()=>{open("My picks");const ids=Object.keys(rooms).filter(id=>picks[id]);if(!ids.length)para("Nothing saved yet. Try a room and add it to My picks.");else{para("Your saved rooms on this browser.");const items=row();for(const id of ids)button(rooms[id].name,()=>room(id),items)}};
$("#reset").onclick=()=>{open("Clear your picks?");para("This removes your saved rooms from this browser.");const e=row();button("Clear picks",()=>{picks={};const ok=persist();open("Picks cleared");para(ok?"Your picks have been removed.":"Your picks were cleared for this tab only.");},e);button("Cancel",()=>d.close(),e)};
const quiz=[
 ["🦁 👑",["The Lion King","Madagascar","Kung Fu Panda"],0],["🧙‍♂️ ⚡ 🦉",["The Hobbit","Harry Potter","Frozen"],1],["🚢 🧊 💙",["Finding Nemo","Moana","Titanic"],2],["🕷️ 🧑 🏙️",["Spider-Man","Batman","Superman"],0],["🐠 🔍 🌊",["Shark Tale","Finding Nemo","The Little Mermaid"],1],["🎈 🏠 ☁️",["Toy Story","Inside Out","Up"],2]
];
function emoji(){let i=0,score=0;const rounds=shuffle([...quiz]);
 function show(){open("Emoji Decode");if(i===quiz.length){markSoloPlayed();para("You got "+score+" of "+quiz.length+" right.","box");button("Play again",emoji);return}
 const [clue,options,answer]=rounds[i];para("Round "+(i+1)+" of "+quiz.length);para(clue,"emoji-clue");const opt=row("game-options");const buttons=options.map((v,j)=>button(v,()=>{buttons.forEach(b=>b.disabled=true);if(j===answer)score++;msg.textContent=j===answer?"That’s right!":"The answer is "+options[answer]+".";next.disabled=false;next.focus()},opt));const msg=status();const next=button(i+1===quiz.length?"See score":"Next round",()=>{i++;show();panel.querySelector("button")?.focus()});next.disabled=true;
 }show();
}
function shuffle(list){for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}return list}
function memory(){open("Memory Match");para("Find six matching pairs.");const symbols=["☕","🌙","🎧","🪴","🍪","🎲"], names=["tea","moon","headphones","plant","cookie","dice"];const values=shuffle([0,1,2,3,4,5,0,1,2,3,4,5]);let first=-1,lock=false,moves=0,matched=0;
 const grid=row("grid"), note=status();note.textContent="0 pairs · 0 moves";const tiles=values.map((v,i)=>{const b=button("?",()=>flip(i),grid);b.setAttribute("aria-label","Tile "+(i+1)+", hidden");return b});button("Shuffle and restart",memory);
 function face(i){tiles[i].textContent=symbols[values[i]];tiles[i].classList.add("face");tiles[i].setAttribute("aria-label","Tile "+(i+1)+": "+names[values[i]])}
 function hide(i){tiles[i].textContent="?";tiles[i].classList.remove("face");tiles[i].setAttribute("aria-label","Tile "+(i+1)+", hidden")}
 function flip(i){if(lock||i===first||tiles[i].classList.contains("matched"))return;face(i);if(first<0){first=i;return}const a=first;first=-1;moves++;
 if(values[a]===values[i]){for(const n of [a,i]){tiles[n].classList.add("matched");tiles[n].setAttribute("aria-disabled","true");tiles[n].setAttribute("aria-label",names[values[n]]+" matched")}matched++;}
 else{lock=true;pending=setTimeout(()=>{hide(a);hide(i);lock=false},650)}
 if(matched===6)markSoloPlayed();
 note.textContent=matched===6?"All six pairs in "+moves+" moves!":matched+" of 6 pairs · "+moves+(moves===1?" move":" moves");
 }
}
const choices=[["Live in a library","Live in a tiny treehouse"],["Always have perfect chai","Always find the perfect song"],["Talk to plants","Know what cats are thinking"],["Visit the Moon for an hour","Explore the ocean for a day"],["Have unlimited sketchbooks","Have unlimited sticky notes"]];
function rather(){let i=0;
 function show(){open("Would You Rather?");if(i===choices.length){markSoloPlayed();para("That’s all five. There were no right answers.","box");button("Play again",rather);return}
 para("Round "+(i+1)+" of "+choices.length+" · your choice isn't shared");const opts=row("game-options");const buttons=choices[i].map(v=>button(v,()=>{buttons.forEach(b=>b.disabled=true);msg.textContent="You picked: "+v;next.disabled=false;next.focus()},opts));const msg=status();const next=button(i+1===choices.length?"Finish":"Next question",()=>{i++;show();panel.querySelector("button")?.focus()});next.disabled=true;
 }show();
}
const words=[
 ["CHAI","A warm cup of spiced tea."],["MOON","It lights up a clear night sky."],
 ["PLANT","Something that grows when you give it water and light."],
 ["BOOK","A story you can hold in your hands."],["STARS","Tiny points of light in the night sky."],
 ["MUSIC","Something you can hum along to."],["BREAD","Toast starts with a slice of it."],
 ["MANGO","A sweet fruit with a large seed."],["CLOUD","A fluffy shape in the sky."],
 ["PIANO","An instrument with black and white keys."],["RIVER","Moving water on its way to a lake or sea."],
 ["LEMON","A sour yellow fruit."]
];
function mixWord(word){const letters=shuffle([...word]);return letters.join("")===word?[...letters.slice(1),letters[0]]:letters}
function word(){
 const rounds=shuffle([...words]).slice(0,5);
 let index=0,score=0;
 function next(){
   open("Word Shuffle");
   if(index===rounds.length){
     markSoloPlayed();
     para("You solved "+score+" of "+rounds.length+". Take another round whenever you feel like it.","box");
     button("Play again",word).focus();return;
   }
   const [answer,hint]=rounds[index], scrambled=mixWord(answer);
   para("Word "+(index+1)+" of "+rounds.length);
   const tiles=row("word-tiles");tiles.setAttribute("aria-label","Scrambled letters");
   scrambled.forEach(letter=>{const tile=document.createElement("span");tile.textContent=letter;tiles.append(tile)});
   const form=document.createElement("form");form.className="word-form";panel.append(form);
   const label=document.createElement("label");label.htmlFor="word-guess";label.textContent="Your guess";form.append(label);
   const guess=document.createElement("input");guess.id="word-guess";guess.type="text";guess.inputMode="text";guess.autocomplete="off";guess.autocapitalize="characters";guess.spellcheck=false;guess.maxLength=12;guess.required=true;form.append(guess);
   const check=button("Check guess",()=>{},form);check.type="submit";
   const msg=status(), controls=row();
   const clue=button("Show hint",()=>{msg.textContent="Hint: "+hint;guess.focus()},controls);
   const reveal=button("Reveal word",()=>finish(false),controls);
   function finish(solved){
     if(solved)score++;
     guess.disabled=true;check.disabled=true;clue.disabled=true;reveal.disabled=true;
     msg.textContent=solved?"You got it! The word was "+answer+".":"The word was "+answer+".";
     button(index+1===rounds.length?"See result":"Next word",()=>{index++;next()},controls).focus();
   }
   form.addEventListener("submit",e=>{e.preventDefault();if(guess.disabled)return;if(guess.value.trim().toUpperCase()===answer)finish(true);else{msg.textContent="Not quite. Try another order, or use a hint.";guess.focus();guess.select()}});
   guess.focus();
 }
 next();
}
async function shareSite(){
 const shareUrl=document.querySelector('link[rel="canonical"]').href;
 const details={title:"Thodi Company",text:"Free browser games for quiet breaks.",url:shareUrl};
 if(navigator.share){
   try{await navigator.share(details);return}catch(error){if(error.name==="AbortError")return}
 }
 if(navigator.clipboard?.writeText){
   try{await navigator.clipboard.writeText(shareUrl);$("#share-status").textContent="Link copied.";return}catch{}
 }
 open("Share Thodi Company");
 para("Copy this link and send it to someone who might enjoy a quiet break.");
 const link=document.createElement("input");link.className="invite";link.value=shareUrl;link.readOnly=true;link.setAttribute("aria-label","Public link");panel.append(link);link.focus();link.select();
}
$("#share-site").onclick=shareSite;
const games={emoji,memory,rather,word};
document.querySelectorAll("[data-game]").forEach(b=>b.onclick=games[b.dataset.game]);

