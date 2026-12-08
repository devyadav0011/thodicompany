import {catalog} from '../worker/games/index.mjs';
import {readFileSync,mkdirSync,writeFileSync,rmSync,copyFileSync,cpSync,existsSync} from 'node:fs';
const assets={};
for(const [name,type] of [['index.html','text/html'],['thodi-mark.svg','image/svg+xml'],['style.css','text/css'],['appearance.css','text/css'],['appearance.js','text/javascript'],['app.js','text/javascript'],['live.js','text/javascript'],['pilot.js','text/javascript'],['arcade.js','text/javascript'],['metrics.js','text/javascript']])
 assets['/'+name]=[type+'; charset=utf-8',readFileSync('web/'+name,'utf8')];
assets['/catalog.js']=['text/javascript; charset=utf-8','const multiplayerCatalog='+JSON.stringify(catalog)+';'];
const siteRoot='https://thodi-company.feistyboard32.chatgpt.site/';
const esc=(value)=>String(value).replace(/[&<>"']/g,(char)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const jsonLd=(data)=>'<script type="application/ld+json">'+JSON.stringify(data).replace(/</g,'\\u003c')+'</script>';
const questions=(heading,items)=>'<section class="section thodi-answers" id="how-it-works" aria-labelledby="answers-title"><div class="section-top"><h2 id="answers-title">'+esc(heading)+'</h2></div><div class="thodi-answer-grid">'+items.map(([q,a])=>'<article><h3>'+esc(q)+'</h3><p>'+esc(a)+'</p></article>').join('')+'</div></section>';
const homeMeta={
 title:'Random Text Chat & Multiplayer Browser Games | Thodi Company',
 description:'Meet another adult in random one-to-one text chat, or play multiplayer browser games together. Free to use, with no account, camera, or room code for public matching.',
};
const gamesMeta={
 title:'Free Two-Player Browser Games With Chat | Thodi Company',
 description:'Browse '+catalog.length+' multiplayer browser games, including Connect Four, Mini Checkers, and word puzzles. Match with another adult and play while you chat, with no download or account.',
};
const homeAnswers=questions('How Thodi Company works',[
 ['What is Thodi Company?','Thodi Company is a free browser-based hangout for adults who want a little company. Start a one-to-one text chat with a random person or share a game. There is no camera, microphone, or countdown.'],
 ['How do I connect with someone?','Choose “Chat with someone,” confirm you are 18 or older, and join the queue. You connect when another eligible person is available. Public matching does not require a room code or account.'],
 ['Can we play a game without leaving the chat?','Yes. Once matched, choose a multiplayer game and send an invitation. If the other person accepts, the game opens alongside your chat.'],
 ['What if a conversation makes me uncomfortable?','You can leave a match at any time. Use the block or report controls in the chat if needed, and avoid sharing identifying details with people you just met.'],
]);
const gamesAnswers=questions('How to play multiplayer games with chat',[
 ['How do I start a two-player game?','Choose a game to find another adult in the arcade, or invite the person you are already chatting with. Both players use the browser; there is no app to download.'],
 ['What can I play if I only have a few minutes?','Try Rock Paper Scissors or Tic-Tac-Toe for a short round. Try Connect Four or a word puzzle if you want more time to chat and play.'],
 ['Do both people need to be online?','Yes. The multiplayer arcade pairs real people. If nobody is waiting for your chosen game, you can leave the queue or try another game.'],
]);
const namesByCategory=Map.groupBy(catalog,({category})=>category);
const gameGuide='<section class="section thodi-answers" aria-labelledby="game-guide-title"><div class="section-top"><h2 id="game-guide-title">What can you play?</h2><p><a href="#multiplayer">Back to game selection</a></p></div><div class="thodi-answer-grid">'+Array.from(namesByCategory,([category,games])=>'<details><summary>'+esc(category)+' ('+games.length+')</summary><ul>'+games.map(({title,description})=>'<li><strong>'+esc(title)+'</strong>: '+esc(description)+'</li>').join('')+'</ul></details>').join('')+'</div></section>';
const homeSchema={
 '@context':'https://schema.org',
 '@graph':[
  {'@type':'WebSite','@id':siteRoot+'#website',name:'Thodi Company',url:siteRoot,inLanguage:'en'},
  {'@type':'WebPage','@id':siteRoot+'#page',name:homeMeta.title,description:homeMeta.description,url:siteRoot,isPartOf:{'@id':siteRoot+'#website'},inLanguage:'en'},
 ],
};
const gamesSchema={
 '@context':'https://schema.org',
 '@type':'CollectionPage',
 '@id':siteRoot+'games#page',
 name:gamesMeta.title,
 url:siteRoot+'games',
 description:gamesMeta.description,
 isPartOf:{'@id':siteRoot+'#website'},
 inLanguage:'en',
 mainEntity:{'@type':'ItemList',name:'Thodi Company multiplayer arcade',numberOfItems:catalog.length,itemListElement:catalog.map(({title,description},i)=>({'@type':'ListItem',position:i+1,item:{'@type':'VideoGame',name:title,description}}))},
};
function renderPublicPage(html,{meta,path,answers,schema}){
 const canonical=siteRoot+path;
 return html
  .replace(/<title>[^<]*<\/title>/,'<title>'+esc(meta.title)+'</title>')
  .replace(/(<meta name="description" content=")[^"]*(")/,(_,a,b)=>a+esc(meta.description)+b)
  .replace(/(<link rel="canonical" href=")[^"]*(")/,(_,a,b)=>a+canonical+b)
  .replace(/(<meta property="og:title" content=")[^"]*(")/,(_,a,b)=>a+esc(meta.title)+b)
  .replace(/(<meta property="og:description" content=")[^"]*(")/,(_,a,b)=>a+esc(meta.description)+b)
  .replace(/(<meta property="og:url" content=")[^"]*(")/,(_,a,b)=>a+canonical+b)
  .replace('</head>',()=>'<meta name="twitter:card" content="summary">'+jsonLd(schema)+'</head>')
  .replace(/<\/main>/,()=>answers+'</main>')
  .replace('<span>Made for quiet days.</span>','<span><a href="#how-it-works">How it works</a> · <a href="/games">Games</a></span>');
}
const baseHtml=assets['/index.html'][1].replace('id="arcade-count">20+ games','id="arcade-count">'+catalog.length+' games');
assets['/index.html'][1]=renderPublicPage(baseHtml,{meta:homeMeta,path:'',answers:homeAnswers,schema:homeSchema});
assets['/games']=['text/html; charset=utf-8',renderPublicPage(baseHtml
 .replace('<body>','<body class="games-page">')
 .replace(/<h1>(.*?)<\/h1>/,'<h2>$1</h2>')
 .replace('<h2 id="arcade-title">Pick a game to play together.</h2>','<h1 id="arcade-title">Free Two-Player Browser Games</h1>'),
 {meta:gamesMeta,path:'games',answers:gamesAnswers+gameGuide,schema:gamesSchema}
)];
assets['/style.css'][1]+='\n.thodi-answer-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:1rem}.thodi-answer-grid article,.thodi-answer-grid details{border:1px solid color-mix(in srgb,currentColor 22%,transparent);border-radius:1rem;padding:1rem}.thodi-answer-grid h3{margin-bottom:.25rem}.thodi-answer-grid summary{cursor:pointer;font-weight:700}.thodi-answer-grid ul{padding-inline-start:1.2rem}.thodi-answer-grid li+li{margin-top:.45rem}.thodi-answers a,footer a{text-decoration:underline;text-underline-offset:.15em}\n';
const engines=['board','puzzles','duels','extras'].map(name=>[
 'const '+name+'=(()=>{',
 readFileSync('worker/games/'+name+'.mjs','utf8').replace(/^export /gm,''),
 'return '+name+';})();',
].join('\n')).join('\n');
const registry=readFileSync('worker/games/index.mjs','utf8').replace(/^import .*;\n/gm,'').replace(/^export /gm,'');
const backend=engines+'\n'+registry+'\nconst multiplayerCatalog=catalog;\n'+readFileSync('worker/backend.mjs','utf8')+'\n'+readFileSync('worker/match.mjs','utf8')+'\n'+readFileSync('worker/pilot.mjs','utf8')+'\n'+readFileSync('worker/metrics.mjs','utf8');
rmSync('dist',{recursive:true,force:true});
mkdirSync('dist/server',{recursive:true});
mkdirSync('dist/.openai',{recursive:true});
if(existsSync('.openai/hosting.json'))copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
cpSync('drizzle','dist/drizzle',{recursive:true});
writeFileSync('dist/server/index.js','const ASSETS='+JSON.stringify(assets)+';\n'+backend);
