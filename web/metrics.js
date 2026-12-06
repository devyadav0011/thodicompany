(() => {
  const consentKey='thodi-metrics-consent-v1';
  const idKey='thodi-metrics-id-v1';
  const sourceKey='thodi-metrics-source-v1';
  const qaKey='thodi-metrics-qa-v1';
  const query=new URLSearchParams(location.search);
  const storage=(which,key,value)=>{
    try{
      const store=window[which];
      if(value===undefined)return store.getItem(key);
      if(value===null)store.removeItem(key);else store.setItem(key,value);
      return true;
    }catch{return value===undefined?null:false;}
  };
  if(query.get('qa')==='1')storage('sessionStorage',qaKey,'1');
  const disabled=['localhost','127.0.0.1','[::1]'].includes(location.hostname)||
    query.get('qa')==='1'||storage('sessionStorage',qaKey)==='1'||
    navigator.doNotTrack==='1'||navigator.doNotTrack==='yes'||window.doNotTrack==='1'||navigator.globalPrivacyControl===true;
  if(disabled)return;
  const footer=document.querySelector('footer');if(!footer)return;
  const sources=new Set(['direct','whatsapp','linkedin','nimblux','instagram','telegram','discord','campus','google']);
  // Do not store an attribution value before the person opts in.
  const campaignSource=query.get('utm_source')?.toLowerCase();
  const currentSource=sources.has(campaignSource)?campaignSource:'direct';
  const settings=document.createElement('details');
  settings.className='wrap';settings.id='privacy-settings';
  const title=document.createElement('summary');title.textContent='Privacy & optional usage counts';settings.append(title);
  const desc=document.createElement('p');
  desc.textContent='Opt in to count when this browser finishes a game, at most once every 30 days. We save an anonymous browser ID, game type and a short campaign label. No chat, names, email or IP in these counts. Games work either way.';
  settings.append(desc);
  const ctl=document.createElement('button');ctl.className='quiet';ctl.type='button';settings.append(ctl);
  const msg=document.createElement('p');msg.setAttribute('role','status');settings.append(msg);
  footer.before(settings);
  let consent=storage('localStorage',consentKey)==='yes',inflight=false;
  const refresh=()=>{ctl.textContent=consent?'Turn usage counts off':'Allow anonymous usage counts';};
  ctl.onclick=()=>{
    if(consent){
      storage('localStorage',consentKey,'no');storage('localStorage',idKey,null);storage('localStorage',sourceKey,null);
      consent=false;msg.textContent='Future counting is off. Previous totals remain anonymous.';
    }else{
      const id=window.crypto?.randomUUID?.();
      if(!id||!storage('localStorage',idKey,id)||!storage('localStorage',sourceKey,currentSource)||!storage('localStorage',consentKey,'yes')){
        storage('localStorage',idKey,null);storage('localStorage',sourceKey,null);
        msg.textContent='Counting stays off; this browser did not save the setting.';return;
      }
      consent=true;msg.textContent='Counting is on. Your next completed game can be counted.';
    }
    refresh();
  };
  refresh();
  window.addEventListener('storage',e=>{if(e.key===consentKey||e.key===null){consent=storage('localStorage',consentKey)==='yes';refresh();}});
  window.addEventListener('thodi:activation',async e=>{
    const mode=e.detail?.mode;
    if(!consent||inflight||!['solo','multiplayer'].includes(mode)||storage('localStorage',consentKey)!=='yes')return;
    const browserId=storage('localStorage',idKey),source=storage('localStorage',sourceKey);
    if(!browserId||!sources.has(source))return;
    inflight=true;
    try{
      await fetch('/api/metrics/event',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({consent:true,browserId,source,mode}),keepalive:true,cache:'no-store'});
    }catch{}finally{inflight=false;}
  });
})();
