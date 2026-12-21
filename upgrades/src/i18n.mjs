import { messages } from './messages.mjs';

const locales = ['en','ru','es','de','pt','fr','nl','pl','ja'];
const names = { it:'Italiano', en:'English', ru:'Русский', es:'Español', de:'Deutsch', pt:'Português (BR)', fr:'Français', nl:'Nederlands', pl:'Polski', ja:'日本語' };
const storageKey = 'f1m24-development-language';
const keys = Object.keys(messages).sort((a,b)=>b.length-a.length);
const phrases = new RegExp('(?<![\\p{L}])(?:'+keys.map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')(?![\\p{L}])','gu');
let column = -1;

export function translate(text) {
  if (column < 0 || !text) return text;
  return text.replace(/(\d+)ª/g,'#$1').replace(phrases, key=>messages[key][column])
    .replace(/(\d) di (\d)/g,'$1 / $2');
}

// Keep original text for live language changes. Only text nodes and accessible
// labels are translated, never form values, storage keys or component IDs.
const originals = new WeakMap();
function localize(node) {
  if (node.nodeType === Node.ELEMENT_NODE && node.matches('svg,script,style,[translate=no]')) return;
  const attributes = node.nodeType === Node.TEXT_NODE ? ['text'] : ['aria-label','aria-valuetext','title'];
  for (const attr of attributes) {
    const current = attr === 'text' ? node.data : node.getAttribute?.(attr);
    if (!current?.trim()) continue;
    const cache = originals.get(node) ?? {};
    const previous = cache[attr];
    const source = previous?.display === current ? previous.source : current;
    const display = translate(source);
    cache[attr] = {source,display};
    originals.set(node,cache);
    if (display !== current) {
      if (attr === 'text') node.data = display;
      else node.setAttribute(attr,display);
    }
  }
  for (const child of node.childNodes) localize(child);
}

export function installLanguages() {
  const selector = document.querySelector('#language');
  for (const [code,name] of Object.entries(names)) selector.add(new Option(name,code));
  function update(code) {
    selector.value = code;
    column = locales.indexOf(code);
    document.documentElement.lang = code === 'pt' ? 'pt-BR' : code;
    localize(document.body);
    localize(document.querySelector('title'));
  }
  let saved;
  try { saved = window.suitePrefs().language; } catch {}
  update(Object.hasOwn(names,saved) ? saved : 'it');
  selector.onchange = () => {
    update(selector.value);
    try { window.suiteSave({language:selector.value}); } catch {}
  };
  const observer = new MutationObserver(records=>{
    for (const record of records) {
      if (record.target.parentElement?.closest('[translate=no]')) continue;
      if (record.type === 'childList') {
        for (const node of record.addedNodes) localize(node);
      } else localize(record.target);
    }
  });
  observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','title','aria-valuetext']});
}
