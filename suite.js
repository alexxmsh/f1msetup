(()=>{
 const root=document.documentElement, tool=document.body.dataset.tool;
 const trigger=document.querySelector('#suite-switch'),list=document.querySelector('#suite-list');
 const links=[...list.children],key='f1msetup.preferences';
 const labels={it:'Cambia strumento',en:'Switch tool',es:'Cambiar herramienta',pt:'Trocar ferramenta',ru:'Сменить инструмент',fr:'Changer d’outil',nl:'Wissel van hulpmiddel',pl:'Zmień narzędzie',ja:'ツールを切り替える',de:'Werkzeug wechseln'};
 window.suitePrefs=()=>{
   let prefs;
   try{prefs=JSON.parse(localStorage.getItem(key))}catch{}
   const language=[prefs?.language,navigator.language.split('-')[0],'en'].find(l=>Object.hasOwn(labels,l));
   return {language,theme:['dark','light','system'].includes(prefs?.theme)?prefs.theme:'dark'};
 };
 window.suiteSave=patch=>{try{localStorage.setItem(key,JSON.stringify({...window.suitePrefs(),...patch}))}catch{}};
 const label=()=>trigger.setAttribute('aria-label','F1M24 '+tool+' · '+(labels[root.lang.split('-')[0]]||labels.en));
 label();new MutationObserver(label).observe(root,{attributes:true,attributeFilter:['lang']});
 let openedAt=0;
 function show(open,focus=false){
   trigger.setAttribute('aria-expanded',String(open));
   list.inert=!open;
   if(open){
     openedAt=scrollY;
     const rect=trigger.getBoundingClientRect();
     list.style.left=rect.left+'px';list.style.top=Math.max(4,rect.bottom+5)+'px';
   }
   list.classList.toggle('open',open);
   if(focus)(open?list.querySelector('[aria-current]'):trigger).focus({preventScroll:true});
 }
 trigger.addEventListener('click',e=>show(list.inert,e.detail===0));
 const outside=e=>!trigger.contains(e.target)&&!list.contains(e.target);
 for(const type of ['pointerdown','focusin'])document.addEventListener(type,e=>{if(!list.inert&&outside(e))show(false)},true);
 document.addEventListener('keydown',e=>{
   if(e.target!==trigger&&!list.contains(e.target))return;
   if(e.key==='Escape'){show(false,true);return}
   if(['ArrowUp','ArrowDown','Home','End'].includes(e.key)){
     e.preventDefault();show(true);
     links[e.key==='Home'?0:e.key==='End'?1:links.indexOf(e.target)===0?1:0].focus();
   }
 });
 const close=()=>{if(!list.inert)show(false)};
 addEventListener('resize',close);addEventListener('scroll',()=>{if(scrollY!==openedAt)close()},{passive:true});
 list.addEventListener('click',e=>{
   const a=e.target.closest('a');if(!a)return;
   if(a.hasAttribute('aria-current')){e.preventDefault();show(false,true);return}
   if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
   try{sessionStorage.setItem('suite-scroll-'+tool,String(scrollY));sessionStorage.setItem('suite-next',a.pathname)}catch{}
   show(false);list.classList.add('leaving');
 });
 let incoming=false;
 try{incoming=sessionStorage.getItem('suite-next')===location.pathname;sessionStorage.removeItem('suite-next')}catch{}
 if(incoming&&!('onpagereveal' in window)&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
   document.body.classList.add('suite-enter');
   document.body.addEventListener('animationend',e=>{if(e.animationName==='suite-in')document.body.classList.remove('suite-enter')});
 }
 window.suiteReady=()=>{
   if(!incoming)return;
   let y=0;
   try{y=Number(sessionStorage.getItem('suite-scroll-'+tool))}catch{}
   if(y>0)requestAnimationFrame(()=>scrollTo({top:y,behavior:'instant'}));
 };
 if(tool==='Setup')window.suiteReady();
 addEventListener('pageshow',e=>{
   list.classList.remove('leaving');show(false);
   if(e.persisted) {
     const prefs=window.suitePrefs();
     if(prefs.language!==root.lang.split('-')[0]||prefs.theme!==(tool==='Setup'?document.querySelector('#theme').value:document.querySelector('[data-theme-choice][aria-pressed=true]')?.dataset.themeChoice))location.reload();
   }
 });
})();

// First-visit announcement. Only an explicit dismissal or visiting Upgrades is permanent.
(()=>{
 const key='f1msetup.seen.upgrades.v1';
 function remember(){try{localStorage.setItem(key,'1')}catch{}}
 if(document.body.dataset.tool==='Upgrades'){remember();return}
 function seen(){try{return localStorage.getItem(key)==='1'}catch{return false}}
 if(seen()||scrollY>0)return;
 const copy={
 it:['Scopri Upgrades','NOVITÀ','Dal logo puoi passare da Setup a Upgrades per pianificare lo sviluppo della vettura.','Prova Upgrades','Chiudi avviso'],
 en:['Discover Upgrades','NEW','Use the logo to switch from Setup to Upgrades and plan your car development.','Try Upgrades','Dismiss announcement'],
 de:['Upgrades entdecken','NEU','Über das Logo wechselst du von Setup zu Upgrades und planst die Entwicklung deines Autos.','Upgrades testen','Hinweis schließen'],
 es:['Descubre Upgrades','NUEVO','Pulsa el logotipo para pasar de Setup a Upgrades y planificar el desarrollo del coche.','Probar Upgrades','Cerrar aviso'],
 fr:['Découvrir Upgrades','NOUVEAU','Appuyez sur le logo pour passer de Setup à Upgrades et planifier le développement de votre voiture.','Essayer Upgrades','Fermer l’annonce'],
 pt:['Conheça Upgrades','NOVO','Toque no logotipo para mudar de Setup para Upgrades e planejar o desenvolvimento do carro.','Testar Upgrades','Fechar aviso'],
 ru:['Раздел Upgrades','НОВИНКА','Нажмите на логотип, чтобы перейти из Setup в Upgrades и спланировать развитие машины.','Открыть Upgrades','Закрыть уведомление'],
 nl:['Ontdek Upgrades','NIEUW','Tik op het logo om van Setup naar Upgrades te gaan en de ontwikkeling van je auto te plannen.','Probeer Upgrades','Melding sluiten'],
 pl:['Poznaj Upgrades','NOWOŚĆ','Dotknij logo, aby przejść z Setup do Upgrades i zaplanować rozwój bolidu.','Wypróbuj Upgrades','Zamknij komunikat'],
 ja:['Upgrades を発見','新機能','ロゴをタップすると、Setup から Upgrades に切り替えてマシンの開発計画を立てられます。','Upgrades を試す','お知らせを閉じる']
 };
 const logo=document.querySelector('#suite-switch'),card=document.createElement('aside');
 card.id='suite-news';
 card.setAttribute('aria-labelledby','news-heading');
 card.innerHTML='<div><div class="news-title"><strong id="news-heading"></strong><span></span></div><button type="button"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button><p></p><a href="development.html"><span></span><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16m-6-6 6 6-6 6"/></svg></a></div>';
 document.body.append(card);
 const find=s=>card.querySelector(s);
 function localize(){
   const [title,badge,body,cta,close]=copy[document.documentElement.lang.split('-')[0]]||copy.en;
   find('strong').textContent=title;find('.news-title span').textContent=badge;
   find('p').textContent=body;find('a span').textContent=cta;find('button').setAttribute('aria-label',close);
 }
 function place(){
   const car=logo.querySelector('.machine').getBoundingClientRect(),word=logo.querySelector('.suite-label').getBoundingClientRect();
   const left=car.width?car.left:word.left;
   const center=(left+word.right)/2;
   card.style.left=left+'px';
   card.style.setProperty('--pin',center-left+'px');
   card.style.setProperty('--level',logo.getBoundingClientRect().bottom+10+'px');
 }
 const observer=new MutationObserver(localize);
 observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
 localize();place();
 const ac=new AbortController(),signal=ac.signal;
 function dismiss(permanent=false){
   if(signal.aborted)return;
   if(permanent)remember();
   ac.abort();observer.disconnect();
   if(card.contains(document.activeElement))logo.focus({preventScroll:true});
   card.inert=true;card.classList.add('closing');
   Promise.allSettled(card.getAnimations().map(a=>a.finished)).then(()=>card.remove());
 }
 find('button').onclick=()=>dismiss(true);
 logo.addEventListener('click',()=>dismiss(),{signal});
 logo.addEventListener('keydown',e=>{if(e.key.startsWith('Arrow'))dismiss()},{signal});
 addEventListener('resize',place,{signal});
 addEventListener('scroll',()=>{if(scrollY>0)dismiss()},{passive:true,signal});
 addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]'))dismiss(true)},{signal});
 addEventListener('pageshow',()=>{if(seen()||scrollY>0)dismiss()},{signal});
 addEventListener('storage',e=>{if(e.key===key&&seen())dismiss()},{signal});
})();