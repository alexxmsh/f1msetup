import { installLanguages, translate } from './i18n.mjs';
import { numericValidity } from './decimal.mjs';
import { transition, glide, stopGlide, switchPane } from './motion.mjs';
import { evaluatePlan } from './simulator.mjs';
import { openAdvanced } from './advanced.mjs';
import { createBrowserEngine } from './browser-engine.mjs';
import { APPROACHES, COMPONENTS, projectDays } from './profile.mjs';
import { OBJECTIVE_VERSION } from './objective.mjs';
import { OPTIMIZER_VERSION, summarizePlan, normalizeInputs } from './optimizer.mjs';
import { freeEngineerLimit, MAX_PROJECTS, ATTRIBUTES, beginPeriod, cancelPeriod, confirmPeriod, setCarryover, registerPlan, releaseProject, restoreState, saveState, sessionInput, sessionSignature, validateStep } from './ui-state.mjs';
import { activeResult, calculation, money, performance as performanceScreen, periodPanel, resources, results, sideSummary, stepper, strategy, updateDurationCard, updateRankRow } from './ui-render.mjs';

const state = restoreState();
state.theme=window.suitePrefs().theme;
const workspace = document.getElementById('workspace');
const summary = document.getElementById('summary');
const layout = document.getElementById('layout');
const actions = document.getElementById('actions');
const navigation = document.getElementById('stepper');
const themeButton = document.getElementById('theme-toggle');
const periodElement = document.getElementById('period-panel');
const storageWarning = document.getElementById('storage-warning');
let engine = null;
let profile = null;
let referenceProfile;
let loadingEngine = null;
let runId = 0;
let progress = { phase: 'rank', ranked: 0 };
let message = '';
let toastTimer;
const storageReadError = Boolean(state.storageReadError);

function persist() {
  const saved = saveState(state);
  storageWarning.hidden = saved && !storageReadError;
  storageWarning.textContent = !saved
    ? 'Salvataggio locale non riuscito. Puoi continuare a calcolare, ma le modifiche potrebbero andare perse alla chiusura.'
    : storageReadError ? 'Non è stato possibile recuperare la sessione precedente. La nuova sessione è salvata sul dispositivo.' : '';
}

const settingsMenu = document.querySelector('#settings');
const themeList = document.querySelector('#theme-list');
const systemTheme = matchMedia('(prefers-color-scheme: light)');
function applyTheme() {
  const light = state.theme === 'light' || (state.theme === 'system' && systemTheme.matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  document.querySelector('meta[name="theme-color"]').content = light ? '#edf5f4' : '#101b22';
  for (const option of themeList.children) {
    const active = option.dataset.themeChoice === state.theme;
    option.setAttribute('aria-pressed',String(active));
    if (active) {
      themeButton.replaceChildren(option.querySelector("svg").cloneNode(true),state.theme === "light" ? "Chiaro" : state.theme === "dark" ? "Scuro" : "Sistema");
      themeButton.setAttribute('aria-label','Tema, '+themeButton.textContent);
    }
  }
}

function notify(text) {
  const toast = document.getElementById('toast');
  toast.textContent = text;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 3000);
}

function setMessage(text = '') {
  message = text;
  const node = document.getElementById('action-message');
  if (node) {
    node.textContent = message;
    node.hidden = !message;
  }
}

async function getEngine() {
  if (engine) return engine;
  loadingEngine ??= createBrowserEngine();
  try {
    const newEngine = await loadingEngine;
    engine = newEngine;
    referenceProfile = engine.base;
    configureSavedProfile();
    return engine;
  } finally {
    loadingEngine = null;
  }
}

function invalidateResult() {
  if (state.result) {
    state.result = null;
    state.activePlan = 'primary';
    state.selection = [];
    state.resultView = 'components';
    state.furthest = Math.min(state.furthest, 3);
    navigation.innerHTML = stepper(state);
  }
  setMessage();
  persist();
}

function renderSummary() {
  summary.innerHTML = state.step <= 3 ? sideSummary(state.settings, state.step, engine, state.activeProjects) : '';
}

function renderActions() {
  const hidden = state.step === 4;
  actions.hidden = hidden;
  if (hidden) return;
  const end = state.step === 5;
  const active = end && state.result ? activeResult(state.result, state.activePlan) : null;
  const activeIds = new Set(active?.plan?.projects.map(p => p.id) ?? []);
  const pending = end && (activeIds.size !== state.selection.length || state.selection.some(id => !activeIds.has(id)));
  actions.innerHTML = `<div id="action-message" class="action-message" role="alert" hidden></div>
    <div class="action-row">
      <button type="button" class="secondary-button" data-action="${end ? 'edit' : 'back'}" ${state.step === 1 ? 'disabled' : ''}>
        <span aria-hidden="true">←</span> ${end ? 'Modifica configurazione' : 'Indietro'}
      </button>
      <span class="action-step">${end ? 'Piano di sviluppo' : `Passaggio ${state.step} di 5`}</span>
      ${end ? (pending ? '<button type="button" class="primary-button" data-action="recalculate">Ricalcola <span aria-hidden="true">→</span></button>' :
        `<button type="button" class="primary-button" data-action="copy-plan" ${!active?.plan?.projects.length ? 'disabled' : ''}>Copia piano <span aria-hidden="true">↗</span></button>`) :
      `<button type="button" class="primary-button" data-action="next">${state.step === 3 ? 'Calcola piano' : state.periodDraft && state.step === 2 ? 'Conferma periodo' : 'Avanti'} <span aria-hidden="true">→</span></button>`}
    </div>`;
  setMessage(message);
}

function render({ focus = false } = {}) {
  if (!profile) return;
  const openIds = new Set([...workspace.querySelectorAll('details[open]')].map(e =>
    e.closest('.component-card')?.querySelector('[data-select-project]')?.dataset.selectProject).filter(Boolean));
  if (engine) profile = engine.configure(state.settings.custom);
  navigation.innerHTML = stepper(state);
  periodElement.hidden = false;
  periodElement.innerHTML = periodPanel(state);
  layout.classList.toggle('wide', state.step >= 4);
  summary.hidden = state.step >= 4;
  switch (state.step) {
    case 1: workspace.innerHTML = resources(state.settings, state.activeProjects, state.periodDraft); break;
    case 2:
      workspace.innerHTML = performanceScreen(state.settings);
      if (state.periodDraft) workspace.querySelector('.stage-heading p').textContent =
        'Rivedi tutte le posizioni in griglia del nuovo periodo. Puoi conservare i valori rimasti uguali e poi confermare.';
      break;
    case 3: workspace.innerHTML = strategy(state.settings, profile); break;
    case 4: workspace.innerHTML = calculation(progress); break;
    case 5:
      if (!state.result) {
        state.step = 3;
        workspace.innerHTML = strategy(state.settings, profile);
        layout.classList.remove('wide');
        summary.hidden = false;
        navigation.innerHTML = stepper(state);
      } else {
        workspace.innerHTML = results(state.result, state.activePlan, state.selection, profile, state.resultView, state.activeProjects, state.scheduleEngineers);
        for (const card of workspace.querySelectorAll('.component-card')) {
          if (openIds.has(card.querySelector('[data-select-project]')?.dataset.selectProject)) {
            const details = card.querySelector('details');
            if (details) details.open = true;
          }
        }
      }
      break;
  }
  for (const slider of workspace.querySelectorAll('[data-slide]')) paintRange(slider);
  transition(workspace,state.step+':'+state.resultView+':'+state.activePlan);
  renderSummary();
  renderActions();
  if (focus) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    workspace.focus({ preventScroll: true });
  }
  persist();
}

function go(step) {
  if (state.step === 4) {
    cancelCalculation(step);
    return;
  }
  if (step === state.step || step > state.furthest || step === 4 || (step === 5 && !state.result)) return;
  // Forward navigation through previously visited steps still validates inputs.
  if (step > state.step) {
    try {
      for (let i = state.step; i < Math.min(step, 4); i++) validateStep(state.settings, i, state.activeProjects);
    } catch (error) {
      setMessage(error.message);
      return;
    }
  }
  state.step = step;
  setMessage();
  render({ focus: true });
}

// Keep the spinning ring, focus and in-flight progress transition alive.
function refreshProgress() {
  const next = document.createElement('template');
  next.innerHTML = calculation(progress);
  const bar = workspace.querySelector('.calculation-track');
  const nextBar = next.content.querySelector('.calculation-track');
  bar.setAttribute('aria-valuetext',nextBar.getAttribute('aria-valuetext'));
  bar.firstElementChild.style.width = nextBar.firstElementChild.style.width;
  workspace.querySelector('.calculation-list').replaceWith(next.content.querySelector('.calculation-list'));
}

async function calculate(selected = null) {
  let input;
  try {
    input = sessionInput(state);
    if (selected) {
      if (selected.length > Math.min(input.maxProjects, input.engineers)) throw new Error('Controlla il limite di progetti, gli slot e gli ingegneri liberi.');
      if (selected.some(id => input.excludedComponents.includes(id))) throw new Error('Un componente selezionato è già in sviluppo.');
      input = {
        ...input,
        requiredComponents: selected,
        excludedComponents: COMPONENTS.filter(c => !selected.includes(c.id)).map(c => c.id),
        exactProjects: selected.length,
      };
    }
  } catch (error) {
    setMessage(error.message);
    return;
  }
  const previous = state.result;
  document.dispatchEvent(new Event('upgrades:calculate'));
  const currentRun = ++runId;
  state.step = 4;
  progress = { phase: 'rank', ranked: selected && previous ? 6 : 0 };
  setMessage();
  render({ focus: true });
  try {
    const worker = await getEngine();
    if (currentRun !== runId) return;
    let ranking = selected && previous ? previous.ranking : null;
    if (!ranking) ranking = await worker.rank(sessionInput(state), {
      onProgress(event) {
        if (currentRun === runId && event.phase === 'individual') {
          progress.ranked = event.completed;
          refreshProgress();
        }
      },
    });
    if (currentRun !== runId) return;
    progress = { phase: 'plan', ranked: 6 };
    refreshProgress();
    const bundle = await worker.alternatives(input, {
      onProgress(event) {
        if (currentRun === runId && event.phase === 'count') {
          progress = { phase: 'plan', ranked: 6, counts: event.completed, totalCounts: event.total };
          refreshProgress();
        }
      },
    });
    if (currentRun !== runId) return;
    if (!bundle.primary.plan && selected && previous?.bundle.primary.plan) {
      state.result = previous;
      state.step = 5;
      message = bundle.primary.reason || 'La selezione richiesta non è compatibile con le risorse.';
      render({ focus: true });
      return;
    }
    state.result = {
      signature: sessionSignature(state),
      modelKey: profile.modelId + ':' + OBJECTIVE_VERSION + ':' + OPTIMIZER_VERSION,
      input: sessionInput(state),
      ranking, bundle, manual: selected !== null,
    };
    state.scheduleEngineers = null;
    state.activePlan = 'primary';
    state.selection = bundle.primary.plan?.projects.map(p => p.id) ?? [];
    state.resultView = 'components';
    state.step = 5;
    state.furthest = 5;
    render({ focus: true });
    document.dispatchEvent(new Event(bundle.primary.plan?.slots ? 'upgrades:ready' : 'upgrades:empty'));
  } catch (error) {
    if (currentRun !== runId) return;
    state.step = previous ? 5 : 3;
    state.result = previous;
    message = error.name === 'AbortError' ? 'Calcolo interrotto.' : 'Errore durante il calcolo: ' + error.message;
    render({ focus: true });
  }
}

function cancelCalculation(target) {
  ++runId;
  engine?.close();
  engine = null;
  state.step = target || (state.result ? 5 : 3);
  message = 'Calcolo interrotto. Puoi modificare i dati e riprovare.';
  render({ focus: true });
}

function next() {
  for (const input of workspace.querySelectorAll('input[type=number],input[inputmode=decimal]')) validateControl(input);
  try {
    validateStep(state.settings, state.step, state.activeProjects);
  } catch (error) {
    setMessage(error.message);
    return;
  }
  if (state.step === 3) {
    calculate();
    return;
  }
  if (state.step === 1) state.settings.resourcesReviewed = true;
  if (state.step === 2) state.settings.ranksReviewed = true;
  if (state.periodDraft && state.step === 2) {
    try {
      Object.assign(state, confirmPeriod(state));
      setMessage();
      render({ focus: true });
      notify('Nuovo periodo ATR confermato.');
    } catch (error) { setMessage(error.message); }
    return;
  }
  state.step++;
  state.furthest = Math.max(state.step, state.furthest);
  setMessage();
  render({ focus: true });
}

function choosePlan(key) {
  if (!state.result) return;
  const plan = activeResult(state.result, key);
  if (!plan?.plan) return;
  state.scheduleEngineers = null;
  state.activePlan = key;
  state.selection = plan.plan.projects.map(p => p.id);
  setMessage();
  render();
}

function copyText(project) {
  return [
    project.name + ' · ' + APPROACHES[project.approach].title,
    ...project.attributes.map((attribute, i) => `${ATTRIBUTES[attribute.key]}: ${project.positions[i]}`),
    `Durata: ${project.duration} (${project.lifespanKm} km)`,
    `CFD: ${project.cfdMauh} MAUh`, `Galleria del vento: ${project.wind} h`,
    `Ingegneri: ${project.engineers ?? 1} · ${project.days} giorni`,
    `Costo: ${money(project.cost)}`,
  ].join('\n');
}

async function clipboard(text) {
  text = translate(text);
  try {
    await navigator.clipboard.writeText(text);
    notify('Impostazioni copiate.');
  } catch {
    // Clipboard API can be unavailable in non-secure or restricted contexts.
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.cssText = 'position:fixed;left:0;top:0;opacity:0.01;';
    textarea.setAttribute('readonly', '');
    document.body.append(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    textarea.remove();
    notify(copied ? 'Impostazioni copiate.' : 'Copia negli appunti non disponibile.');
  }
}

function copyProject(id) {
  const active = activeResult(state.result, state.activePlan);
  const project = active.plan?.projects.find(p => p.id === id) || state.result.ranking.find(r => r.id === id)?.plan?.projects[0];
  if (project) clipboard(copyText(project));
}

function validateControl(input) {
  const box = input.closest('.field, .rank-row');
  if (!box) return;
  const validity = numericValidity(input);
  const error = validity.valueMissing ? 'Inserisci un valore' :
    validity.stepMismatch ? (input.step === '0.1' ? 'Usa scatti di 0.1' : 'Usa un numero intero') :
    validity.rangeOverflow ? 'Massimo ' + input.max :
    validity.rangeUnderflow ? 'Minimo ' + input.min : '';
  input.setAttribute('aria-invalid', String(Boolean(error)));
  let notice = box.querySelector('.control-error');
  if (!notice && error) {
    notice = document.createElement('small');
    notice.className = 'control-error';
    notice.setAttribute('role', 'alert');
    box.append(notice);
  }
  if (notice) notice.textContent = error;
}

function paintRange(slider) {
  const scale = Number(slider.max)-Number(slider.min);
  slider.style.setProperty('--fill', (scale ? 100*(slider.valueAsNumber-Number(slider.min))/scale : 0)+'%');
}

function applyValue(input, value) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function handleInput(event) {
  if (event.target.matches('[data-slide]')) {
    applyValue(document.getElementById(event.target.dataset.slide), event.target.value);
    return;
  }
  const input = event.target;
  if (input.matches('input[type=number],input[inputmode=decimal]')) validateControl(input);
  if (input.matches('input[data-setting]:not([type=radio])')) {
    const name = input.dataset.setting;
    const slider = input.closest('.field').querySelector('[data-slide]');
    if (!input.max && Number(input.value) > Number(slider.max)) slider.max = input.value;
    const oldValue = slider.value;
    slider.value = input.value || slider.min;
    if (slider.value !== oldValue) glide(slider);
    paintRange(slider);
    state.settings[name] = input.value;
    if (name === 'slots' && !state.periodDraft && input.value !== '' && state.settings.maxProjects !== 'auto' &&
        Number(state.settings.maxProjects) > Number(input.value)) state.settings.maxProjects = 'auto';
    invalidateResult();
    renderSummary();
  } else if (input.matches('input[data-rank]')) {
    const i = Number(input.dataset.rank);
    state.settings.ranks[i] = input.value;
    invalidateResult();
    updateRankRow(input.closest('[data-rank-row]'), state.settings);
    paintRange(document.querySelector('[data-slide="rank-'+i+'"]'));
    renderSummary();
  } else if (input.matches('input[data-duration]')) {
    const id = input.dataset.duration;
    const component = profile.components.find(c => c.id === id);
    state.settings.durations[id] = Number(input.value);
    invalidateResult();
    updateDurationCard(input.closest('[data-duration-card]'), component, Number(input.value));
  }
}

function handleChange(event) {
  const input = event.target;
  if (input.matches('input[data-carryover]')) {
    try {
      Object.assign(state, setCarryover(state, input.dataset.carryover, input.checked));
      const count = state.activeProjects.length;
      for (const [name,max] of [['slots',MAX_PROJECTS-count],['engineers',freeEngineerLimit(state.activeProjects)]]) {
        const field = document.getElementById('field-'+name);
        const slider = field.closest('.field').querySelector('[data-slide]');
        field.max = slider.max = String(Math.max(0,max));
        slider.value = field.value || slider.min;
        paintRange(slider);
        if (field.value) validateControl(field);
      }
      for (const box of workspace.querySelectorAll('[data-carryover]')) {
        box.disabled = count >= MAX_PROJECTS && !box.checked;
      }
      input.closest('.carryover-panel').querySelector('summary').textContent =
        'Progetti già in sviluppo (facoltativo)' + (count ? ' · ' + count + (count===1?' selezionato':' selezionati') : '');
      renderSummary();
      persist();
    } catch (error) { input.checked = !input.checked; setMessage(error.message); }
    return;
  }
  if (input.matches('select[data-schedule-engineers]')) {
    state.scheduleEngineers = input.value === 'reference' ? null : Number(input.value);
    render();
    return;
  }
  if (input.matches('input[data-select-project]')) {
    const selected = new Set(state.selection);
    if (input.checked) selected.add(input.dataset.selectProject);
    else selected.delete(input.dataset.selectProject);
    state.selection = [...selected];
    setMessage();
    render();
  } else if (input.matches('input[type=radio][data-setting],select[data-setting]')) {
    state.settings[input.dataset.setting] = input.value;
    invalidateResult();
    render();
  }
}

function handleClick(event) {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (button.dataset.nudge) {
    const field = button.closest('.field');
    const input = field.querySelector('[data-setting]');
    const tick = Number(field.querySelector('[data-slide]').step);
    const value = Number(input.value || input.min) + tick * Number(button.dataset.nudge);
    applyValue(input, Math.max(Number(input.min), Math.min(Number(input.max || Infinity), Number(value.toFixed(6)))));
    return;
  }
  if (button.hasAttribute('data-advanced')) {
    settingsMenu.close();
    openAdvanced(referenceProfile, state.settings, (values, imported) => {
      const settings = imported ?? state.settings;
      if (imported) validateStep(settings, 1, state.activeProjects);
      state.settings = { ...settings, custom:values, customUpdated:Object.keys(values).length?Date.now():undefined };
      if (imported || state.step === 5) state.step = 1;
      invalidateResult();
      render();
      notify('Profilo aggiornato. Prosegui per calcolare il piano.');
    });
    return;
  }
  if (button.dataset.go) {
    go(Number(button.dataset.go));
    return;
  }
  if (button.dataset.grid) {
    const gridSize = Number(button.dataset.grid);
    state.settings.gridSize = gridSize;
    let adjusted = false;
    state.settings.ranks = state.settings.ranks.map(rank => {
      if (Number(rank) > gridSize) { adjusted = true; return String(gridSize); }
      return rank;
    });
    invalidateResult();
    render();
    if (adjusted) notify('Posizioni oltre la nuova griglia adeguate al limite.');
    return;
  }

  if (button.dataset.plan) {
    choosePlan(button.dataset.plan);
    return;
  }
  if (button.dataset.resultView) {
    state.resultView = button.dataset.resultView;
    switchPane(button, state.step+':'+state.resultView+':'+state.activePlan);
    persist();
    return;
  }
  if (button.dataset.copy && state.result) {
    copyProject(button.dataset.copy);
    return;
  }
  if (button.dataset.release) {
    try {
      const updated = releaseProject(state.settings, state.activeProjects, button.dataset.release);
      Object.assign(state, updated);
      invalidateResult();
      render();
      notify('Slot liberato. Budget e ore di test restano invariati.');
    } catch (error) { setMessage(error.message); }
    return;
  }
  switch (button.dataset.action) {
    case 'new-period':
      try {
        Object.assign(state, beginPeriod(state));
        setMessage();
        render({ focus: true });
      } catch (error) { setMessage(error.message); }
      break;
    case 'cancel-period':
      Object.assign(state, cancelPeriod(state));
      applyTheme();
      setMessage();
      configureSavedProfile();
      validateSavedModel();
      render({ focus: true });
      break;
    case 'next': next(); break;
    case 'back': go(state.step - 1); break;
    case 'edit': go(1); break;
    case 'cancel': cancelCalculation(); break;
    case 'reset-durations':
      state.settings.durations = Object.fromEntries(COMPONENTS.map(c => [c.id, c.duration]));
      invalidateResult();
      render();
      break;
    case 'recalculate': calculate([...state.selection]); break;
    case 'restore-plan': calculate(); break;
    case 'copy-plan': {
      const active = activeResult(state.result, state.activePlan);
      if (active.plan) clipboard(active.plan.projects.map(copyText).join('\n\n'));
      break;
    }
    case 'register-plan': {
      try {
        const active = activeResult(state.result, state.activePlan);
        const updated = registerPlan(state.settings, state.activeProjects, active.plan.projects);
        document.dispatchEvent(new Event('upgrades:registered'));
        Object.assign(state, updated);
        state.step = 1;
        state.furthest = 1;
        invalidateResult();
        render({ focus: true });
        notify('Progetti registrati. Budget, ore ATR, ingegneri e slot aggiornati.');
      } catch (error) { setMessage(error.message); }
      break;
    }
    case 'retry': initialize(); break;
  }
}

function configureSavedProfile() {
  if (!engine) return;
  try {
    profile = engine.configure(state.settings.custom);
  } catch (error) {
    // Invalid local calibration must not leave the offline engine unusable.
    if (state.settings.custom == null) throw error;
    delete state.settings.custom;
    profile = engine.configure();
    state.result = null;
    state.selection = [];
    state.activePlan = 'primary';
    state.step = state.furthest = 1;
    message = 'Personalizzazione avanzata: valore non valido. Profilo standard ripristinato.';
  }
}

// Recompute cached estimates only at restore, never during slider movements.
function checkSavedPlans(result) {
  try {
    const {primary,alternatives,byCount} = result.bundle;
    const session = sessionInput(state);
    const input = normalizeInputs(profile,session);
    const equal = (a,b) => JSON.stringify(a)===JSON.stringify(b);
    if (!equal(result.input,session) || typeof state.activePlan !== 'string' ||
        result.ranking.length !== COMPONENTS.length ||
        !COMPONENTS.every(c=>result.ranking.some(r=>r.id===c.id))) return false;
    for (const item of [primary,...alternatives,...byCount.entries,...result.ranking]) {
      const individual = result.ranking.includes(item);
      if (!item.plan) {
        if (!['infeasible','undetermined'].includes(item.status)) return false;
        continue;
      }
      const plan = item.plan;
      const replay = evaluatePlan(profile,plan.projects);
      if (individual && (replay.slots!==1 || replay.projects[0].id!==item.id ||
          replay.cfd || replay.wind || replay.projects[0].approach!=='normal')) return false;
      if (byCount.entries.includes(item) && replay.slots!==item.count) return false;
      if (!individual && replay.slots) registerPlan(state.settings,state.activeProjects,plan.projects);
      for (const [i,q] of replay.projects.entries()) {
        const saved=plan.projects[i];
        const component=profile.components.find(c=>c.id===q.id);
        if (!Number.isInteger(saved.engineers) || saved.engineers<1 || saved.engineers>6 ||
            (individual && saved.engineers!==1) || saved.duration!==input.durations[q.id] ||
            saved.days!==projectDays(component,q.approach,saved.engineers)) return false;
        for (const k of ['name','cost','cfdMauh','attributes','lifespanKm','extraWeight','vehicleDelta','displayDelta']) {
          if (!equal(q[k],saved[k])) return false;
        }
      }
      const expected=summarizePlan(profile,replay,input);
      if (plan.days!==Math.max(0,...plan.projects.map(p=>p.days)) ||
          plan.engineersUsed!==plan.projects.reduce((sum,p)=>sum+p.engineers,0) ||
          item.objectiveScore!==expected.score || (!individual && !equal(plan.remaining,expected.remaining))) return false;
      for (const k of ['slots','cost','cfd','wind','intenseProjects','vehicleDelta','displayDelta','score','byMetric','impactOrder']) {
        if (!equal(plan[k],expected[k])) return false;
      }
    }
    return true;
  } catch { return false; }
}

function validateSavedModel() {
    if (state.result && (state.result.modelKey !== profile.modelId + ':' + OBJECTIVE_VERSION + ':' + OPTIMIZER_VERSION || !checkSavedPlans(state.result))) {
      state.result = null;
      state.activePlan = 'primary';
      state.selection = [];
      state.furthest = Math.min(3, state.furthest);
      if (state.step === 5) state.step = 3;
      message = 'Piano salvato non più valido. Ricalcola con i dati conservati.';
    }
}

async function initialize() {
  applyTheme();
  try {
    await getEngine();
    validateSavedModel();
    render();
  } catch {
    workspace.innerHTML = '<section class="loading-panel"><h1>Motore non disponibile</h1><p>Non è stato possibile caricare i file locali del calcolatore.</p><button class="primary-button" type="button" data-action="retry">Riprova</button></section>';
  }
}

document.querySelector('#options').onclick = () => {
  document.querySelector('#preferences-profile').disabled = !referenceProfile || state.step === 4;
  settingsMenu.showModal();
};
function showThemes(open) {
  themeList.inert = !open;
  themeButton.setAttribute('aria-expanded',String(open));
}
settingsMenu.onclose = () => { if (!settingsMenu.open) showThemes(false); };
settingsMenu.addEventListener('cancel',event=>{
  if (!themeList.inert) {
    event.preventDefault();
    showThemes(false);
    themeButton.focus();
  }
});
themeButton.onclick = () => showThemes(themeList.inert);
themeList.onclick = event => {
  const option = event.target.closest('[data-theme-choice]');
  if (!option) return;
  state.theme = option.dataset.themeChoice;
  window.suiteSave({theme:state.theme});
  applyTheme();
  showThemes(false);
  themeButton.focus();
  persist();
};
systemTheme.addEventListener('change',applyTheme);
// Chrome Android changes a range on contact, before it recognises a page scroll.
// Preview the contact locally and commit only a completed touch.
const touches = new Map();
document.addEventListener('pointerdown', event => {
  const slider = event.target;
  if (event.pointerType === 'touch' && slider.matches('input[type=range]')) {
    const field = document.getElementById(slider.dataset.slide);
    touches.set(event.pointerId, { slider, original: slider.value, field, previous: field?.value });
  }
}, true);
function previewDuration(slider) {
  const component = profile.components.find(c => c.id === slider.dataset.duration);
  updateDurationCard(slider.closest('[data-duration-card]'),component,slider.valueAsNumber);
}
function finishTouch(event) {
  const touch = touches.get(event.pointerId);
  if (!touch) return;
  touches.delete(event.pointerId);
  const { slider, original } = touch;
  if (event.type === 'pointercancel') {
    stopGlide(slider);
    slider.value = original;
    if (slider.dataset.duration) previewDuration(slider);
  }
  if (slider.dataset.slide) {
    touch.field.value = touch.previous;
    paintRange(slider);
  }
  if (event.type === 'pointerup' && slider.value !== original) {
    slider.dispatchEvent(new Event('input',{bubbles:true}));
  }
}
document.addEventListener('pointercancel', finishTouch, true);
document.addEventListener('pointerup', finishTouch, true);
document.addEventListener('input', event => {
  const slider = event.target;
  for (const touch of touches.values()) {
    if (touch.slider !== slider) continue;
    if (slider.dataset.slide) {
      document.getElementById(slider.dataset.slide).value = slider.value;
      paintRange(slider);
    } else if (slider.dataset.duration) previewDuration(slider);
    return;
  }
  handleInput(event);
});
document.addEventListener('change', handleChange);
document.addEventListener('click', event => {
  const slider = event.target.closest('[data-slide]');
  if (slider) {
    const input = document.getElementById(slider.dataset.slide);
    if (!input.value) applyValue(input, slider.value);
  }
  handleClick(event);
});
installLanguages();
initialize().finally(()=>window.suiteReady());
