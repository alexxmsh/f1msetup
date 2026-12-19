const preferenceFlags = {it:'it',en:'gb',ru:'ru',es:'es',de:'de',pt:'br',fr:'fr',nl:'nl',pl:'pl',ja:'jp'}
const preferencePaths = {
  dark:'M20 14A9 9 0 0 1 10 3A9 9 0 1 0 20 14Z',
  light:'M17 12a5 5 0 1 1-10 0a5 5 0 1 1 10 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1M18 18l1 1M5 19l1-1M18 6l1-1',
  system:'M3 4H21V17H3ZM12 17V21M8 21H16',
  reset:'M4 5V11H10M4 11A8 8 0 1 1 6 18',
  down:'M6 9L12 15L18 9', close:'M6 6L18 18M6 18L18 6'
}
function preferenceIcon(key) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+preferencePaths[key]+'"/></svg>'
}
menu.querySelector('form button').innerHTML = preferenceIcon('close')
let expandedSetting
function resizeSetting(list,open) {
  const height=list.getBoundingClientRect().height
  const opacity=list.hidden ? 0 : Number(getComputedStyle(list).opacity)
  list.getAnimations().forEach(animation=>animation.cancel())
  list.inert=!open
  list.hidden=false
  if (!menu.open || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    list.hidden=!open
    return
  }
  const motion=list.animate([
    {height:height+'px',opacity},
    {height:(open ? list.scrollHeight : 0)+'px',opacity:open ? 1 : 0}
  ],{duration:245,easing:'cubic-bezier(.25,.75,.3,1)',fill:'forwards'})
  motion.onfinish=()=>{
    if (motion.playState!=='finished') return
    list.hidden=!open
    motion.cancel()
  }
}
function closeSetting(restore=false) {
  if (!expandedSetting) return
  const {trigger,list}=expandedSetting
  resizeSetting(list,false)
  trigger.setAttribute('aria-expanded','false')
  expandedSetting=null
  if (restore) trigger.focus({preventScroll:true})
}
function setupSetting(select) {
  const field=select.parentElement
  const title=field.querySelector('span')
  const trigger=document.createElement('button')
  const list=document.createElement('div')
  const items=document.createElement('div')
  select.tabIndex=-1
  select.setAttribute('aria-hidden','true')
  trigger.id=select.id+'-toggle'
  trigger.setAttribute('aria-haspopup','listbox')
  trigger.setAttribute('aria-expanded','false')
  list.id=select.id+'-list'
  list.hidden=true
  list.className='setting-list'
  trigger.setAttribute('aria-controls',list.id)
  items.setAttribute('role','listbox')
  items.tabIndex=-1
  const frame=document.createElement('div')
  frame.append(items)
  list.append(frame)
  field.append(trigger,list)
  function render() {
    items.setAttribute('aria-label',title.textContent)
    for (const option of select.options) {
      let row=items.children[option.index]
      if (!row) {
        row=document.createElement('div')
        row.id=select.id+'-'+option.value
        row.setAttribute('role','option')
        if (select===language) row.lang=option.value
        row.innerHTML=select===language ? '<img alt="" src="flags/'+preferenceFlags[option.value]+'.svg">' : preferenceIcon(option.value)
        row.append(option.text)
        items.append(row)
      }
      row.setAttribute('aria-selected',String(option.selected))
      row.lastChild.textContent=option.text
      if (option.selected) {
        trigger.innerHTML=row.innerHTML+preferenceIcon('down')
        trigger.setAttribute('aria-label',title.textContent+', '+option.text)
      }
    }
  }
  let active
  function highlight(index) {
    items.querySelector('.active')?.classList.remove('active')
    active=index
    const row=items.children[index]
    items.setAttribute('aria-activedescendant',row.id)
    row.classList.add('active')
    const offset=row.getBoundingClientRect().top-items.getBoundingClientRect().top
    if (offset<0) items.scrollTop+=offset
    else if (offset+row.offsetHeight>items.clientHeight) items.scrollTop+=offset+row.offsetHeight-items.clientHeight
  }
  function open() {
    closeSetting()
    expandedSetting={trigger,list}
    trigger.setAttribute('aria-expanded','true')
    resizeSetting(list,true)
    items.focus({preventScroll:true})
    items.scrollTop=0
    highlight(select.selectedIndex)
  }
  function choose(index) {
    highlight(index)
    select.selectedIndex=index
    select.dispatchEvent(new Event('change',{bubbles:true}))
  }
  trigger.onclick=()=>expandedSetting?.list===list ? closeSetting() : open()
  trigger.onkeydown=e=>{
    if (['ArrowDown','ArrowUp'].includes(e.key)) { e.preventDefault(); open() }
  }
  items.onclick=e=>{
    const row=e.target.closest('[role=option]')
    if (row) choose([...items.children].indexOf(row))
  }
  items.onkeydown=e=>{
    const last=select.options.length-1
    const positions={Home:0,End:last,ArrowDown:Math.min(last,active+1),ArrowUp:Math.max(0,active-1)}
    if (Object.hasOwn(positions,e.key)) highlight(positions[e.key])
    else if (['Enter',' '].includes(e.key)) choose(active)
    else if (e.key==='Tab') { closeSetting(true); return }
    else if (e.key.length===1) {
      const index=[...select.options].findIndex(o=>o.text.toLowerCase().startsWith(e.key.toLowerCase()))
      if (index>=0) highlight(index)
    } else return
    e.preventDefault()
  }
  return render
}
const settingViews=[setupSetting(language),setupSetting(theme)]
function renderSettings() {
  settingViews.forEach(render=>render())
  resetNames.querySelector('svg')?.remove()
  resetNames.insertAdjacentHTML('afterbegin',preferenceIcon('reset'))
}
menu.addEventListener('change',renderSettings)
menu.querySelector('form').addEventListener('submit',e=>{
  e.preventDefault()
  dismissDialog(menu)
})
menu.addEventListener('cancel',e=>{
  e.preventDefault()
  if (closingDialogs.has(menu)) return
  if (expandedSetting) closeSetting(true)
  else dismissDialog(menu)
})
menu.addEventListener('close',()=>{
  if (menu.open) return
  closeSetting()
  for (const list of menu.querySelectorAll('.setting-list')) {
    list.getAnimations().forEach(animation=>animation.cancel())
    list.hidden=true
  }
})
openOptions.onclick=()=>{renderSettings();menu.showModal()}
resetNames.addEventListener('click',renderSettings)
renderSettings()


