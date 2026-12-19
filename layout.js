const settings = ['Ala anteriore','Ala posteriore','Barre antirollio','Campanatura','Convergenza']
const handling = ['Sovrasterzo','Stabilità in frenata','Sterzata','Trazione','Rettilinei']
const maxima = [20,14,8,16,20]
const setupIcons = [
  `<svg aria-hidden="true" viewBox="0 0 32 32" fill="currentColor">
    <path d="M12 4H20L18.6 18Q18 22 16 22T13.4 18Z"/>
    <path d="M2 10H5V25H2ZM27 10H30V25H27Z"/>
    <path fill="none" stroke="currentColor" stroke-width="2.4" d="M4 13Q9 13 12 16M28 13Q23 13 20 16M3 23Q9 23 13 26H19Q23 23 29 23"/>
    <path fill="none" stroke="var(--accent)" stroke-width="2.8" stroke-linecap="round" d="M5 18Q9 18 12 21M27 18Q23 18 20 21"/>
  </svg>`.replace(/>\s+</g,'><'),
  `<svg aria-hidden="true" viewBox="0 0 32 32" fill="currentColor">
    <path d="M2 4H30V11Q30 17 24 17H8Q2 17 2 11ZM5 7V11Q5 14 9 14H23Q27 14 27 11V7Z" fill-rule="evenodd"/>
    <path d="M14.5 16H17.5V23H14.5ZM8 24L12 21H20L24 24V26H8Z"/>
    <rect x="2" y="18" width="5" height="10" rx="1.5"/><rect x="25" y="18" width="5" height="10" rx="1.5"/>
    <path stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" d="M8 10.5H24"/>
  </svg>`.replace(/>\s+</g,'><'),
  ['M2 6H5V17H2ZM19 6H22V17H19ZM5 12H19','M5 9H9V16H15V9H19'],
  ['M2 17L5 5L9 6L6 18ZM22 17L19 5L15 6L18 18ZM1 21H23','M12 4V14M9.5 11.5L12 14L14.5 11.5'],
  ['M2 6L6 5L9 18L5 19ZM22 6L18 5L15 18L19 19ZM12 3V6M12 18V21','M8 12H16M10 10L8 12L10 14M14 10L16 12L14 14']
]
const feedbackIcons = [
  `<svg aria-hidden="true" viewBox="1 0 30 30" fill="none" stroke-linecap="round">
    <path d="M5.5 18Q4.3 23 11 27M20.9 23Q21 26 26 28" stroke="var(--accent)" stroke-width="2.25"/>
    <g transform="rotate(18 16 13)" fill="currentColor">
      <path d="M9 2H23V4.5H17.2L17.6 9L20 12L19 17L17.5 19V21H14.5V19L13 17L12 12L14.4 9L14.8 4.5H9Z"/>
      <path stroke="currentColor" stroke-width="1.7" d="M9 8H23M8 18H24"/>
      <rect x="10" y="20" width="12" height="2.6" rx=".6"/>
      <rect x="6" y="15.5" width="4.3" height="6.4" rx="1"/>
      <rect x="21.7" y="15.5" width="4.3" height="6.4" rx="1"/>
      <rect x="7" y="5" width="4" height="6" rx="1" transform="rotate(-18 9 8)"/>
      <rect x="21" y="5" width="4" height="6" rx="1" transform="rotate(-18 23 8)"/>
      <ellipse cx="16" cy="12.8" rx="1.45" ry="2.2" fill="var(--surface)"/>
    </g>
  </svg>`.replace(/>\s+</g,'><'),
  ['M16 4A9 9 0 1 0 16 20M15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12','M17 6H20Q23 12 20 18H17L15 16Q17 12 15 8Z'],
  `<svg aria-hidden="true" viewBox="0 0 48 48" fill="currentColor">
    <path fill-rule="evenodd" d="M8 11Q24 7 40 11C48 13 48 30 44 39L40 37Q45 25 36 28L35 33C34 39 14 39 13 33L12 28Q3 25 8 37L4 39C0 30 0 13 8 11ZM9 17Q2 26 12 23V18ZM39 17Q46 26 36 23V18Z"/>
    <g fill="var(--surface)">
      <rect x="15" y="12" width="18" height="12" rx="2"/>
      <circle cx="9" cy="14" r="1.7"/><circle cx="39" cy="14" r="1.7"/>
      <circle cx="17" cy="29" r="2"/><circle cx="31" cy="29" r="2"/>
      <circle cx="24" cy="30" r="3.5"/>
    </g>
    <rect x="17.5" y="14.5" width="13" height="7" rx=".8" fill="var(--accent)"/>
    <circle cx="24" cy="30" r="1.7" fill="var(--accent)"/>
  </svg>`.replace(/>\s+</g,'><'),
  ['M7 3H17Q19 3 19 5V15Q19 17 17 17H7Q5 17 5 15V5Q5 3 7 3ZM3 21H21','M6 6L10 8M18 6L14 8M6 11L10 13M18 11L14 13'],
  ['M3 21L8 3M21 21L16 3','M12 21V16M12 12V9M12 5V3']
]
function metricIcon(icon) {
  if (typeof icon === 'string') return icon
  const [part,accent] = icon
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${part}"/><path d="${accent}" stroke="var(--accent)" stroke-width="1.8"/></svg>`
}
function panel(suffix, number) {
  const sliders = settings.map((label,i)=>{
    const key = 'ABCDE'[i]+suffix
    return `<div class="row"><label class="metric" for="slider-${key}">${metricIcon(setupIcons[i])}<span>${label}</span></label>
      <input type="range" min="0" max="${maxima[i]}" id="slider-${key}">
      <output id="value-${key}"></output></div>`
  }).join('')
  const judgments = handling.map((label,i)=>{
    const key = 'abcde'[i]+suffix
    return `<div class="row"><span class="metric">${metricIcon(feedbackIcons[i])}<span>${label}</span></span>
      <div class="bar">
        <div id="interval-bar-previous-${key}"></div><div id="interval-bar-${key}"></div>
        <i id="suggested-marker-${key}"></i><b id="current-marker-${key}"></b>
      </div>
      <button id="button-${key}" class="choice" data-judgment="u" data-label="${label}">Unknown</button></div>`
  }).join('')
  return `<section data-nosnippet aria-label="Pilota ${number}">
    <h1>Pilota ${number}</h1>
    <h2>Assetto <button id="preset-button${suffix}">Ripristina preset</button></h2>
    ${sliders}
    <h2>Feedback <small><i></i> Suggerito <b></b> Attuale</small></h2>
    ${judgments}
    <div role="status"><span id="messages${suffix}"></span></div>
    <footer><button id="calculate-button${suffix}">Calcola</button>
    <button id="undo-button${suffix}" disabled>Annulla</button>
    <button id="reset-button${suffix}">Reset</button></footer>
  </section>`
}
document.querySelector('main').innerHTML = panel('',1)+panel('_2',2)
const tabs = [...document.querySelectorAll('nav button')]
function reveal(element, offset, duration) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  for (const animation of element.getAnimations()) animation.cancel()
  element.animate([{opacity:.72, transform:offset}, {opacity:1,transform:'none'}],
    {duration, easing:'ease-out'})
}
tabs.forEach((tab,i)=>tab.onclick=()=>{
  if (tab.getAttribute('aria-pressed') === 'true') return
  tabs.forEach(item=>item.setAttribute('aria-pressed',String(item===tab)))
  document.querySelector('main').classList.toggle('second', i===1)
  if (tab.offsetWidth) {
    reveal(document.querySelectorAll('main section')[i], i ? 'translateX(6px)' : 'translateX(-6px)', 150)
  }
})


const closingDialogs=new WeakSet()
async function dismissDialog(dialog) {
  if (closingDialogs.has(dialog) || !dialog.open) return
  closingDialogs.add(dialog)
  const animations=dialog.getAnimations({subtree:true}).filter(a=>
    a.animationName==='settings-in' || a.animationName==='backdrop-in')
  if (animations.length) {
    for (const animation of animations) animation.reverse()
    await Promise.allSettled(animations.map(a=>a.finished))
  }
  dialog.close()
  closingDialogs.delete(dialog)
}


