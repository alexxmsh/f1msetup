import { COMPONENTS, REFERENCE_RANKS, MAX_ENGINEERS, projectCost, projectDays } from './profile.mjs';

export { MAX_ENGINEERS };
export const MAX_PROJECTS = 4;
export const STORAGE_KEY = 'f1m24-development-v1';
export const STEPS = [
  { title: 'Risorse', short: 'Risorse' },
  { title: 'Prestazioni', short: 'Prestaz.' },
  { title: 'Strategia', short: 'Strategia' },
  { title: 'Calcolo', short: 'Calcolo' },
  { title: 'Piano', short: 'Piano' },
];

export const METRICS = [
  { name: 'Velocità massima', short: 'Velocità', unit: 'km/h', digits: 2, index: 0 },
  { name: 'Efficacia DRS', short: 'DRS', unit: 'p.p.', digits: 2, index: 2 },
  { name: 'Sterzata bassa velocità', short: 'Bassa velocità', unit: 'G', digits: 3, index: 3 },
  { name: 'Sterzata media velocità', short: 'Media velocità', unit: 'G', digits: 3, index: 4 },
  { name: 'Sterzata alta velocità', short: 'Alta velocità', unit: 'G', digits: 3, index: 5 },
  { name: 'Tolleranza aria sporca', short: 'Aria sporca', unit: 'p.p.', digits: 2, index: 6 },
  { name: 'Risparmio pneumatici', short: 'Pneumatici', unit: 'p.p.', digits: 2, index: 7 },
  { name: 'Raffreddamento motore', short: 'Raffreddamento', unit: 'p.p.', digits: 2, index: 8 },
];
export const ATTRIBUTES = {
  R: 'Riduzione resistenza',
  D: 'Delta DRS',
  L: 'Deportanza bassa velocità',
  I: 'Deportanza media velocità',
  H: 'Deportanza alta velocità',
  M: 'Raffreddamento motore',
  P: 'Risparmio pneumatici',
  S: "Sensibilità flusso d’aria",
  FA: 'Flusso anteriore',
  FC: 'Flusso centrale',
};
export const STRATEGIES = {
  performance: { title: 'Efficacia complessiva', description: 'Massimizza i miglioramenti della vettura con le risorse disponibili.' },
  deadline: { title: 'Consegna anticipata', description: 'Privilegia i pezzi completabili entro il termine scelto.' },
  growth: { title: 'Competenza futura', description: 'Dedica parte del budget allo sviluppo intensivo.' },
};

export const PLANS = {
  advance: { title: 'Beneficio anticipato', description: 'Usa ingegneri liberi per anticipare i primi benefici. La data finale resta invariata. La competenza acquisita può diminuire.' },
  primary: { title: 'Massima efficacia', description: 'Il miglior risultato per la strategia scelta.' },
  economy: { title: 'Risparmio', description: 'Mantiene almeno il 90% dell’efficacia e riduce il costo.' },
  coverage: { title: 'Più equilibrato', description: 'Distribuisce il beneficio tra le caratteristiche più carenti.' },
  earlier: { title: 'Più rapido', description: 'Consegna anticipata con approcci affrettati dove utili.' },
  growth: { title: 'Crescita futura', description: 'Include almeno un progetto intensivo.' },
};

export function defaultSettings() {
  return {
    budget: '5',
    cfdMauh: '5.1',
    windHours: '68',
    slots: '4',
    engineers: '4',
    gridSize: 22,
    ranks: REFERENCE_RANKS.map(String),
    durations: Object.fromEntries(COMPONENTS.map(c => [c.id, c.duration])),
    strategy: 'performance',
    deadlineDays: '33',
    minimumIntense: '1',
    maxProjects: 'auto',
  };
}

export function fieldNumber(value, label, min, max = Number.MAX_SAFE_INTEGER, whole = false) {
  if (value == null || (typeof value === 'string' && !value.trim())) throw new Error('Inserisci ' + label + '.');
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^(?:[0-9]+(?:[.][0-9]*)?|[.][0-9]+)$/.test(value.trim()))) {
    throw new Error(label + ': valore non valido.');
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max || (whole && !Number.isInteger(parsed))) {
    throw new Error(label + ': valore non valido.');
  }
  return parsed;
}

export function budgetDollars(value) {
  const amount=fieldNumber(value, 'il budget', 0, Number.MAX_SAFE_INTEGER / 1e6);
  if (amount < 0.000001) return 0;
  // Truncate fractions of a dollar identically in the UI and the solver.
  const [whole, fraction=''] = String(value).trim().split('.');
  return fieldNumber(Number(whole)*1e6 + Number(fraction.slice(0,6).padEnd(6,'0')),
    'il budget',0,Number.MAX_SAFE_INTEGER,true);
}

export function inputFromSettings(settings) {
  const budget = budgetDollars(settings.budget);
  const cfdMauh = fieldNumber(settings.cfdMauh, 'le ore MAU CFD', 0, Math.floor(Number.MAX_SAFE_INTEGER / 10));
  if (Math.abs(cfdMauh * 10 - Math.round(cfdMauh * 10)) > 1e-7) throw new Error('Le MAUh CFD devono avere al massimo una cifra decimale.');
  const slots = fieldNumber(settings.slots, 'gli slot liberi', 0, MAX_PROJECTS, true);
  const maxProjects = settings.maxProjects === 'auto' ? slots :
    fieldNumber(settings.maxProjects, 'il numero massimo di progetti', 0, slots, true);
  const gridSize = Number(settings.gridSize);
  if (![20, 22].includes(gridSize)) throw new Error('Seleziona 20 o 22 auto in griglia.');
  if (!Array.isArray(settings.ranks) || settings.ranks.length !== METRICS.length) throw Error('Griglia non valida');
  const ranks = Array.from(settings.ranks, (rank, i) => fieldNumber(rank, METRICS[i].name, 1, gridSize, true));
  const input = {
    budget,
    cfdMauh,
    windHours: fieldNumber(settings.windHours, 'le ore galleria', 0, Number.MAX_SAFE_INTEGER, true),
    slots,
    engineers: fieldNumber(settings.engineers, 'gli ingegneri liberi', 0, MAX_ENGINEERS, true),
    maxProjects,
    gridSize,
    ranks,
    durations: Object.fromEntries(COMPONENTS.map(c => [c.id, fieldNumber(settings.durations[c.id], c.name, 0, 10, true)])),
    strategy: settings.strategy,
  };
  if (settings.strategy === 'deadline') input.deadlineDays = fieldNumber(settings.deadlineDays, 'i giorni disponibili', 1, 365, true);
  if (settings.strategy === 'growth') input.minimumIntense = fieldNumber(settings.minimumIntense, 'i progetti intensivi', 1, 6, true);
  return input;
}

export function freeEngineerLimit(projects) {
  // A carryover has no crew record. Reserve its minimum, without debiting
  // the user-entered free count or crediting an unknown crew upon release.
  return Math.max(0, MAX_ENGINEERS - projects.reduce((sum,p) => sum + (p.engineers ?? 1),0));
}

export function validateSlots(settings, activeProjects = []) {
  const slots = fieldNumber(settings.slots, 'gli slot liberi', 0, MAX_PROJECTS, true);
  if (Number(settings.engineers) > freeEngineerLimit(activeProjects)) {
    throw new Error('Massimo ' + freeEngineerLimit(activeProjects) + ' ingegneri liberi.');
  }
  if (slots + activeProjects.length > MAX_PROJECTS) {
    throw new Error('Con i progetti già registrati puoi indicare al massimo ' + (MAX_PROJECTS - activeProjects.length) + ' slot liberi.');
  }
}

export function validateStep(settings, step, activeProjects = []) {
  validateSlots(settings, activeProjects);
  if (step === 1) {
    fieldNumber(settings.engineers, 'gli ingegneri liberi', 0, MAX_ENGINEERS, true);
    fieldNumber(settings.budget, 'il budget', 0, Number.MAX_SAFE_INTEGER / 1e6);
    const cfd = fieldNumber(settings.cfdMauh, 'le ore MAU CFD', 0, Math.floor(Number.MAX_SAFE_INTEGER / 10));
    if (Math.abs(cfd * 10 - Math.round(cfd * 10)) > 1e-7) throw new Error('Le MAUh CFD devono avere al massimo una cifra decimale.');
    fieldNumber(settings.windHours, 'le ore galleria', 0, Number.MAX_SAFE_INTEGER, true);
    fieldNumber(settings.slots, 'gli slot liberi', 0, MAX_PROJECTS, true);
  } else if (step === 2) {
    for (let k = 0; k < METRICS.length; k++) fieldNumber(settings.ranks[k], METRICS[k].name, 1, settings.gridSize, true);
  } else inputFromSettings(settings);
}

function initialState() {
  return { settings: defaultSettings(), step: 1, furthest: 1, theme: 'dark', result: null, activePlan: 'primary', selection: [], resultView: 'components', activeProjects: [], scheduleEngineers: null, periodNumber: 1, periodDraft: null };
}

function restoreProjects(rows) {
  const valid = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!COMPONENTS.some(c=>c.id === row?.id) || valid.has(row.id)) continue;
    if (row.engineers == null) {
      valid.set(row.id,row);
      continue;
    }
    const engineers = typeof row.engineers === 'string' && /^[1-6]$/.test(row.engineers)
      ? Number(row.engineers) : row.engineers;
    // Keep an unknown crew excluded but never credit it on completion.
    valid.set(row.id, Number.isInteger(engineers) && engineers>=1 && engineers<=6
      ? {...row,engineers} : {id:row.id, origin:'carryover'});
  }
  return [...valid.values()];
}

// The optimizer still accepts numeric targets for internal simulations.
export function withoutTargets(values) {
  if(!values || typeof values!=='object' || Array.isArray(values))return values;
  return Object.fromEntries(Object.entries(values).filter(([id])=>!/^(current|gap)[0-7]$/.test(id)));
}

function restoreSnapshot(saved, allowDraft = true) {
    const initial = initialState();
    if (!saved || saved.version !== 1) return initial;
    const settings = { ...defaultSettings(), ...saved.settings };
    if (settings.custom) {
      settings.custom=withoutTargets(settings.custom);
      delete settings.custom.reserve;
      if(!Object.keys(settings.custom).length){
        delete settings.custom;
        delete settings.customUpdated;
      }
    }
    settings.durations = { ...defaultSettings().durations, ...saved.settings?.durations };
    if (!Array.isArray(settings.ranks) || settings.ranks.length !== 8) settings.ranks = defaultSettings().ranks;
    if (!Object.hasOwn(STRATEGIES,settings.strategy)) settings.strategy = 'performance';
    const state = {
      ...initial, settings,
      activeProjects: restoreProjects(saved.activeProjects),
      theme: ['light','system'].includes(saved.theme) ? saved.theme : 'dark',
      periodNumber: Number.isSafeInteger(saved.periodNumber) && saved.periodNumber >= 1 ? saved.periodNumber : 1,
      scheduleEngineers: Number.isInteger(saved.scheduleEngineers) && saved.scheduleEngineers >= 0 &&
        saved.scheduleEngineers <= MAX_ENGINEERS ? saved.scheduleEngineers : null,
      step: [1, 2, 3, 5].includes(saved.step) ? saved.step : 3,
      furthest: Math.min(3, Math.max(1, Number(saved.furthest) || 1)),
    };
    const remainingSlots = Math.max(0, MAX_PROJECTS - state.activeProjects.length);
    if (!saved.capacityVersion && Number(settings.slots) > remainingSlots) {
      settings.slots = String(remainingSlots);
      settings.maxProjects = 'auto';
    }
    const limit = freeEngineerLimit(state.activeProjects);
    if (!saved.capacityVersion && Number(settings.engineers) > limit) settings.engineers = String(limit);
    let signature = null;
    try { signature = sessionSignature(state); } catch { /* Retain settings for correction. */ }
    if (signature !== null && saved.result?.bundle?.primary && Array.isArray(saved.result.ranking) &&
        saved.result.signature === signature) {
      state.result = saved.result;
      state.activePlan = saved.activePlan || 'primary';
      state.resultView = ['strategies', 'impact', 'components', 'timeline', 'atr'].includes(saved.resultView) ? saved.resultView : 'components';
      state.selection = Array.isArray(saved.selection) ? saved.selection : [];
      state.furthest = 5;
    }
    if (state.step === 5 && !state.result) state.step = 3;
    if (allowDraft && saved.periodDraft?.previous?.version === 1) {
      const previous = restoreSnapshot(saved.periodDraft.previous, false);
      state.periodDraft = { previous: snapshot(previous, false) };
      state.periodNumber = previous.periodNumber + 1;
      state.result = null;
      state.activePlan = 'primary';
      state.selection = [];
      state.step = state.step === 2 ? 2 : 1;
      state.furthest = Math.min(2, Math.max(state.step, state.furthest));
    }
    return state;
}

export function restoreState(storage) {
  try {
    const target = storage ?? globalThis.localStorage;
    const raw = target.getItem(STORAGE_KEY);
    return raw == null ? initialState() : restoreSnapshot(JSON.parse(raw));
  } catch {
    return { ...initialState(), storageReadError: true };
  }
}

// Current inputs are deliberately blank in a new period: old resources have
// already been spent or reset in the game. Previous rankings are only a draft
// for the player to review; no earlier plan or component exclusion is inherited.
export function beginPeriod(state) {
  if (state.periodDraft) return state;
  if (state.step === 4) throw new Error('Interrompi il calcolo prima di iniziare un nuovo periodo.');
  const previous = structuredClone(snapshot(state, false));
  return {
    ...initialState(),
    theme: state.theme,
    settings: {
      ...structuredClone(state.settings),
      budget: '', cfdMauh: '', windHours: '', slots: '', engineers: '',
    },
    periodNumber: (state.periodNumber ?? 1) + 1,
    periodDraft: { previous },
  };
}

export function setCarryover(state, id, selected) {
  if (!state.periodDraft) throw new Error('Apri prima un nuovo periodo ATR.');
  if (!COMPONENTS.some(component => component.id === id)) throw new Error('Componente sconosciuto.');
  const activeProjects = state.activeProjects.filter(project => project.id !== id);
  if (selected && activeProjects.length >= MAX_PROJECTS) throw Error('Controlla il limite di progetti, gli slot e gli ingegneri liberi.');
  if (selected) activeProjects.push({ id, origin: 'carryover' });
  return { ...state, activeProjects };
}

export function confirmPeriod(state) {
  if (!state.periodDraft) throw new Error('Nessuna bozza di periodo.');
  validateStep(state.settings, 1, state.activeProjects);
  validateStep(state.settings, 2, state.activeProjects);
  if (state.settings.maxProjects !== 'auto' && Number(state.settings.maxProjects) > Number(state.settings.slots)) {
    state = { ...state, settings: { ...state.settings, maxProjects: 'auto' } };
  }
  return { ...state, periodDraft: null, step: 3, furthest: 3 };
}

export function cancelPeriod(state) {
  if (!state.periodDraft) return state;
  return restoreSnapshot(structuredClone(state.periodDraft.previous), false);
}

export function activeIds(projects) {
  return projects.map(project => project.id);
}

export function sessionInput(state) {
  validateSlots(state.settings, state.activeProjects);
  return { ...inputFromSettings(state.settings), excludedComponents: activeIds(state.activeProjects) };
}

export function sessionSignature(state) {
  return JSON.stringify([sessionInput(state), state.settings.custom ?? {}]);
}

export function registerPlan(settings, currentProjects, plannedProjects) {
  validateSlots(settings, currentProjects);
  const resources = inputFromSettings(settings);
  const used = plannedProjects.reduce((total, project) => ({
    budget: total.budget + project.cost,
    cfd: total.cfd + project.cfd,
    wind: total.wind + project.wind,
    engineers: total.engineers + fieldNumber(project.engineers ?? 1, 'gli ingegneri assegnati', 1, 6, true),
    slots: total.slots + 1,
  }), { budget: 0, cfd: 0, wind: 0, slots: 0, engineers: 0 });
  const ids = new Set(activeIds(currentProjects));
  for (const project of plannedProjects) {
    const component = COMPONENTS.find(c => c.id === project.id);
    const n = project.engineers ?? 1;
    const sliders = project.positions;
    if (!component || !Number.isInteger(n) || n < 1 || n > 6 ||
        (project.duration != null && project.duration !== resources.durations[project.id]) ||
        (sliders != null && (!Array.isArray(sliders) || Array.from(sliders).some(v=>!Number.isInteger(v)||v<0||v>10))) ||
        project.cost !== projectCost(component, project.approach ?? 'normal') ||
        !Number.isSafeInteger(project.cfd) || project.cfd < 0 ||
        !Number.isSafeInteger(project.wind) || project.wind < 0) {
      throw new Error('Il piano non è compatibile con le risorse attualmente registrate.');
    }
    const days = projectDays(component, project.approach ?? 'normal', n);
    if ((project.days != null && project.days !== days) || days > (resources.deadlineDays ?? Infinity)) {
      throw new Error('Il piano non è compatibile con le risorse attualmente registrate.');
    }
    if (ids.has(project.id)) throw new Error('Un componente è già in sviluppo.');
    ids.add(project.id);
  }
  const intensive = plannedProjects.filter(p=>p.approach==='intense').length;
  if (intensive < (resources.minimumIntense ?? 0) || !plannedProjects.length || used.engineers > resources.engineers || used.budget > resources.budget ||
      used.cfd > resources.cfdMauh * 10 + 1e-7 || used.wind > resources.windHours || used.slots > resources.maxProjects) {
    throw new Error('Il piano non è compatibile con le risorse attualmente registrate.');
  }
  const updated = {
    ...settings,
    budget: String((resources.budget - used.budget) / 1e6),
    cfdMauh: String((Math.round(resources.cfdMauh * 10) - used.cfd) / 10),
    windHours: String(resources.windHours - used.wind),
    engineers: String(resources.engineers - used.engineers),
    slots: String(resources.slots - used.slots),
    maxProjects: 'auto',
  };
  return {
    settings: updated,
    activeProjects: [...currentProjects, ...plannedProjects.map(project => ({
      id: project.id, engineers: project.engineers ?? 1, approach: project.approach, cost: project.cost, days: project.days,
      cfdMauh: project.cfd / 10, wind: project.wind, positions: project.positions,
      duration: project.duration, registeredAt: new Date().toISOString(),
    }))],
  };
}

export function releaseProject(settings, currentProjects, id) {
  const completed = currentProjects.find(project => project.id === id);
  if (!completed) throw new Error('Progetto non registrato.');
  const slots = fieldNumber(settings.slots, 'gli slot liberi', 0, MAX_PROJECTS, true);
  const engineers = fieldNumber(settings.engineers, 'gli ingegneri liberi', 0, MAX_ENGINEERS, true);
  const activeProjects = currentProjects.filter(project => project.id !== id);
  const returned = completed.engineers ?? 0;
  if (!Number.isInteger(returned) || returned < 0 || returned > 6) throw Error('Ingegneri non validi');
  return {
    settings: { ...settings,
      engineers: String(Math.min(freeEngineerLimit(activeProjects), engineers + returned)),
      slots: String(Math.min(Math.max(0,MAX_PROJECTS-activeProjects.length), slots + 1)) },
    activeProjects,
  };
}

function snapshot(state, includeDraft = true) {
  return {
      version: 1,
      capacityVersion: 1,
      settings: state.settings,
      step: state.step === 4 ? 3 : state.step,
      furthest: state.furthest,
      theme: state.theme,
      result: state.result,
      activePlan: state.activePlan,
      selection: state.selection,
      resultView: state.resultView,
      scheduleEngineers: state.scheduleEngineers,
      activeProjects: state.activeProjects,
      periodNumber: state.periodNumber ?? 1,
      periodDraft: includeDraft ? state.periodDraft ?? null : null,
  };
}

export function saveState(state, storage) {
  try {
    const target = storage ?? globalThis.localStorage;
    target.setItem(STORAGE_KEY, JSON.stringify(snapshot(state)));
    return true;
  } catch {
    return false;
  }
}
