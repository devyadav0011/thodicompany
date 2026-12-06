import {catalog} from '../worker/games/index.mjs';
import {readFileSync,mkdirSync,writeFileSync,rmSync,copyFileSync,cpSync,existsSync} from 'node:fs';
const assets={};
for(const [name,type] of [['index.html','text/html'],['style.css','text/css'],['appearance.css','text/css'],['appearance.js','text/javascript'],['app.js','text/javascript'],['live.js','text/javascript'],['pilot.js','text/javascript'],['arcade.js','text/javascript'],['metrics.js','text/javascript']])
 assets['/'+name]=[type+'; charset=utf-8',readFileSync('web/'+name,'utf8')];
assets['/catalog.js']=['text/javascript; charset=utf-8','const multiplayerCatalog='+JSON.stringify(catalog)+';'];
assets['/games']=['text/html; charset=utf-8',assets['/index.html'][1]
 .replace('<body>','<body class="games-page">')
 .replace('<h2 id="arcade-title">Pick a game to play together.</h2>','<h1 id="arcade-title">Multiplayer Games</h1>')
 .replace('<title>Free Browser Games for Quiet Breaks | Thodi Company</title>','<title>21 Multiplayer Games With Chat | Thodi Company</title>')
 .replace('content="Meet someone new in random one-to-one text chat or play multiplayer games on Thodi Company. For adults 18+, no account or code needed."','content="Browse Thodi Company’s multiplayer games, from Connect Four to Codebreaker. Chat while you play, no account or code needed. For adults 18+."')
 .replace('site/">','site/games">').replace('property="og:url" content="https://thodi-company.feistyboard32.chatgpt.site/"','property="og:url" content="https://thodi-company.feistyboard32.chatgpt.site/games"')
];
const engines=['board','puzzles','duels'].map(name=>[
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
