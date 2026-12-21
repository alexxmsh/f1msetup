const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const glides = new WeakMap();
const pulses = new WeakMap();
function stopMotion() {
  if (!reduced.matches) return;
  for (const animation of document.getAnimations()) animation.cancel();
  for (const slider of document.querySelectorAll('input[type=range]')) stopGlide(slider);
}
reduced.addEventListener('change',stopMotion);

function press(target) {
  if (reduced.matches) return stopMotion();
  const button = target.closest('button,summary,select,.strategy-option,.check-select,.carryover-option,label:has(input[type=checkbox])');
  if (!button || button.matches(":disabled,:has(input:disabled)") ) return;
  const depth = 1 - Math.min(.045, 5 / button.offsetWidth);
  const start = getComputedStyle(button).transform;
  pulses.get(button)?.cancel();
  pulses.set(button,button.animate([
    {transform:start,easing:'ease-out'},
    {transform:'scale('+depth+')',offset:.35,easing:'ease-in-out'},
    {transform:'scale(1)'},
  ], {duration:210}));
}

export function glide(slider) {
  const last = glides.get(slider);
  const start = last?.position ?? parseFloat(slider.style.getPropertyValue('--fill') || slider.style.getPropertyValue('--range-progress')) / 100;
  const end = (slider.valueAsNumber - Number(slider.min)) / (Number(slider.max)-Number(slider.min));
  if (last) last.stop();
  // Count selectable values, including the minimum. Ranges default to step 1.
  const step = Number(slider.step || 1);
  if (!(step > 0) || Math.floor((Number(slider.max || 100) - Number(slider.min)) / step + 1e-8) + 1 > 11) return;
  if (reduced.matches || !Number.isFinite(start+end) || start === end || !slider.offsetWidth) return;
  const began = performance.now();
  const distance = slider.getBoundingClientRect().width - 16;
  const state = { position:start, stop() {
    cancelAnimationFrame(state.frame);
    slider.style.removeProperty('--travel');
    slider.style.removeProperty('--motion-fill');
    glides.delete(slider);
  }};
  glides.set(slider,state);
  function draw(now) {
    const t = Math.max(0,(now-began)/115);
    if (t >= 1 || reduced.matches || !slider.isConnected) return state.stop();
    state.position = end + (start-end)*(1-t)**3;
    slider.style.setProperty('--travel',(state.position-end)*distance+'px');
    slider.style.setProperty('--motion-fill',state.position*100+'%');
    state.frame = requestAnimationFrame(draw);
  }
  draw(began);
}

export function stopGlide(slider) {
  glides.get(slider)?.stop();
}

const active = new Map();
window.addEventListener('blur',()=>{
  for (const slider of active.values()) slider.classList.remove('adjusting');
  active.clear();
});
document.addEventListener('pointerdown',event=>{
  if (!event.isPrimary || event.button !== 0) return;
  press(event.target);
  if (event.target.matches('input[type=range]')) {
    active.set(event.pointerId,event.target);
    event.target.classList.add('adjusting');
  }
},true);
for (const name of ['pointerup','pointercancel']) document.addEventListener(name,event=>{
  active.get(event.pointerId)?.classList.remove('adjusting');
  active.delete(event.pointerId);
},true);
document.addEventListener('click',event=>{ if (!event.detail && !event.target.matches("input")) press(event.target); },true);
document.addEventListener('input',event=>{
  if (event.target.matches('input[type=range]')) glide(event.target);
},true);

let lastView;
const ease = 'cubic-bezier(.2,.8,.25,1)';
export function transition(workspace, view) {
  const panel = workspace.firstElementChild;
  const previous = lastView;
  lastView = view;
  if (!panel || previous === view || reduced.matches) return;
  const step = Number(view[0]);
  const from = Number(previous?.[0] || 0);
  const x = from && step !== 4 && from !== 4 ? Math.sign(step-from)*9 : 0;
  panel.animate([
    {opacity:.55,translate:x+'px '+(x ? 0 : 5)+'px'},
    {opacity:1,translate:'0px 0px'}
  ],{duration:195,easing:ease});
  if (from && from !== step) document.querySelector('.current .step-number')?.animate(
    [{scale:.84},{scale:1.07,offset:.64},{scale:1}],{duration:245,easing:ease});
}

export function switchPane(button, view) {
  const stage = button.closest('.results-stage');
  const tabs = button.closest('.result-tabs');
  const old = tabs.querySelector('[aria-pressed=true]');
  if (old === button) return;
  const direction = Math.sign(button.offsetLeft - old.offsetLeft);
  const leaving = stage.querySelector('[data-result-pane="'+old.dataset.resultView+'"]');
  for (const animation of leaving?.getAnimations() ?? []) animation.cancel();
  old.setAttribute('aria-pressed','false');
  button.setAttribute('aria-pressed','true');
  stage.dataset.resultView = button.dataset.resultView;
  lastView = view;
  tabs.scrollIntoView({block:'start', behavior:'instant'});
  if (reduced.matches) return;
  const pane = stage.querySelector('[data-result-pane="'+button.dataset.resultView+'"]');
  pane?.animate([{opacity:.4,translate:direction*7+'px 0px'},{opacity:1,translate:'0px 0px'}],
    {duration:185,easing:ease});
}

// Reveal the start of a disclosure only when its content would sit behind
// the sticky controls. Never pull the reader back after a manual scroll.
document.addEventListener('click',event=>{
  const summary = event.target.closest('summary');
  const details = summary?.parentElement;
  if (!details || details.open || event.defaultPrevented) return;
  const scroller = details.closest('.custom-scroll');
  const start = scroller ? scroller.scrollTop : window.scrollY;
  requestAnimationFrame(async()=>{
    if (!details.open) return;
    await Promise.allSettled(details.getAnimations({subtree:true})
      .filter(a=>a.transitionProperty==='height' || a.transitionProperty==='rotate')
      .map(a=>a.finished));
    if (!details.isConnected || !details.open || !summary.getClientRects().length) return;
    if (Math.abs((scroller ? scroller.scrollTop : window.scrollY)-start)>2) return;
    const rect = summary.getBoundingClientRect();
    const bottom = scroller?.getBoundingClientRect().bottom ??
      Math.min(innerHeight,document.querySelector('#actions').getBoundingClientRect().top);
    const top = scroller?.getBoundingClientRect().top ??
      (document.querySelector('.result-tabs')?.offsetHeight || 0);
    const reveal = Math.min(details.getBoundingClientRect().bottom,rect.bottom+180);
    const delta = Math.min(rect.top-top-8,reveal-bottom+12);
    if (delta>1) (scroller || window).scrollBy({top:delta,behavior:reduced.matches?'instant':'smooth'});
  });
});
