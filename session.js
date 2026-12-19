const sessionKey = 'f1msetup.session.v1'
const drivers = [driver1, driver2]

function saveSession() {
  const state = {
    circuit: presetSelect.selectedIndex,
    active: tabs.findIndex(tab => tab.getAttribute('aria-pressed') === 'true'),
    drivers: drivers.map(driver => ({
      values: Object.values(driver.sliders).map(input => input.valueAsNumber),
      feedback: driver.getFeedbackState(),
      history: driver.history.map(step => ({
        values: Object.values(step.sliderValues),
        feedback: step.feedbacks
      }))
    }))
  }
  try {
    localStorage.setItem(sessionKey, JSON.stringify(state))
  } catch {
    document.getElementById('storage-warning').hidden = false
  }
}

function applyInputs(driver, step) {
  const validValues = Array.isArray(step.values) && step.values.length === 5 &&
    step.values.every((value,i) => Number.isInteger(value) && value >= 0 && value <= maxima[i])
  const validFeedback = Array.isArray(step.feedback) && step.feedback.length === 5 &&
    step.feedback.every(code => judgmentOrder.includes(code))
  if (!validValues || !validFeedback) throw Error('Invalid inputs')
  driver.setSliderValues(...step.values)
  driver.feedbackButtons.forEach((button,i) => driver.setJudgment(button,step.feedback[i]))
}

function restoreSession() {
  try {
    const raw = localStorage.getItem(sessionKey)
    if (!raw) return
    const state = JSON.parse(raw)
    if (!Number.isInteger(state.circuit) || !DEFAULT_PRESETS[state.circuit] ||
        ![0,1].includes(state.active) || state.drivers.length !== 2) throw Error('Invalid session')
    presetSelect.selectedIndex = state.circuit
    drivers.forEach((driver,i) => {
      const saved = state.drivers[i]
      for (const step of saved.history) {
        applyInputs(driver,step)
        const previous = driver.iterationCount
        driver.calculate()
        if (previous === driver.iterationCount) throw Error('Invalid history')
      }
      applyInputs(driver,saved)
      if (driver.iterationCount) {
        const id = driver.suggestedIdx
        driver.updateSuggestedMarkers([SEC_A[id],SEC_B[id],SEC_C[id],SEC_D[id],SEC_E[id]])
      }
    })
    tabs[state.active].click()
  } catch {
    presetSelect.selectedIndex = 0
    for (const driver of drivers) driver.reset(DEFAULT_PRESETS[0])
    tabs[0].click()
  }
}

restoreSession()
document.querySelector('main').addEventListener('click',saveSession)
document.querySelector('main').addEventListener('change',saveSession)
document.querySelector('nav').addEventListener('click',saveSession)
presetSelect.addEventListener('change',saveSession)
nextButton.addEventListener('click',saveSession)
