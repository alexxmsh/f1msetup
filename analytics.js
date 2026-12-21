(() => {
  // Only the public calculator pages may load the tracker.
  if (location.origin !== 'https://alexxmsh.github.io' ||
      !['/f1msetup/', '/f1msetup/index.html','/f1msetup/development.html'].includes(location.pathname)) return

  const upgrades = location.pathname === '/f1msetup/development.html'
  const websiteId = '52153040-6efd-47e6-98ef-854774e32a4c'
  const tracker = document.createElement('script')
  tracker.src = 'https://cloud.umami.is/script.js'
  tracker.async = true
  tracker.dataset.websiteId = websiteId
  tracker.dataset.autoTrack = 'false'
  tracker.dataset.excludeSearch = 'true'
  tracker.dataset.excludeHash = 'true'

  // Never read user-entered names, DOM labels or stored session data.
  const pending = []
  let ready = false
  let failed = false
  function send(name, data) {
    if (failed) return
    if (!ready) {
      if (pending.length < 100) pending.push([name,data])
      return
    }
    try {
      window.umami.track(base => {
        const payload = {
          website:websiteId, hostname:location.hostname, url:location.pathname,
          title:upgrades?'F1M24 Upgrades':'F1M 24 · Setup', screen:base.screen, language:base.language
        }
        if (document.referrer) {
          try { payload.referrer = new URL(document.referrer).origin } catch {}
        }
        if (name) payload.name = name
        if (data) payload.data = data
        return payload
      })?.catch?.(()=>{})
    } catch { /* Analytics must never interrupt the calculator. */ }
  }
  tracker.onerror = () => {
    failed = true
    pending.length = 0
  }
  tracker.onload = () => {
    if (!window.umami?.track) return tracker.onerror()
    ready = true
    send()
    for (const event of pending) send(...event)
    pending.length = 0
  }

  const circuit = () => venues[presetSelect.selectedIndex] || 'Neutral'
  const displayMode = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
    ? 'standalone' : 'browser'
  if (upgrades) {
    let source = 'other'
    try {
      const via = sessionStorage.getItem('f1msetup.upgrades-via')
      sessionStorage.removeItem('f1msetup.upgrades-via')
      if (via === 'banner' || via === 'menu') source = via
    } catch {}
    send('Upgrades Open',{mode:displayMode,source})
    for (const [type,event] of Object.entries({
      'upgrades:calculate':'Upgrades Calculate',
      'upgrades:ready':'Upgrades Plan Ready',
      'upgrades:empty':'Upgrades No Plan',
      'upgrades:registered':'Upgrades Projects Registered'
    })) document.addEventListener(type,()=>send(event))
    document.addEventListener('click',e=>{
      if (e.target.closest('[data-guide]')) send('Upgrades Guide')
      if (e.target.closest('[data-action="copy-plan"]')) send('Upgrades Copy Click')
    })
    document.head.append(tracker)
    return
  }
  document.addEventListener('click',e=>{
    const link=e.target.closest('a[href="development.html"]')
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    try { sessionStorage.setItem('f1msetup.upgrades-via',link.closest('#suite-news')?'banner':'menu') } catch {}
  },true)
  send('App Open',{mode:displayMode,language:language.value,theme:theme.value,circuit:circuit()})
  for (const select of [language,theme]) {
    let previous = select.value
    select.addEventListener('change',()=>{
      if (previous === select.value) return
      previous = select.value
      if (select === language) send('Language Changed',{language:select.value})
      else send('Theme Changed',{theme:select.value})
    })
  }
  nextButton.addEventListener('click',()=>send('Next Track',{circuit:circuit()}))
  document.querySelector('#github-link').addEventListener('click',()=>send('GitHuB page'))
  presetSelect.addEventListener('change',()=>send('Track Selected',{circuit:circuit()}))
  drivers.forEach((driver,index)=>{
    const slot = index + 1
    for (const [button,action] of [[driver.presetBtn,'Preset'],[driver.undoBtn,'Undo'],[driver.resetBtn,'Reset']]) {
      button.addEventListener('click',()=>send(action+' '+slot))
    }
    let previousCount, previousIteration
    driver.calcBtn.addEventListener('click',()=>{
      previousCount = driver.validCount
      previousIteration = driver.iterationCount
    },true)
    driver.calcBtn.addEventListener('click',()=>{
      send('Calculate '+slot)
      if (previousCount > 1 && driver.validCount === 1 && driver.iterationCount > previousIteration) {
        send('Setup Found',{driver:slot,iterations:driver.iterationCount,circuit:circuit()})
      }
    })
  })
  document.head.append(tracker)
})()
