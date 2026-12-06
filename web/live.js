(() => {
  const valid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  let token;
  try {
    token = sessionStorage.getItem('thodi-session');
    if (!valid.test(token)) { token = crypto.randomUUID(); sessionStorage.setItem('thodi-session', token); }
  } catch { token = crypto.randomUUID(); }
  let device;
  try {
    device=localStorage.getItem('thodi-device-v1');
    if(!valid.test(device)){device=crypto.randomUUID();localStorage.setItem('thodi-device-v1',device);}
  } catch { device=token; }
  const laneNames={chat:'Random text chat',ttt:'Tic-Tac-Toe',rps:'Rock Paper Scissors',vote:'Would You Rather?'};
  let searchTimer, waiting=false, chatDraft='', gameDraft='', preferredGame, arcadeCategory='All games';
  const gameInfo=id=>multiplayerCatalog.find(x=>x.id===id);
  const kinds={chai:'Chai & Chill',quest:'Mini Quest',focus:'Side by Side'};
  const prompts={chai:'What’s one small thing that made today better?',quest:'Each person invents a funny café name. Take a minute and vote with a reaction.',focus:'Share one small thing you’d like to try today.'};
  const gameNames={ttt:'Tic-Tac-Toe',rps:'Rock Paper Scissors',vote:'Would You Rather?'};
  const messageReactions=[['❤️','Heart'],['😂','Laugh'],['👍','Thumbs up'],['✨','Sparkles'],['☕','Chai'],['👋','Wave']];
  let reactionMessage=null, chatView=null;
  const icons={'rock':'✊ Rock','paper':'✋ Paper','scissors':'✌️ Scissors'};
  let roomState, active=false, polling=false, processing=false, pollTimer, nonce=0, pendingAlert='';
  function item(tag, text, dest=panel, cls=''){
    const el=document.createElement(tag);el.textContent=text;el.className=cls;dest.append(el);return el;
  }
  function group(dest=panel,cls='row'){return item('div','',dest,cls)}
  function setStatus(message){const e=panel.querySelector('[data-live-status]');if(e)e.textContent=message;}
  function liveStatus(){const el=item('p',pendingAlert,panel,'status room-live');el.dataset.liveStatus='';el.setAttribute('role','status');pendingAlert='';return el;}
  function cleanup(){
    active=waiting=false;roomState=null;polling=processing=false;++nonce;clearInterval(pollTimer);clearInterval(searchTimer);chatDraft='';gameDraft='';reactionMessage=null;chatView=null;d.classList.remove('room-dialog');
  }
  d.addEventListener('close',()=>{
    if(waiting)void api('/api/match/cancel',{}).catch(()=>{});
    if(roomState?.mode==='match')void api(base()+'/actions',{op:'leave'}).catch(()=>{});
    cleanup();
  });
  const base = () => (roomState.mode==='match'?'/api/connect/rooms/':'/api/rooms/')+roomState.id;
  async function api(path, body){
    const response = await fetch(path,{
      method:body?'POST':'GET', cache:'no-store', headers:{'x-thodi-session':token,'x-thodi-device':device,...(body?{'content-type':'application/json'}:{})},
      ...(body?{body:JSON.stringify(body)}:{}), signal:AbortSignal.timeout(8000),
    });
    const answer=await response.json().catch(()=>({error:'Couldn’t connect to the shared room service.'}));
    if(!response.ok)throw Object.assign(new Error(answer.error||'Couldn’t connect. Try again.'),{status:response.status});
    return answer;
  }
  const codeFromHash=()=>/^#room=([0-9a-f-]+)$/.exec(location.hash)?.[1];
  const setHash=(id)=>history.replaceState(null,'',location.pathname+location.search+(id?'#room='+id:'#shared'));
  function parseInvite(value){
    const raw=value.trim();
    if(valid.test(raw))return raw;
    try{const u=new URL(raw);if(u.origin!==location.origin)return null;const code=/^#room=([0-9a-f-]+)$/.exec(u.hash)?.[1];return valid.test(code)?code:null;}catch{return null}
  }
  function field(parent, label, node){
    const e=document.createElement('label');e.className='live-field';e.append(document.createTextNode(label));e.append(node);parent.append(e);return node;
  }
  function setup(mode, startCode){
    cleanup();open(mode==='create'?'Create a private room':'Join a private room');
    para('For students 18+. Invite only, with no private messages or microphones.');
    const form=item('form','');let input;
    if(mode==='create'){
      input=field(form,'Room vibe',document.createElement('select'));
      for(const [id,name] of Object.entries(kinds)){const o=item('option',name,input);o.value=id;}
    }else{
      input=field(form,'Invite link or room code',document.createElement('input'));
      input.type='text';input.required=true;input.autocomplete='off';input.spellcheck=false;input.value=startCode||'';
    }
    const check=document.createElement('input');check.type='checkbox';check.required=true;
    const consent=item('label','',form);consent.append(check,document.createTextNode(' I’m 18 or older and will be respectful.'));
    const submit=button(mode==='create'?'Create room':'Join room',()=>{},group(form));submit.type='submit';
    liveStatus();
    form.addEventListener('submit',async ev=>{
      ev.preventDefault();
      const id=mode==='join'?parseInvite(input.value):null;
      if(mode==='join'&&!id){setStatus('Enter a Thodi Company invite link or a valid room code.');input.focus();return;}
      const seq=nonce;submit.disabled=true;
      try{
        const result=await api(mode==='create'?'/api/rooms':'/api/rooms/'+id+'/join',mode==='create'?{kind:input.value,adult:check.checked}:{adult:check.checked});
        if(seq===nonce&&d.open)enter(result);
      }catch(e){if(seq===nonce)setStatus(e.message);}
      finally{submit.disabled=false;}
    });
  }
  function enter(state){
    cleanup();roomState=state;active=true;if(state.mode==='match')history.replaceState(null,'','#connect');else setHash(state.id);
    open(state.mode==='match'?'You’re connected':kinds[state.kind]+' room');d.classList.toggle('room-dialog',state.mode==='match');liveStatus();body();
    pollTimer=setInterval(refresh,1800);
  }
  function matchSetup(lane){
    cleanup();open('Find company: '+laneNames[lane]);
    para('Open a one-to-one chat with another adult. Keep real names, contact details and locations private.');
    if(gameInfo(preferredGame))para('When you match, you can invite them to play '+gameInfo(preferredGame).title+'.');
    const form=item('form','');
    const check=document.createElement('input');check.type='checkbox';check.required=true;
    const label=item('label','',form);label.append(check,document.createTextNode(' I am 18 or older and agree to keep it respectful.'));
    const submit=button('Find a match',()=>{},group(form));submit.type='submit';
    form.onsubmit=async e=>{
      e.preventDefault();if(!check.checked)return;
      open('Looking for company');para('Waiting for another person to join. Keep this tab open.');liveStatus();
      waiting=true;let inFlight=false;const seq=nonce, started=Date.now();
      const end=async (trySolo)=>{
        cleanup();
        try{await api('/api/match/cancel',{});}catch{}
        if(trySolo){d.close();location.hash='games';}
        else{open('Still quiet here');para('No match on this search. Try again when more people are online.');button('Try again',()=>matchSetup(lane));}
      };
      button('Cancel search',()=>{cleanup();d.close();void api('/api/match/cancel',{}).catch(()=>{});});
      button('Play solo instead',()=>end(true));
      const search=async()=>{
        if(inFlight||!waiting||seq!==nonce||document.hidden)return;
        if(Date.now()-started>90000){await end(false);return;}
        inFlight=true;
        try{
          const res=await api('/api/match/find',{lane,adult:true});
          if(seq!==nonce||!d.open)return;
          if(res.room){enter(res.room);return;}
          setStatus('Still looking. There’s no need to say anything when you match.');
        }catch(err){
          if(seq===nonce)setStatus(err.status===409?err.message:'Couldn’t connect yet. Retrying…');
        }finally{inFlight=false;}
      };
      searchTimer=setInterval(search,2600);void search();
    };
  }
  async function refresh(){
    if(!active||polling||processing||document.hidden)return;
    const seq=nonce;polling=true;
    try{
      const next=await api(base());
      if(!active||seq!==nonce||processing)return;
      if(JSON.stringify(next)!==JSON.stringify(roomState)){roomState=next;body();}
      else if(panel.querySelector('[data-live-status]')?.textContent==='Reconnecting…')setStatus('');
    }catch(e){
      if(seq===nonce&&active){
        if(e.status===404||e.status===401)finish(e.status===404?'This room ended or expired.':'You are no longer in this room.');
        else setStatus('Reconnecting…');
      }
    }finally{if(seq===nonce)polling=false;}
  }
  function finish(msg){const matched=roomState?.mode==='match';cleanup();setHash(null);open('Room ended');para(msg);if(matched)button('Find another person',()=>{preferredGame=undefined;matchSetup('chat');});}
  async function action(op, value){
    if(!active||processing)return;
    // Ignore any read already in flight while applying a move.
    const seq=++nonce;processing=true;polling=false;
    try {
      const next=await api(base()+'/actions',{op,value});
      if(seq!==nonce||!d.open)return;
      if(next.left){finish(({leave:'You left the room.',block:'Blocked for future matches on this browser.',report:'Report saved. This person was also blocked from matching with you on this browser.'})[op]||'You closed the room.');return}
      roomState=next;
      if(['arc-move','arc-accept','arc-end','next'].includes(op)){
        const old=panel.querySelector('[data-arc-input]');if(old)old.value='';gameDraft='';
      }
      if(op==='chat'){chatDraft='';const old=panel.querySelector('[data-chat-input]');if(old)old.value='';}
      if(op==='chat-react')reactionMessage=null;
      setStatus('');body();
      if(op==='chat')panel.querySelector('[data-chat-input]')?.focus({preventScroll:true});
      if(op==='chat-react')focusControl(panel,'react-open:'+value.id);
    }catch(e){if(seq===nonce)setStatus(e.message);}
    finally{if(seq===nonce)processing=false;}
  }
  function body(){
    const s=roomState,isHost=s.host===s.me,matched=s.mode==='match',canGuide=isHost||matched,game=s.game;
    const prior=panel.querySelector('[data-room-body]');
    const focusKey=prior?.contains(document.activeElement)?document.activeElement.dataset.control:null;
    const oldChat=prior?.querySelector('[data-chat-input]');if(oldChat)chatDraft=oldChat.value;
    const oldLog=prior?.querySelector('.chat-log');
    if(oldLog)chatView={
      top:oldLog.scrollTop,
      atEnd:oldLog.scrollHeight-oldLog.clientHeight-oldLog.scrollTop<=42,
      last:oldLog.dataset.lastMessage,
    };
    const oldGameInput=prior?.querySelector('[data-arc-input]');if(oldGameInput)gameDraft=oldGameInput.value;
    const oldGamePane=prior?.querySelector('.arcade-scroll');
    const oldGameScroll=oldGamePane?.scrollTop||0;
    const oldGameLabel=oldGamePane?.dataset.view;
    const safetyOpen=Boolean(prior?.querySelector('[data-safety]'));
    if(prior)prior.remove();
    const root=group(panel,'');root.dataset.roomBody='';
    function ctl(label, op, val, dest, opts={}){
      const btn=button(label,()=>action(op,val),dest);btn.dataset.control=op+':'+String(val??'');btn.disabled=Boolean(opts.disabled);
      if(opts.pressed!==undefined)btn.setAttribute('aria-pressed',String(opts.pressed));if(opts.danger)btn.classList.add('danger');return btn;
    }
    if(matched){
      const split=group(root,'matched-layout');
      const conversation=group(split,'conversation-pane');
      const peer=s.people.find(x=>x.id!==s.me);
      item('p','Chatting with '+(peer?.name||'someone new'),conversation,'match-peer');
      chat(conversation,s);
      const end=group(conversation,'row match-actions');
      const safe=button('Block or report',()=>safety(end),end);safe.classList.add('danger');safe.dataset.control='report-menu';if(safetyOpen)safety(end,false);
      ctl('Leave chat','leave',null,end);
      const gamesPane=group(split,'arcade-pane');
      item('h3','Multiplayer games',gamesPane);
      const scroller=group(gamesPane,'arcade-scroll');
      scroller.dataset.view=game.started?'active:'+game.type:s.arcInvite?'invite':'directory';
      if(s.arcInvite){
        const info=gameInfo(s.arcInvite.type), outgoing=s.arcInvite.by===s.me;
        item('h4',info?.title||'Game invite',scroller,'arcade-invite-title');
        item('p',outgoing?'Invite sent. Keep chatting while they decide.':(peer?.name||'Your chat partner')+' invited you to play.',scroller,'room-note');
        const groupBox=group(scroller);
        if(!outgoing)ctl('Accept and play','arc-accept',s.arcInvite.type,groupBox);
        ctl(outgoing?'Cancel invite':'Not now','arc-decline',s.arcInvite.type,groupBox);
      }else if(game.started){
        item('h4',gameInfo(game.type)?.title||'Game',scroller,'arcade-invite-title');
        const view=game.arcade;
        if(view){
          item('p',view.status,scroller,'game-status').setAttribute('aria-live','polite');
          if(view.detail)item('p',view.detail,scroller,'room-note game-detail');
          if(view.highlight)item('p',view.highlight,scroller,'game-highlight');
          if(view.cells?.length){
            const grid=group(scroller,'arcade-board cols-'+Math.max(1,Math.min(16,view.columns||4)));
            view.cells.forEach((cell,i)=>{
              const b=ctl(cell.label,'arc-move',cell.value,grid,{disabled:cell.disabled||cell.value===undefined});
              if(cell.tone&&/^[a-z0-9-]+$/.test(cell.tone))b.classList.add('tone-'+cell.tone);
              if(cell.ariaLabel)b.setAttribute('aria-label',cell.ariaLabel);
              b.dataset.control='arc-cell:'+i;
            });
          }
          if(view.choices?.length){
            const choiceBox=group(scroller);
            for(const c of view.choices)ctl(c.label,'arc-move',c.value,choiceBox,{disabled:c.disabled});
          }
          if(view.input){
            const form=item('form','',scroller,'word-form');
            const label=item('label',view.input.label,form);label.htmlFor='arcade-answer';
            const input=item('input','',form);input.id=label.htmlFor;input.dataset.control='arcade-answer';input.dataset.arcInput='';input.autocomplete='off';input.maxLength=view.input.maxLength;input.value=gameDraft;
            const submit=button('Submit',()=>{},form);submit.type='submit';
            form.onsubmit=e=>{e.preventDefault();if(input.value.trim())void action('arc-move',input.value.trim());};
          }
        }else{
          renderClassic(scroller,s,ctl);
        }
        const controls=group(scroller);
        if(game.end&&view)ctl('Play again','next',null,controls);
        ctl(game.end?'Back to games':'End game and keep chatting','arc-end',null,controls);
      }else{
        item('p','Invite your chat partner to any game. They can accept or keep chatting.',scroller,'room-note');
        window.renderThodiArcade(scroller,{category:arcadeCategory,preferred:preferredGame,compact:true,select:id=>action('arc-invite',id),
          filter:(option,key)=>{arcadeCategory=option;body();[...panel.querySelectorAll('[data-control]')].find(b=>b.dataset.control===key)?.focus({preventScroll:true});}
        });
      }
      if(oldGameLabel===scroller.dataset.view)scroller.scrollTop=oldGameScroll;
      restoreFocus(root,focusKey);
      return;
    }else {
    const invite=item('div','',root,'box');
    item('strong',s.people.length+' / 4 joined'+(s.locked?' · locked':''),invite);
    item('p','Only share the invite with people you trust.',invite,'room-minor');
    const link=document.createElement('input');link.className='invite';link.readOnly=true;link.value=location.origin+'/#room='+s.id;link.setAttribute('aria-label','Room invite link');invite.append(link);
    button('Copy invite',async()=>{try{await navigator.clipboard.writeText(link.value);setStatus('Invite copied.');}catch{link.select();setStatus('Select and copy this invite link.');}},invite).dataset.control='copy';
    }
    for(const p of s.people){
      const line=group(root,'room-player');item('span',p.name+(p.id===s.me?' (you)':'')+(p.id===s.host?' · host':'')+(p.emoji?' '+p.emoji:''),line);
      if(!matched&&isHost&&p.id!==s.me){const b=ctl('Remove', 'remove',p.id,line,{danger:true});b.setAttribute('aria-label','Remove '+p.name);}
    }
    if(matched)chat(root,s);
    const reactions=group(root);reactions.setAttribute('aria-label','Room reactions');
    for(const emoji of ['☕','👋','✨','💜']){const mine=s.people.find(p=>p.id===s.me)?.emoji;const b=ctl(emoji,'reaction',mine===emoji?null:emoji,reactions,{pressed:mine===emoji});b.setAttribute('aria-label','React '+emoji);b.dataset.control='react:'+emoji;}
    const box=group(root,'box game-box');item('h3','Play together',box);
    const picker=group(box);if(canGuide)for(const [v,name] of Object.entries(gameNames))ctl(name,'select',v,picker,{pressed:game.type===v,disabled:game.started&&!game.end});
    else item('p',gameNames[game.type],picker,'room-note');
    if(!game.started){
      item('p',game.type==='vote'?'Everyone currently in the room can vote. The choices stay hidden until everyone votes.':'Two players take seats. Everyone else can watch.',box,'room-note');
      if(game.type!=='vote'){
        const seated=game.players.includes(s.me);
        ctl(seated?'Leave game seat':'Take a game seat','seat',null,box,{disabled:!seated&&game.players.length>=2});
        item('p',game.players.length+' / 2 seats taken'+(game.round>1?' · Round '+game.round:''),box,'room-minor');
      }
      if(canGuide)ctl('Start game','start',null,box,{disabled:(game.type==='vote'?s.people.length:game.players.length)<2});
    }else{
      renderClassic(box,s,ctl);
      if(game.end&&canGuide)ctl('Next round','next',null,box);
    }
    chat(root,s);
    const end=group(root);if(isHost){ctl(s.locked?'Unlock invites':'Lock invites','lock',null,end);const endButton=button('Close for everyone',()=>{if(end.querySelector('[data-confirm]'))return;const c=group(end);c.dataset.confirm='';item('span','End the room for all players?',c);ctl('Yes, close room','close',null,c,{danger:true});button('Cancel',()=>c.remove(),c);},end);endButton.dataset.control='close-check';}
    ctl('Leave room','leave',null,end);
    restoreFocus(root,focusKey);
  }
  function focusControl(root,key){
    if(key)[...root.querySelectorAll('[data-control]')].find(e=>e.dataset.control===key&&!e.disabled)?.focus({preventScroll:true});
  }
  function restoreFocus(root,key){focusControl(root,key);}
  function renderClassic(box,s,ctl){
    const game=s.game;
      const playerName=id=>s.people.find(p=>p.id===id)?.name||'A player';
      if(game.end&&game.type!=='vote')item('p',game.end.draw?'It’s a draw.':playerName(game.end.winner)+' wins!',box,'room-note');
      if(game.type==='ttt'){
        if(!game.end)item('p',game.players[game.turn]===s.me?'Your turn · '+(game.turn?'O':'X'):playerName(game.players[game.turn])+'’s turn · '+(game.turn?'O':'X'),box,'room-note');
        const grid=group(box,'grid ttt');
        game.cells.forEach((cell,i)=>{const b=ctl(cell||'·','mark',i,grid,{disabled:!!cell||!!game.end||game.players[game.turn]!==s.me});b.setAttribute('aria-label','Cell '+(i+1)+(cell?' '+cell:' empty'));});
      }
      if(game.type==='rps'){
        const line=game.players.map(id=>playerName(id)+': '+(game.scores[id]||0)).join(' · ');
        item('p','Round '+game.round+' · '+line,box,'room-note');
        if(game.shown)item('p',game.players.map(id=>playerName(id)+': '+icons[game.shown[id]]).join(' · '),box,'room-note');
        else if(game.players.includes(s.me)){
          if(game.mine)item('p','Locked in: '+icons[game.mine]+'. Waiting for the other player.',box,'room-note');
          else for(const [value,label] of Object.entries(icons))ctl(label,'pick',value,box);
        }else item('p',game.picked.length+' / 2 picks locked in.',box,'room-note');
      }
      if(game.type==='vote'){
        item('p','Would you rather…',box,'room-note');
        game.options.forEach((label,i)=>{
          if(game.counts)item('p',label+' · '+game.counts[i]+' vote'+(game.counts[i]===1?'':'s'),box,'room-note');
          else ctl(label,'vote',i,box,{disabled:game.mine!==null||!game.players.includes(s.me),pressed:game.mine===i});
        });
        if(!game.end)item('p',game.voted.length+' / '+game.players.length+' votes in.',box,'room-minor');
      }
  }
  function chat(root,s){
    const box=group(root,'box chat-box');
    const top=group(box,'chat-top');
    item('h3',s.mode==='match'?'Chat':'Room chat',top);
    window.thodiAppearance?.controls(top);
    item('p','Keep personal details private.',box,'room-minor');
    const log=group(box,'chat-log');log.setAttribute('aria-label','Messages');log.tabIndex=0;
    log.dataset.lastMessage=s.messages?.at(-1)?.id||'';
    if(!s.messages?.length){
      const empty=group(log,'chat-empty');
      item('span','✦',empty,'chat-empty-mark').setAttribute('aria-hidden','true');
      item('strong','Break the ice',empty);
      item('p','A simple hello is plenty.',empty,'room-minor');
    }
    for(const msg of s.messages||[]){
      const mine=msg.from===s.me;
      const who=mine?'You':s.people.find(p=>p.id===msg.from)?.name||'Guest';
      const line=group(log,'chat-line'+(mine?' mine':''));
      item('strong',who,line);
      item('p',msg.text,line);
      const reacts=group(line,'chat-reactions');
      const choices=msg.reactions||[];
      function pick(emoji){return action('chat-react',{id:msg.id,emoji});}
      for(const reaction of choices){
        const label=messageReactions.find(x=>x[0]===reaction.emoji)?.[1]||'Emoji';
        const chip=button(reaction.emoji+' '+reaction.count,()=>pick(reaction.emoji),reacts);
        chip.className='reaction-chip';chip.setAttribute('aria-label',label+', '+reaction.count+(reaction.count===1?' reaction':' reactions'));
        chip.setAttribute('aria-pressed',String(reaction.mine));chip.dataset.control='reaction:'+msg.id+':'+reaction.emoji;
      }
      const show=button('☺+',()=>toggle(),reacts);
      show.className='reaction-toggle';show.title='Add emoji reaction';show.dataset.control='react-open:'+msg.id;
      show.setAttribute('aria-label','Add reaction to '+(mine?'your message':'message from '+who));
      show.setAttribute('aria-expanded',String(reactionMessage===msg.id));
      show.setAttribute('aria-controls','reaction-picker-'+msg.id);
      const tray=group(line,'reaction-tray');
      tray.id='reaction-picker-'+msg.id;tray.hidden=reactionMessage!==msg.id;
      tray.setAttribute('role','group');tray.setAttribute('aria-label','Emoji reactions');
      function toggle(){
        const selecting=reactionMessage!==msg.id;
        for(const t of log.querySelectorAll('.reaction-tray'))t.hidden=true;
        for(const b of log.querySelectorAll('.reaction-toggle'))b.setAttribute('aria-expanded','false');
        reactionMessage=selecting?msg.id:null;tray.hidden=!selecting;show.setAttribute('aria-expanded',String(selecting));
        if(selecting)tray.querySelector('button')?.focus();
      }
      tray.addEventListener('keydown',event=>{
        if(event.key==='Escape'){event.stopPropagation();event.preventDefault();toggle();show.focus();}
      });
      for(const [emoji,name] of messageReactions){
        const b=button(emoji,()=>pick(emoji),tray);
        b.className='reaction-option';b.title=name;b.setAttribute('aria-label',name);
        b.setAttribute('aria-pressed',String(choices.some(r=>r.emoji===emoji&&r.mine)));
        b.dataset.control='react-pick:'+msg.id+':'+name;
      }
    }
    const newMine=s.messages?.at(-1)?.from===s.me&&chatView?.last!==log.dataset.lastMessage;
    log.scrollTop=!chatView||chatView.atEnd||newMine?log.scrollHeight:chatView.top;
    const form=item('form','',box,'chat-compose');
    const input=document.createElement('input');input.maxLength=240;input.placeholder='Write a short message';input.autocomplete='off';input.value=chatDraft;input.dataset.chatInput='';input.dataset.control='chat-input';input.setAttribute('aria-label','Chat message');form.append(input);
    const send=button('Send',()=>{},form);send.type='submit';
    form.onsubmit=e=>{e.preventDefault();const text=input.value.trim();if(text)void action('chat',text);};
    const starter=button('Try an icebreaker',()=>{
      const phrases=['What’s one song you’ve had on repeat?','Chai or coffee today?','Want to play a round?'];
      input.value=phrases[(phrases.indexOf(input.value)+1)%phrases.length];
      chatDraft=input.value;input.focus();
    },box);starter.dataset.control='icebreaker';
  }
  function safety(end, autoFocus=true){
    if(end.querySelector('[data-safety]'))return;
    const e=group(end,'box');e.dataset.safety='';
    item('p','Blocking ends this match and avoids pairing again from this browser. Reporting also saves up to the last 8 messages with a 7-day expiry.',e,'room-minor');
    const sel=field(e,'Report reason',document.createElement('select'));
    for(const name of ['Harassment','Sexual content','Personal information','Spam','Other'])item('option',name,sel);
    const controls=group(e);
    button('Report and block',()=>action('report',sel.value),controls);
    button('Block only',()=>action('block'),controls);
    button('Cancel',()=>e.remove(),controls);
    if(autoFocus)sel.focus();
  }
  function startChat(game){preferredGame=game;arcadeCategory='All games';matchSetup('chat');}
  window.addEventListener('thodi:play-together',e=>startChat(e.detail));
  document.querySelectorAll('[data-public-connect]').forEach(b=>b.addEventListener('click',e=>{e.preventDefault();startChat();}));
  document.getElementById('create-live').onclick=()=>setup('create');
  document.getElementById('play-live').onclick=()=>setup('create');
  document.getElementById('join-live').onclick=()=>setup('join',codeFromHash());
  async function resume(){
    const code=codeFromHash();if(!valid.test(code))return;
    setup('join',code);const seq=nonce;
    try{const r=await api('/api/rooms/'+code);if(seq===nonce&&d.open)enter(r);}
    catch(e){if(seq===nonce&&e.status===404)setStatus(e.message);}
  }
  window.addEventListener('hashchange',resume);
  window.addEventListener('thodi:pilot-unlocked',resume);
})();
