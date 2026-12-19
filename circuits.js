// Same order as DEFAULT_PRESETS, including the neutral setup at index zero.
const regions = ['', 'bh','sa','au','jp','cn','us','it','mc','ca','es','at','gb',
  'hu','be','nl','it','az','sg','us','mx','br','us','qa','ae']
const neutralNames = {
  pt:'Neutro', fr:'Neutre', nl:'Neutraal', pl:'Neutralne', ja:'ニュートラル',
  it: 'Neutro', en: 'Neutral', de: 'Neutral', es: 'Neutro', ru: 'Нейтральная'
}
const venues = [
  null, 'Sakhir', 'Jeddah', 'Melbourne', 'Suzuka', 'Shanghai', 'Miami',
  'Imola', 'Monte Carlo', 'Montréal', 'Barcelona', 'Spielberg', 'Silverstone',
  'Budapest', 'Spa-Francorchamps', 'Zandvoort', 'Monza', 'Baku', 'Marina Bay',
  'Austin', 'Mexico City', 'São Paulo', 'Las Vegas', 'Lusail', 'Yas Marina'
]
const localVenues = {
  pt: {2:'Jidá',5:'Xangai',9:'Montreal',17:'Baku',20:'Cidade do México'},
  fr: {2:'Djeddah',8:'Monte-Carlo',10:'Barcelone',17:'Bakou',20:'Mexico',23:'Lusail'},
  nl: {2:'Djedda',20:'Mexico-Stad'},
  pl: {2:'Dżudda',5:'Szanghaj',9:'Montreal',13:'Budapeszt',20:'Meksyk',23:'Lusajl'},
  ja: [null,'サヒール','ジェッダ','メルボルン','鈴鹿','上海','マイアミ','イモラ',
    'モンテカルロ','モントリオール','バルセロナ','シュピールベルク','シルバーストン','ブダペスト',
    'スパ・フランコルシャン','ザントフォールト','モンツァ','バクー','マリーナベイ','オースティン',
    'メキシコシティ','サンパウロ','ラスベガス','ルサイル','ヤス・マリーナ'],
  it: {2:'Gedda', 10:'Barcellona', 20:'Città del Messico', 21:'San Paolo'},
  es: {2:'Yeda', 5:'Shanghái', 8:'Montecarlo', 9:'Montreal', 17:'Bakú', 20:'Ciudad de México'},
  de: {2:'Dschidda', 8:'Monte-Carlo', 20:'Mexiko-Stadt'},
  ru: [null,'Сахир','Джидда','Мельбурн','Сузука','Шанхай','Майами','Имола',
    'Монте-Карло','Монреаль','Барселона','Шпильберг','Сильверстоун','Будапешт',
    'Спа-Франкоршам','Зандворт','Монца','Баку','Марина-Бэй','Остин','Мехико',
    'Сан-Паулу','Лас-Вегас','Лусаил','Яс-Марина']
}

function showCircuit() {
  const index = presetSelect.selectedIndex
  const option = presetSelect.options[index]
  const flag = document.querySelector('#flag')
  flag.hidden = index === 0
  if (index) flag.src = 'flags/' + regions[index] + '.svg'
  const country = document.querySelector('#country')
  country.textContent = option.dataset.country
  if (regions[index] === 'ae') {
    country.textContent = {en:'UAE',it:'EAU',es:'EAU',de:'VAE',ru:'ОАЭ',pt:'EAU',fr:'EAU',nl:'VAE',pl:'ZEA',ja:'UAE'}[document.documentElement.lang]
  }
  document.querySelector('#venue').textContent = option.dataset.venue
  document.querySelector('#venue').classList.toggle('long', document.documentElement.lang === 'ja' ? option.dataset.venue.length > 4 || country.textContent.length > 6 : option.dataset.venue.length > 7 || country.textContent.length > 10)
  circuitToggle.setAttribute('aria-label',presetSelect.getAttribute('aria-label') + ', ' + option.textContent)
  for (const row of circuitItems.children) {
    row.setAttribute('aria-selected', String(row.dataset.index === String(index)))
  }
}

function localizeCircuits(locale) {
  const countries = new Intl.DisplayNames([locale], {type:'region',style:'short'})
  circuitItems.replaceChildren()
  circuitList.setAttribute('aria-label',presetSelect.getAttribute('aria-label'))
  for (const [index, option] of Array.from(presetSelect.options).entries()) {
    const country = index ? countries.of(regions[index].toUpperCase()) : presetSelect.getAttribute('aria-label')
    const venue = index ? localVenues[locale]?.[index] ?? venues[index] : neutralNames[locale]
    option.dataset.country = country
    option.dataset.venue = venue
    option.textContent = index ? country + ' — ' + venue : venue
    const row = document.createElement('div')
    row.id = 'circuit-' + index
    row.dataset.index = index
    row.setAttribute('role','option')
    const name = document.createElement('strong')
    name.textContent = venue
    if (index) {
      const flag = new Image()
      flag.alt = ''
      flag.src = 'flags/' + regions[index] + '.svg'
      const region = document.createElement('span')
      region.textContent = country
      row.append(flag,name,region)
    } else {
      row.append(name)
    }
    circuitItems.append(row)
  }
  showCircuit()
}

const circuitToggle = document.querySelector('#circuit-toggle')
const circuitItems = document.querySelector('#circuit-items')
const circuitList = document.querySelector('#circuit-list')
if (typeof circuitList.showPopover === 'function') {
  circuitList.hidden = false
  circuitToggle.hidden = false
  presetSelect.tabIndex = -1
  presetSelect.setAttribute('aria-hidden','true')
  let activeIndex = 0
  let query = ''
  let lastKey = 0

  function highlight(index) {
    circuitItems.children[activeIndex]?.classList.remove('active')
    activeIndex = index
    const row = circuitItems.children[index]
    row.classList.add('active')
    circuitList.setAttribute('aria-activedescendant',row.id)
    row.scrollIntoView({block:'nearest'})
  }

  function openList() {
    const rect = circuitToggle.getBoundingClientRect()
    circuitList.style.top = rect.bottom + 6 + 'px'
    circuitList.style.setProperty('--room', Math.max(0,innerHeight - rect.bottom - 18) + 'px')
    circuitList.showPopover()
    const left = Math.min(rect.left,innerWidth - circuitList.offsetWidth - 10)
    circuitList.style.left = Math.max(10,left) + 'px'
    circuitToggle.setAttribute('aria-expanded','true')
    circuitList.focus({preventScroll:true})
    query = ''
    highlight(presetSelect.selectedIndex)
    if (activeIndex <= 3) circuitItems.scrollTop = 0
    else circuitItems.children[activeIndex].scrollIntoView({block:'center'})
  }

  function choose(index) {
    circuitList.hidePopover()
    circuitToggle.focus({preventScroll:true})
    if (index !== presetSelect.selectedIndex) {
      presetSelect.selectedIndex = index
      presetSelect.dispatchEvent(new Event('change',{bubbles:true}))
    }
  }

  circuitToggle.popoverTargetElement = circuitList
  circuitToggle.addEventListener('click',event=>{
    event.preventDefault()
    if (circuitList.matches(':popover-open')) circuitList.hidePopover()
    else openList()
  })
  circuitToggle.addEventListener('keydown',event=>{
    if (['ArrowDown','ArrowUp'].includes(event.key)) {
      event.preventDefault()
      openList()
    }
  })
  circuitList.addEventListener('toggle',event=>{
    circuitToggle.setAttribute('aria-expanded',String(event.newState === 'open'))
  })
  circuitList.addEventListener('click',event=>{
    const row = event.target.closest('[role=option]')
    if (row) choose(Number(row.dataset.index))
  })
  circuitList.addEventListener('keydown',event=>{
    const last = circuitItems.children.length - 1
    const positions = {ArrowDown:Math.min(last,activeIndex+1),ArrowUp:Math.max(0,activeIndex-1),Home:0,End:last}
    if (Object.hasOwn(positions,event.key)) highlight(positions[event.key])
    else if (event.key === 'Enter' || event.key === ' ') choose(activeIndex)
    else if (event.key === 'Escape') choose(presetSelect.selectedIndex)
    else if (event.key === 'Tab') {
      circuitList.hidePopover()
      circuitToggle.focus()
      return
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
      const now = performance.now()
      query = (now-lastKey < 800 ? query : '') + event.key.toLowerCase()
      lastKey = now
      const match = Array.from(presetSelect.options).findIndex(option=>
        [option.dataset.venue,option.dataset.country].some(text=>text.toLowerCase().startsWith(query)))
      if (match >= 0) highlight(match)
    } else return
    event.preventDefault()
  })
  window.addEventListener('resize',()=>circuitList.hidePopover())
  window.addEventListener('scroll',()=>circuitList.hidePopover(),{passive:true})
}

presetSelect.addEventListener('change',showCircuit)
nextButton.addEventListener('click',()=>{
  const name = document.querySelector('.circuit-name')
  name.parentElement.querySelector('.departing')?.remove()
  for (const animation of name.getAnimations()) animation.cancel()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return showCircuit()
  const old = name.cloneNode(true)
  old.classList.add('departing')
  for (const el of old.querySelectorAll('[id]')) el.removeAttribute('id')
  old.querySelector('.long')?.classList.replace('long','was-long')
  name.after(old)
  showCircuit()
  const exit = old.animate([
    {opacity:1,transform:'translateX(0)'},
    {opacity:0,transform:'translateX(-32px)'}
  ],{duration:120,easing:'ease-in'})
  exit.onfinish = () => old.remove()
  name.animate([
    {opacity:0,transform:'translateX(32px)'},
    {opacity:1,transform:'translateX(0)'}
  ],{delay:115,duration:175,easing:'ease-out',fill:'backwards'})
})
window.addEventListener('pageshow',showCircuit)






