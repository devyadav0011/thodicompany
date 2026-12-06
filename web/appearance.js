(() => {
  const root=document.documentElement;
  const modeKey='thodi-appearance-mode-v1', themeKey='thodi-chat-theme-v1';
  const themes=new Map([
    ['lavender','Lavender'],['chai','Chai'],['ocean','Ocean'],
    ['mint','Mint'],['rose','Rose'],['graphite','Graphite']
  ]);
  const system=matchMedia('(prefers-color-scheme: dark)');
  const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
  const save=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
  const validMode=v=>v==='dark'||v==='light';
  let mode=read(modeKey), theme=read(themeKey);
  let explicit=validMode(mode);
  if(!explicit)mode=system.matches?'dark':'light';
  if(!themes.has(theme))theme='lavender';
  function applyMode(){
    root.dataset.mode=mode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',mode==='dark'?'#181320':'#f9f7fc');
    document.querySelectorAll('#theme-mode,[data-control="chat-mode"]').forEach(updateToggle);
  }
  function updateToggle(toggle){
    const next=mode==='dark'?'Switch to light mode':'Switch to dark mode';
    toggle.setAttribute('aria-label',next);
    toggle.title=next;
    toggle.querySelector('span').textContent=mode==='dark'?'☀':'☾';
  }
  function applyTheme(){
    root.dataset.chatTheme=theme;
    document.querySelectorAll('select[data-control="chat-theme"]').forEach(select=>{select.value=theme});
  }
  function chooseMode(){
    mode=mode==='dark'?'light':'dark';explicit=true;save(modeKey,mode);applyMode();
  }
  function controls(parent){
    const menu=document.createElement('div'), modeSwitch=document.createElement('button'), icon=document.createElement('span');
    const label=document.createElement('label'), title=document.createElement('span'), select=document.createElement('select');
    menu.className='chat-appearance';label.className='chat-appearance-label';
    modeSwitch.dataset.control='chat-mode';modeSwitch.type='button';modeSwitch.className='chat-mode';
    icon.setAttribute('aria-hidden','true');modeSwitch.append(icon);updateToggle(modeSwitch);
    modeSwitch.addEventListener('click',chooseMode);
    title.textContent='Chat theme';select.dataset.control='chat-theme';
    for(const [value,name] of themes){
      const option=document.createElement('option');option.value=value;option.textContent=name;select.append(option);
    }
    select.value=theme;
    select.addEventListener('change',()=>{theme=select.value;save(themeKey,theme);applyTheme()});
    label.append(title,select);
    menu.append(label,modeSwitch);
    parent.append(menu);
  }
  applyMode();applyTheme();
  window.thodiAppearance={controls};
  system.addEventListener?.('change',e=>{if(!explicit){mode=e.matches?'dark':'light';applyMode()}});
  window.addEventListener('storage',e=>{
    if(e.key===modeKey||e.key===null){const saved=read(modeKey);explicit=validMode(saved);mode=explicit?saved:(system.matches?'dark':'light');applyMode()}
    if(e.key===themeKey||e.key===null){const saved=read(themeKey);theme=themes.has(saved)?saved:'lavender';applyTheme()}
  });
  document.addEventListener('DOMContentLoaded',()=>{
    document.getElementById('theme-mode')?.addEventListener('click',chooseMode);applyMode();
  });
})();
