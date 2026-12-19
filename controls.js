// One short pulse per press, including fast taps and keyboard activation.
for (const button of document.querySelectorAll('main footer button, .choice, #next-button')) {
  let pulse
  function acknowledge() {
    if (button.disabled || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const peak = 1 + Math.min(.035, 6 / button.offsetWidth)
    const start = getComputedStyle(button).transform
    pulse?.cancel()
    pulse = button.animate([
      {transform:start, easing:'ease-out'},
      {transform:'scale('+peak+')', offset:.38, easing:'ease-in-out'},
      {transform:'scale(1)'}
    ], {duration:185})
  }
  button.addEventListener('pointerdown', event=>{
    if (event.isPrimary && event.button===0) acknowledge()
  })
  button.addEventListener('click', event=>{
    if (event.detail===0) acknowledge()
  })
}

for (const driver of [driver1,driver2]) {
  const refresh = () => {
    for (const slider of Object.values(driver.sliders)) {
      slider.style.setProperty('--fill',100*slider.value/slider.max+'%')
    }
  }
  refresh()
  driver.calcBtn.closest('section').addEventListener('input',refresh)
  document.addEventListener('click',refresh)
  presetSelect.addEventListener('change',refresh)
}
for (const driver of [driver1,driver2]) {
  const values = Object.values(driver.valueSpans)
  driver.calcBtn.addEventListener('click',()=>{
    const last = driver.history.at(-1)
    if (!last || driver.getFeedbackState().some(code=>code!=='u')) return
    for (const [key,output] of Object.entries(driver.valueSpans)) {
      const previous = SLIDER_LABELS[key][last.sliderValues[key]]
      output.classList.toggle('changed',output.textContent!==previous)
      if (output.textContent!==previous) reveal(output,'translateY(3px)',220)
      output.title = translations[language.value].status[6]+': '+previous
    }
  })
  function clearChanges() {
    for (const output of values) {
      output.classList.remove('changed')
      output.title=''
    }
  }
  for(const button of [driver.presetBtn,driver.undoBtn,driver.resetBtn,nextButton]) {
    button.addEventListener('click',clearChanges)
  }
  presetSelect.addEventListener('change',clearChanges)
  for(const slider of Object.values(driver.sliders)) slider.addEventListener('input',clearChanges)
}

for (const label of document.querySelectorAll('.row > .metric')) {
  let hideName
  label.addEventListener('click', () => {
    clearTimeout(hideName)
    label.classList.add('show-name')
    hideName = setTimeout(() => label.classList.remove('show-name'), 1800)
  })
  label.control?.addEventListener('blur', () => label.classList.remove('show-name'))
}

for (const slider of document.querySelectorAll('input[type=range]')) {
  let release
  slider.addEventListener('input',()=>{
    clearTimeout(release)
    slider.classList.add('adjusting')
    release = setTimeout(()=>slider.classList.remove('adjusting'),180)
  })
}

// Animate only the rendering. Calculations and storage always see the final preset.
for (const slider of document.querySelectorAll('input[type=range]')) {
  let frame, start, position
  function stopMotion() {
    cancelAnimationFrame(frame)
    position = undefined
    slider.classList.remove('moving')
    slider.style.removeProperty('--travel')
    slider.style.removeProperty('--motion-fill')
  }
  function capture() {
    slider.closest('section').classList.remove('manual-feedback')
    start = position ?? slider.valueAsNumber / slider.max
    stopMotion()
  }
  function glide(event) {
    const manual = event.type === 'input'
    if (manual) {
      slider.closest('section').classList.add('manual-feedback')
      // The panel refreshes --fill only after this input event bubbles up.
      start = position ?? parseFloat(slider.style.getPropertyValue('--fill')) / 100
      stopMotion()
    }
    const end = slider.valueAsNumber / slider.max
    if (!Number.isFinite(start) || start === end || !slider.offsetWidth || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const began = performance.now()
    const distance = slider.getBoundingClientRect().width - 16
    slider.classList.add('moving')
    function draw(now) {
      const t = Math.max(0,(now-began)/(manual ? 115 : 315))
      if (t >= 1) return stopMotion()
      const eased = manual ? 1-(1-t)**3 : t*t*(3-2*t)
      position = start + (end-start)*eased
      slider.style.setProperty('--travel',(position-end)*distance+'px')
      slider.style.setProperty('--motion-fill',position*100+'%')
      frame = requestAnimationFrame(draw)
    }
    draw(began)
  }
  const commands = slider.closest('section').querySelectorAll('h2 button, footer button')
  for (const target of [nextButton,presetSelect,...commands]) {
    const event = target === presetSelect ? 'change' : 'click'
    target.addEventListener(event,capture,true)
    target.addEventListener(event,glide)
  }
  slider.addEventListener('input',glide)
  window.addEventListener('resize',stopMotion)
}
