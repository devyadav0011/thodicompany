(() => {
 const el=(tag,txt,cls='')=>{const node=document.createElement(tag);node.className=cls;node.textContent=txt;return node};
 const categories=['All games',...new Set(multiplayerCatalog.map(g=>g.category))];
 // One renderer for both the public directory and the in-chat game picker.
 window.renderThodiArcade=(parent,{category='All games',select,filter,compact=false,preferred}={})=>{
   const tabs=el('div','','arcade-filters');
   tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Game categories');parent.append(tabs);
   for(const name of categories){
     const b=el('button',name,'control');b.type='button';b.dataset.control='category:'+name;b.setAttribute('aria-pressed',String(category===name));b.onclick=()=>filter(name,b.dataset.control);tabs.append(b);
   }
   const grid=el('div','',compact?'arcade-grid compact':'arcade-grid');
   for(const g of multiplayerCatalog.filter(g=>category==='All games'||category===g.category)){
     const card=el('button','','arcade-card');card.type='button';card.dataset.control='game:'+g.id;
     if(preferred===g.id)card.classList.add('preferred');
     const icon=el('span',g.icon,'arcade-icon');icon.setAttribute('aria-hidden','true');card.append(icon);
     const content=el('span','','arcade-card-text');
     content.append(el('strong',g.title),el('span',g.description,'arcade-card-description'));
     card.append(content);card.onclick=()=>select(g.id);grid.append(card);
   }
   parent.append(grid);
 };
 const section=document.getElementById('arcade-directory');
 if(!section)return;
 document.getElementById('arcade-count').textContent=multiplayerCatalog.length+' games';
 function draw(category,focus){
   section.replaceChildren();
   window.renderThodiArcade(section,{
     category,filter:draw,
     select:id=>window.dispatchEvent(new CustomEvent('thodi:play-together',{detail:id})),
   });
   if(focus)[...section.querySelectorAll('button')].find(b=>b.dataset.control===focus)?.focus({preventScroll:true});
 }
 draw('All games');
})();
