(() => {
  const features=document.getElementById('pilot-features');
  const unlock=document.getElementById('pilot-unlock');
  if(!features||!unlock)return;
  async function check(code){
    const r=await fetch('/api/pilot', code===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'text/plain; charset=utf-8'},body:code});
    const data=await r.json();
    if(!r.ok)throw new Error(data.error||'Pilot access is temporarily unavailable.');
    return data.allowed;
  }
  function show(){
    features.hidden=false;
    unlock.textContent='Open private rooms';
    unlock.onclick=()=>{location.hash='shared';};
    if(location.hash.startsWith('#room='))window.dispatchEvent(new Event('thodi:pilot-unlocked'));
  }
  unlock.onclick=()=>{
    open('Unlock private rooms');
    para('A pilot code is needed for private group rooms only. Random chat and its games don’t need a code.');
    const form=document.createElement('form'), l=document.createElement('label'), input=document.createElement('input');
    l.className='live-field';l.textContent='Pilot code';input.type='password';input.required=true;input.autocomplete='off';input.maxLength=160;l.append(input);form.append(l);panel.append(form);
    const go=button('Unlock the pilot',()=>{},form);go.type='submit';
    const note=status();
    form.onsubmit=async e=>{
      e.preventDefault();go.disabled=true;
      try{if(await check(input.value.trim())){input.value='';const joining=location.hash.startsWith('#room=');show();if(!joining){d.close();location.hash='shared';}}}
      catch(e){note.textContent=e.message;}
      finally{go.disabled=false;}
    };
  };
  check().then(allowed=>{if(allowed)show();else if(location.hash.startsWith('#room='))unlock.click();}).catch(()=>{});
})();
