import {openGuide,guideTitle,bonusTip,bonusText,intro,profileStatus} from './guide.mjs';
import { numericValidity, decimalText } from './decimal.mjs';
import { evaluateProject } from './simulator.mjs';
import { withoutTargets, ATTRIBUTES, METRICS, STRATEGIES, defaultSettings, inputFromSettings } from './ui-state.mjs';

// Per-unit estimates from the reference perturbations. Cornering slopes
// fit the local load and flow columns of the observed priority matrix.
const effects = {
  chassis: { R: [.0429], D: [0,0,.3], M: [0,0,0,0,0,0,0,0,.2], FC: [0,0,0,0,.001513,.003415] },
  'front-wing': { L: [0,0,0,.13278], I: [0,0,0,0,.022662], H: [0,0,0,0,0,.16843],
    FA: [0,0,0,.001961,.001168,0], P: [0,0,0,0,0,0,0,.2], S: [0,0,0,0,0,0,.4] },
  'rear-wing': { R: [.0286], D: [0,0,.7], L: [0,0,0,.027817], I: [0,0,0,0,.114894],
    H: [0,0,0,0,0,.163042], S: [0,0,0,0,0,0,.3] },
  sidepods: { R: [.0286], M: [0,0,0,0,0,0,0,0,.8], FA: [0,0,0,.000646,.000384], FC: [0,0,0,0,.000642,.001472] },
  underfloor: { R: [.0143], L: [0,0,0,.081834], I: [0,0,0,0,.070784], H: [0,0,0,0,0,.412107], S: [0,0,0,0,0,0,.3] },
  suspension: { R: [.0286], L: [0,0,0,.027077], I: [0,0,0,0,.023612], H: [0,0,0,0,0,.078649],
    P: [0,0,0,0,0,0,0,.8], FA: [0,0,0,.00066,.000398] },
};

export function groups(profile) {
  const sections = [];
  const field = (id, name, unit, value, step, min, max) => ({ id, name, unit, value, step, min, max });
  for (const [type,title,unit] of [['cfd','CFD','0.1 MAUh'],['wind','Galleria del vento','1 ora']]) {
    sections.push({ title, help: 'Bonus per ' + unit + '. La deportanza alta riceve metà del bonus. Usa le unità del pannello strutture.',
      fields: [field(type+'-flow','Resistenza, DRS e flussi','p.p.',type==='cfd' ? .0255 : .015675,.00000001,0,10),
        field(type+'-load','Deportanza','N',type==='cfd' ? .51 : .3135,.000001,0,100),
        ...(type==='cfd' ? [field('cfd-air','Sensibilità flusso','p.p.',.051,.00000001,0,10)] : [])] });
  }
  for (const c of profile.components) {
    const center = evaluateProject(profile, { id:c.id, positions:c.attributes.map(()=>5), duration:5 });
    sections.push({ title:c.name, help:bonusTip,
      fields:c.attributes.flatMap((key,i)=>{
        const unit = ['L','I','H'].includes(key) ? 'kN' : 'p.p.';
        const id = c.id + '-' + key;
        return [field(id,ATTRIBUTES[key],unit,c.competenceCents[i]/100,.01,-100,100),
          field('delta-'+id,ATTRIBUTES[key],unit,center.attributes[i].delta,.01,-100,100)];
      }) });
  }
  sections.push({ internal:true,
    fields:METRICS.flatMap((m,i)=>['current','gap'].map(type=>field(type+i,(type==='current'?'Attuale · ':'Distacco · ')+m.short,type==='current' && m.unit==='p.p.'?'%':m.unit,null,10**-m.digits,0,m.unit==='km/h'?500:m.unit==='G'?20:100))) });
  return sections;
}

export function validateProfile(profile, values) {
  const fields = new Map(groups(profile).flatMap(g=>g.fields.map(f=>[f.id,f])));
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw Error('Profilo non valido');
  for (const [key,v] of Object.entries(values)) {
    const f = fields.get(key);
    if (!f || !Number.isFinite(v) || v < f.min || v > f.max || Math.abs(v/f.step-Math.round(v/f.step)) > 1e-6)
      throw Error('Controlla il valore di ' + (f?.name ?? key));
  }
  return values;
}

export function customize(base, values = {}) {
  if (!Object.keys(values).length) return base;
  validateProfile(base,values);
  const profile = structuredClone(base);
  profile.custom = values;
  for (const c of profile.components) {
    const center = evaluateProject(base, { id:c.id, positions:c.attributes.map(()=>5), duration:5 });
    const slopes = c.attributes.map(key=>effects[c.id][key]);
    c.attributes.forEach((key,i)=>{
      const id = c.id+'-'+key;
      const delta = values['delta-'+id];
      const change = delta != null ? delta-center.attributes[i].delta : (values[id] ?? c.competenceCents[i]/100)-c.competenceCents[i]/100;
      c.competenceCents[i] += Math.round(change*100);
      slopes[i].forEach((coef,k)=>c.vehicle.base[k] += change*coef);
    });
    for (const type of ['cfd','wind']) {
      const old = c.atr[type];
      const updated = old.map((v,i)=>{
        if (!v) return 0;
        const key = c.attributes[i];
        if (['L','I','H'].includes(key)) return (values[type+'-load'] ?? v*(key==='H'?2000:1000))/(key==='H'?2000:1000);
        return values[type+(key==='S'?'-air':'-flow')] ?? v;
      });
      // Preserve calibrated vehicle coefficients, scaling only the affected contributions.
      c.vehicle[type] = c.vehicle[type].map((v,k)=>{
        const project = rates => rates.reduce((sum,r,i)=>sum+r*(slopes[i][k]??0),0);
        const initial = project(old);
        if (initial) return v*(project(updated)/initial);
        return updated.some(Boolean) ? v : 0;
      });
      c.atr[type] = updated;
    }
  }
  return profile;
}

// Import only known, validated configuration fields. Session history stays local.
export function configuration(source) {
  const clean = defaultSettings();
  for (const [key,def] of Object.entries(clean)) {
    const value = source[key];
    if (key === 'durations') {
      for (const id of Object.keys(def)) {
        if (!Number.isInteger(value[id])) throw Error('Durata non valida');
        clean.durations[id] = value[id];
      }
    } else if (key === 'ranks') {
      if (!Array.isArray(value) || value.length !== METRICS.length || !value.every(v=>Number.isInteger(Number(v)) && typeof v === 'string')) throw Error('Griglia non valida');
      clean.ranks = [...value];
    } else {
      if (typeof value !== typeof def) throw Error('Valore non valido');
      clean[key] = value;
    }
  }
  if (!Object.hasOwn(STRATEGIES,clean.strategy)) throw Error('Strategia non valida');
  for (const strategy of Object.keys(STRATEGIES)) inputFromSettings({...clean,strategy});
  return clean;
}

export function bonusSections(base) {
  return groups(base).filter(g=>!g.internal).map(g=>{
    const legacy=new Map(g.fields.filter(f=>f.id.startsWith('delta-')).map(f=>[f.id.slice(6),f.value]));
    return {...g,fields:g.fields.filter(f=>!f.id.startsWith('delta-')).map(f=>{
      if(!legacy.has(f.id))return f;
      const center=legacy.get(f.id), offset=Math.round((f.value-center)*100)/100;
      return {...f,center,min:Math.min(-100,offset-100),max:Math.max(100,offset+100)};
    })};
  });
}
export function bonusValues(base,values) {
  values=withoutTargets(values);
  validateProfile(base,values);
  const out={...values};
  for(const f of bonusSections(base).flatMap(g=>g.fields)){
    const old='delta-'+f.id;
    if(out[old]!=null){
      out[f.id]=Number(bonusText(f,out[old]));
      delete out[old];
    }
  }
  return out;
}

export function openAdvanced(base, settings, apply) {
  let imported = null, resetDraft=false;
  const saved = settings.custom;
  const dialog = document.createElement('dialog');
  dialog.className = 'advanced';
  dialog.setAttribute('aria-labelledby','advanced-title');
  const sections = bonusSections(base);
  const fields = sections.flatMap(g=>g.fields);
  function row(f) {
    return `<div class="custom-row"><label for="adv-${f.id}">${f.name}<small>${f.unit}</small></label>
      <input lang="en" id="adv-${f.id}" type="text" inputmode="decimal" min="${f.min}" max="${f.max}" step="${f.step}" placeholder="${f.value ?? '—'}">
      <button type="button" data-clear="${f.id}" aria-label="Ripristina ${f.name}">↺</button></div>`;
  }
  dialog.innerHTML = `<form>
    <header><h2 id="advanced-title">Personalizzazione avanzata</h2><button type="button" aria-label="Chiudi" data-close>×</button></header>
    <div class="custom-scroll">
    <button class="guide-launch" type="button" data-guide><span><strong>${guideTitle()}</strong><small>Dove trovare i valori nel gioco</small></span><b>›</b></button>
    ${intro}
    <p>Vuoto usa il riferimento. Zero è un valore.</p>
    ${sections.map((g,i)=>`<details ${i===0?'open':''}><summary>${g.title}<small></small></summary>
      ${i>=2&&i<8?'<strong class="bonus-title">Bonus competenza</strong>':''}
      <p>${g.help}</p>${g.fields.map(row).join('')}
      <button type="button" data-reset="${i}">Ripristina sezione</button></details>`).join('')}
    <p>La conversione dei bonus in prestazioni è stimata. Puoi salvare il profilo in un file locale.</p>
    <label class="include-settings"><input type="checkbox" data-include> Includi anche risorse, griglia, durate e strategia</label>
    <div class="profile-tools"><button type="button" data-export>Esporta</button><button type="button" data-import>Importa</button>
    <input type="file" accept=".json" hidden><button type="button" data-standard>Profilo standard</button></div></div>
    <footer><span role="alert"></span><button type="button" data-close>Annulla</button><button type="submit" class="primary-button">Applica</button></footer></form>`;
  document.body.append(dialog);
  const input = id => dialog.querySelector('#adv-'+id);
  const error = dialog.querySelector('[role=alert]');
  const file = dialog.querySelector('[type=file]');
  const include = dialog.querySelector('[data-include]');
  function refresh() {
    error.textContent = '';
    sections.forEach((g,i)=>{
      const count = g.fields.filter(f=>input(f.id).value !== '').length;
      dialog.querySelectorAll('.custom-scroll > details > summary small')[i].textContent = count ? count+(count===1?' modifica':' modifiche') : '';
    });
  }
  function load(values) {
    values=bonusValues(base,values);
    for (const f of fields) input(f.id).value = decimalText(values[f.id]);
    refresh();
  }
  function read() {
    const values = {};
    for (const f of fields) {
      const node = input(f.id);
      const text=node.value.trim().replace('−','-');
      if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) {
        node.value=text.replace(/^\+/,'').replace(/\.$/,'');
      }
      if (!numericValidity(node).valid) {
        for (let d = node.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
        node.focus();
        throw Error('Controlla '+f.name+' ('+f.min+' … '+f.max+', Passo '+decimalText(f.step)+')');
      }
      if (node.value !== '') values[f.id] = Number(node.value);
    }
    return encode(values);
  }
  function encode(values) {
    // Extreme legacy measurements can imply a bonus outside the regular range.
    for(const f of fields)if(f.center!=null && Math.abs(values[f.id])>100){
      values['delta-'+f.id]=Math.round((values[f.id]-f.value+f.center)*100)/100;
      delete values[f.id];
    }
    return validateProfile(base,values);
  }
  dialog.querySelector('form').noValidate = true;
  dialog.oninput = refresh;
  dialog.onclose = async () => {
    // Release focus immediately, keeping the closing layer only while it fades.
    await Promise.allSettled(dialog.getAnimations().map(animation => animation.finished));
    dialog.remove();
    const status=document.querySelector('.advanced-entry small');
    if(status)status.innerHTML=profileStatus(dialog.updatedSettings??settings);
  };
  function commit(values,setup) {
    apply(values,setup);
    dialog.updatedSettings={custom:values,customUpdated:Date.now()};
  }
  dialog.onsubmit = event => {
    event.preventDefault();
    try { commit(read(),include.checked ? imported : null);
      if(resetDraft)try{localStorage.removeItem('f1m24-guide-v1')}catch{}
       dialog.close(); } catch(e) { error.textContent = e.message; }
  };
  dialog.onclick = event => {
    const b = event.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-guide')) {
      try {
        openGuide(sections,bonusValues(base,read()),values=>{
          commit(encode(values),include.checked ? imported : null);
        },applied=>{
          if(applied){dialog.close()}
          b.querySelector('strong').textContent=guideTitle();
        },Boolean(include.checked && imported));
      } catch(e) { error.textContent=e.message; }
      return;
    }
    if (b.hasAttribute('data-close')) return dialog.close();
    if (b.dataset.clear) input(b.dataset.clear).value = '';
    if (b.dataset.reset) for (const f of sections[b.dataset.reset].fields) input(f.id).value = '';
    if (b.hasAttribute('data-standard')) { resetDraft=true; imported = null; include.checked = false; load({}); }
    if (b.hasAttribute('data-import')) file.click();
    refresh();
    if (b.hasAttribute('data-export')) {
      try {
        const setup = include.checked ? configuration(imported ?? settings) : undefined;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify({ format:'f1m24-profile-1', values:read(), setup },null,2)],{type:'application/json'}));
        a.download = 'profilo-sviluppo.json';
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      } catch(e) { error.textContent = e.message; }
    }
  };
  file.onchange = async () => {
    if (!file.files.length) return;
    try {
      if (file.files[0].size > 65536) throw Error();
      const data = JSON.parse(await file.files[0].text());
      if (data.format !== 'f1m24-profile-1') throw Error();
      const setup = data.setup ? configuration(data.setup) : null;
      if (data.values) delete data.values.reserve;
      load(data.values);
      resetDraft=true; imported = setup;
      include.checked = Boolean(setup);
      include.parentElement.lastChild.textContent = setup ? ' Applica anche risorse, griglia, durate e strategia importate' : ' Includi anche risorse, griglia, durate e strategia';
      error.textContent = 'Profilo caricato. Premi Applica per confermare.';
    } catch { error.textContent = 'File non valido. Seleziona un profilo esportato dal calcolatore.'; }
    file.value = '';
  };
  load(saved ?? {});
  dialog.showModal();
}
