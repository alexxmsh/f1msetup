import { decimalText } from './decimal.mjs';
const key = 'f1m24-guide-v1';
function draft() {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
const steps=9;
function stepIndex(d) {
  // Both the former performance page and the old review now open the review.
  return Number.isInteger(d?.step)&&d.step>=0&&d.step<=steps ? Math.min(d.step,steps-1) : -1;
}
export function guideStep() {
  return stepIndex(draft())+1;
}
export function guideTitle() {
  return guideStep()?'Riprendi la guida':'Configurazione guidata';
}
export function profileStatus(settings) {
  const step=guideStep();
  if(step)return '<span>Riprendi la guida</span> · '+step+'/'+steps;
  if(!Object.keys(settings.custom??{}).length)return 'Facoltativa · Profilo standard';
  const date=new Date(settings.customUpdated);
  return '<span>Profilo personalizzato</span>'+(Number.isFinite(date.getTime())?' · '+date.toLocaleDateString(globalThis.document?.documentElement.lang||'it'):'');
}
export const intro=`<aside class="profile-intro"><details open>
  <summary>Personalizzazione facoltativa</summary>
  <p>Il calcolatore è pronto all’uso. Per stime più precise inserisci i dati della tua partita. Lascia vuoti i campi per usare i valori predefiniti.</p>
  <p>Piccole variazioni dei bonus di solito incidono poco sulle impostazioni consigliate. Ricontrollali dopo cambiamenti importanti alle strutture o alle competenze. Non serve farlo a ogni periodo ATR.</p>
</details></aside>`;
export const bonusTip='Seleziona ogni attributo e copia il valore «Competenza e strutture» dal pannello centrale.';

// Convert a legacy centre measurement into the equivalent expertise bonus.
export function bonusText(f,v) {
  if(v===''||v==null)return '';
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(String(v))||Math.abs(Number(v))>100||
     Math.abs(Number(v)*100-Math.round(Number(v)*100))>1e-6)return '!';
  return decimalText((Math.round(f.value*100)+Math.round(Number(v)*100)-Math.round(f.center*100))/100);
}

// Viewports and highlights in the source screenshots, scaled with their container.
export const examples = {
  cfd:['cfd',720,478,162,228,147,178,22,44,104],
  wind:['wind',720,478,162,228,127,178,22,44,42],
  bonus:['bonus',720,271,70,190,43,124,18,57,21],
};
// Row centres measured in the same coordinate system as the viewports.
const markers = {
  cfd:[33,52,111],wind:[33,52]
};
function picture(type,zoom=false) {
  const [,,,,w,h,l,t,a,b]=examples[type];
  return `<span class="guide-photo" data-photo="${type}" style="aspect-ratio:${w}/${h}">
    <img alt="" src="./upgrades/assets/guide-${type}.webp">
    ${zoom?(markers[type]??[]).map((cy,i)=>`<b aria-hidden="true" style="left:${100*(l-7)/w}%;top:${100*cy/h}%">${i+1}</b>`).join(''):''}
    <i style="left:${100*l/w}%;top:${100*t/h}%;width:${100*a/w}%;height:${100*b/h}%"></i></span>`;
}

export function openGuide(groups, initial, commit, exited, withSetup=false) {
  const all=groups.flatMap(g=>g.fields);
  let introOpen=true;
  const original=id=>decimalText(initial[id]);
  const stored=draft();
  let step=Math.max(0,stepIndex(stored));
  const changes=Object.create(null);
  for(const f of all){
    const id=f.id, old='delta-'+id, edits=stored?.changes;
    if(!edits)continue;
    let v=edits[id], base=stored.base?.[id]??'';
    if(f.center!=null && (Object.hasOwn(edits,old)||stored.base?.[old])){
      if(stored.base?.[old])base=bonusText(f,stored.base[old]);
      if(edits[old])v=bonusText(f,edits[old]);
      else if(v==null&&edits[old]==='')v='';
    }
    if(typeof v==='string' && v.length<=32 && base===original(id))changes[id]=v;
  }
  const value=id=>changes[id]??original(id);
  const component=i=>i>=2 && i<8;
  const dialog=document.createElement('dialog');
  dialog.className='advanced guide';
  dialog.setAttribute('aria-labelledby','guide-heading');
  document.body.append(dialog);
  const find=s=>dialog.querySelector(s);
  function save() {
    const status=find('.guide-status');
    try {
      const base=Object.fromEntries(Object.keys(changes).map(id=>[id,original(id)]));
      localStorage.setItem(key,JSON.stringify({step,changes,base}));
      status.textContent='Bozza salvata';
    } catch { status.textContent='Bozza non salvata'; }
  }
  function change(id,v){
    if (original(id)===v) delete changes[id];
    else changes[id]=v;
  }
  function valid(f){
    const text=value(f.id);
    if (!text) return true;
    const n=Number(text);
    return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) && n>=f.min && n<=f.max &&
      Math.abs(n/f.step-Math.round(n/f.step))<=1e-6;
  }
  function row(f,index){
    return `<div class="guide-field">
      <label for="guide-${f.id}"><b>${index+1}</b> ${f.name}<small>${f.unit}</small>
</label>
      ${f.min<0?'<button type="button" data-sign aria-label="Cambia segno · '+f.name+'">±</button>':''}
      <input id="guide-${f.id}" data-key="${f.id}" type="text" inputmode="decimal" autocomplete="off" maxlength="32" placeholder="${f.value??'—'}" lang="en">
      <button type="button" data-clear-guide aria-label="Ripristina · ${f.name}">↺</button>
      <small role="alert" hidden>Controlla · ${f.min} … ${f.max} · Passo ${decimalText(f.step)}</small></div>`;
  }
  function example(type){
    const caption=type==='bonus'?'Telaio':groups[step].title;
    return `<button class="guide-example" type="button" data-zoom="${type}">${picture(type)}
      <span>Esempio · ${caption}</span><strong>＋ Ingrandisci</strong></button>`;
  }
  function instructions(g) {
    const type=['cfd','wind'][step]??'bonus';
    const route=step===0?'Strutture → Sviluppo auto → Simulatore CFD':step===1?'Strutture → Sviluppo auto → Galleria del vento':
      'Auto → Sviluppo componenti → Progettazione → '+g.title+'<br>Fase 2 · Priorità attributo';
    const tip=step<2?'Nel riquadro a destra copia gli effetti per sessione. Per il primo campo usa Flusso centrale. <b>Bonus per '+(step?'1 h':'0.1 MAUh')+'</b>':
      bonusTip;
    return `${step===0?intro:''}<div class="guide-route">${route}</div>
      ${component(step)?'<strong class="bonus-title">Bonus competenza</strong>':''}
      <div class="guide-help"><p>${tip}</p>${example(type)}</div>
      <p class="guide-hint">Vuoto usa il riferimento. Zero è un valore.</p>
      ${g.fields.map(row).join('')}`;
  }
  function review(){
    const note=withSetup?'<p>Applica anche risorse, griglia, durate e strategia importate</p>':'';
    return note+groups.map((g,i)=>{
      const active=g.fields.filter(f=>value(f.id)!=='');
      const edits=g.fields.filter(f=>Object.hasOwn(changes,f.id));
      const count=g.fields.length;
      return `<button type="button" class="guide-review" data-edit="${i}"><strong>${g.title}</strong>
        <span>${active.length}/${count}　›</span>
        ${edits.map(f=>`<small>${f.name} · ${original(f.id)||'Standard'} → ${value(f.id)===''?'Standard':valid(f)?decimalText(Number(value(f.id))):'!'} ${f.unit}</small>`).join('')}</button>`;
    }).join('');
  }
  function show(next=step){
    if(find(".profile-intro details"))introOpen=find(".profile-intro details").open;
    const dir=next<step?-1:1;
    step=next;
    const final=step===groups.length;
    const names=[...groups.map(g=>g.title),'Riepilogo'];
    dialog.innerHTML=`<form novalidate>
      <header><h2 id="guide-heading">Configurazione guidata</h2><button type="button" data-close aria-label="Chiudi">×</button></header>
      <div class="guide-progress"><div><b>${step+1} / ${names.length}</b>
      <select aria-label="Passo">${names.map((n,i)=>`<option value="${i}" ${step===i?'selected':''}>${n}</option>`).join('')}</select></div>
      <progress max="${names.length}" value="${step+1}"></progress></div>
      <div class="custom-scroll" tabindex="-1">${final?review():instructions(groups[step])}
      <button type="button" class="guide-reset" data-revert>Torna ai valori iniziali</button></div>
      <div class="guide-feedback"><small class="guide-status"></small><small role="alert"></small></div>
      <footer><button type="button" data-prev>${step?'Indietro':'Chiudi'}</button>
      ${final?'':'<button type="button" data-skip>Salta</button>'}
      <button type="submit" class="primary-button">${final?'Applica':'Avanti'} →</button></footer></form>`;
    if(!introOpen && step===0)find(".profile-intro details").open=false;
    for(const input of dialog.querySelectorAll('[data-key]')) input.value=value(input.dataset.key);
    if(dialog.open){
      find('.custom-scroll').focus({preventScroll:true});
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
        find('.custom-scroll').animate([{opacity:.55,translate:dir*6+'px 0'},{opacity:1,translate:'none'}],{duration:165,easing:'ease-out'});
    }
    save();
  }
  function edit(node) {
    const id=node.dataset.key;
    const text=node.value.trim().replace('−','-');
    change(id,text);
    const line=node.closest('.guide-field');
    line.querySelector('[role=alert]').hidden=true;
    node.removeAttribute('aria-invalid');
    save();
  }
  function check(list){
    const bad=list.find(f=>!valid(f));
    if(!bad)return true;
    const i=groups.findIndex(g=>g.fields.includes(bad));
    if(i!==step)show(i);
    const input=find('#guide-'+bad.id);
    input.setAttribute('aria-invalid','true');
    input.closest('.guide-field').querySelector('[role=alert]').hidden=false;
    input.focus();
    input.scrollIntoView({block:'center'});
    return false;
  }
  dialog.oninput=e=>{if(e.target.dataset.key)edit(e.target)};
  dialog.onchange=e=>{if(e.target.matches('select'))show(Number(e.target.value))};
  dialog.onsubmit=e=>{
    e.preventDefault();
    if(step<groups.length){
      if(check(groups[step].fields))show(step+1);
      return;
    }
    if(!check(all))return;
    const profile=Object.fromEntries(all.filter(f=>value(f.id)!=='').map(f=>[f.id,Number(value(f.id))]));
    try { commit(profile); } catch(error){find('.guide-feedback [role=alert]').textContent=error.message;return}
    try{localStorage.removeItem(key)}catch{}
    dialog.close('applied');
  };
  dialog.onclick=e=>{
    const button=e.target.closest('button');
    if(!button)return;
    const d=button.dataset;
    if('close' in d || ('prev' in d && !step))return dialog.close();
    if('prev' in d)return show(step-1);
    if('edit' in d)return show(Number(d.edit));
    if('skip' in d || 'revert' in d){
      for(const f of groups[step]?.fields??all) delete changes[f.id];
      return show(step+Number('skip' in d));
    }
    if('sign' in d || 'clearGuide' in d){
      const input=button.parentElement.querySelector('input');
      input.value='clearGuide' in d?'':input.value.startsWith('-')?input.value.slice(1):'-'+input.value.replace(/^\+/,'');
      edit(input);
      if('sign' in d) input.focus();
    }
    if(d.zoom){
      const zoom=document.createElement('dialog');
      zoom.className='advanced guide-zoom';
      const title=d.zoom==='bonus'?'Esempio · Telaio':groups[step].title;
      zoom.setAttribute('aria-label',title);
      zoom.innerHTML=`<header><h2>${title}</h2><button type="button" data-close aria-label="Chiudi">×</button></header>
        <div>${picture(d.zoom,true)}</div>`;
      document.body.append(zoom);
      zoom.querySelector('button').onclick=()=>zoom.close();
      zoom.onclose=()=>removeLayer(zoom);
      zoom.showModal();
      const box=zoom.querySelector('div');
      const first=box.querySelector('b');
      const highlight=box.querySelector('i');
      const end=Math.max(first?.offsetLeft??0,highlight.offsetLeft+highlight.offsetWidth);
      box.scrollLeft=Math.max(0,end-box.clientWidth+14);
    }
  };
  async function removeLayer(layer){
    await Promise.allSettled(layer.getAnimations().map(a=>a.finished));
    layer.remove();
  }
  dialog.onclose=()=>{exited(dialog.returnValue==='applied');removeLayer(dialog)};
  show();
  dialog.showModal();
}
