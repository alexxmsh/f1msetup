import { allocateEngineers, earlyBenefit } from './timeline.mjs';
import { APPROACHES, defaultRanks, MAX_ENGINEERS, projectCost, projectDays } from './profile.mjs';
import { evaluatePlan, integer } from './simulator.mjs';
import { OBJECTIVE_VERSION, metricLines, rankWeights, scorePlan } from './objective.mjs';
import { minimumSelectionCosts } from './selection-catalog.mjs';

const variable = (name, coef) => ({ name, coef });
// All calibrated project costs (including approaches) are multiples of this
// unit. Keeping the constraint integral avoids GLPK feasibility tolerances
// accepting a project just a few dollars above the actual budget.
const COST_UNIT = 100_000;
export const OPTIMIZER_VERSION = '6';

function resourceSessions(value) {
  const sessions = Math.round(value * 10);
  if (!Number.isFinite(value) || value < 0 || Math.abs(value * 10 - sessions) > 1e-7) {
    throw new RangeError('MAUh: incrementi di 0.1 richiesti');
  }
  return integer(sessions, 'Sessioni CFD');
}

function knownIds(profile, values, label) {
  if (!Array.isArray(values)) throw new TypeError(label + ': lista richiesta');
  const ids = new Set(values);
  if (ids.size !== values.length || values.some(id => !profile.components.some(component => component.id === id))) {
    throw new RangeError(label + ': componenti non validi');
  }
  return ids;
}

export function normalizeInputs(profile, input = {}) {
  const budget = integer(input.budget ?? 5_000_000, 'Budget');
  const slots = integer(input.slots ?? 4, 'Slot liberi', 0, 6);
  const engineers = input.engineers == null ? null : integer(input.engineers, 'Ingegneri liberi', 0, MAX_ENGINEERS);
  const maxProjects = Math.min(engineers ?? slots, integer(input.maxProjects ?? slots, 'Progetti massimi', 0, slots));
  const exactProjects = input.exactProjects == null ? null : integer(input.exactProjects, 'Numero di progetti', 0, maxProjects);
  const cfd = resourceSessions(input.cfdMauh ?? 0);
  const wind = integer(input.windHours ?? 0, 'Ore galleria');
  const gridSize = input.gridSize ?? 22;
  const ranks = input.ranks ?? defaultRanks(gridSize);
  const weights = rankWeights(ranks, gridSize);
  const required = knownIds(profile, input.requiredComponents ?? [], 'Componenti richiesti');
  const excluded = knownIds(profile, input.excludedComponents ?? [], 'Componenti esclusi');
  if ([...required].some(id => excluded.has(id))) throw new RangeError('Componente sia richiesto sia escluso');
  for (const overrides of [input.durations, input.fixedApproaches]) {
    if (overrides == null) continue;
    if (typeof overrides !== 'object' || Array.isArray(overrides)) throw new TypeError('Configurazione non valida');
    knownIds(profile, Object.keys(overrides), 'Configurazione');
  }
  const durations = {};
  const fixedApproaches = input.fixedApproaches ?? {};
  for (const component of profile.components) {
    durations[component.id] = integer(input.durations?.[component.id] ?? component.duration, 'Durata', 0, 10);
    if (fixedApproaches[component.id] != null && !Object.hasOwn(APPROACHES, fixedApproaches[component.id])) {
      throw new RangeError('Approccio non valido per ' + component.name);
    }
  }
  const strategy = input.strategy ?? 'performance';
  if (!['performance', 'deadline', 'growth'].includes(strategy)) throw new RangeError('Strategia non valida');
  const deadlineDays = strategy === 'deadline' ? integer(input.deadlineDays, 'Scadenza in giorni', 1) : null;
  const minimumIntense = strategy === 'growth' ? integer(input.minimumIntense ?? 1, 'Progetti intensivi minimi', 1, 6) : 0;
  return {
    budget, slots, engineers, maxProjects, exactProjects, cfd, wind, gridSize, ranks: [...ranks], weights,
    required, excluded, durations, fixedApproaches, strategy, deadlineDays, minimumIntense,
  };
}

// Rushing can free engineers needed by another simultaneous project.
function crewNeeded(component, approach, input) {
  if (input.deadlineDays == null) return 1;
  for (let n = 1; n <= Math.min(6, input.engineers ?? 1); n++) {
    if (projectDays(component, approach, n) <= input.deadlineDays) return n;
  }
  return Infinity;
}

function eligibleApproaches(component, input) {
  if (input.excluded.has(component.id)) return [];
  const fixed = input.fixedApproaches[component.id];
  if (fixed) {
    return !Number.isFinite(crewNeeded(component, fixed, input)) ? [] : [fixed];
  }
  if (input.strategy === 'deadline') {
    const normal = crewNeeded(component, 'normal', input);
    const rushed = crewNeeded(component, 'rushed', input);
    const modes = Number.isFinite(normal) ? ['normal'] : [];
    if (rushed < normal) modes.push('rushed');
    return modes;
  }
  return input.strategy === 'growth' ? ['normal', 'intense'] : ['normal'];
}

function selectionCosts(profile, input) {
  return minimumSelectionCosts(profile, component => eligibleApproaches(component, input),
    input.required, input.minimumIntense, input.engineers,
    (component, approach) => crewNeeded(component, approach, input));
}

function calculateCapacity(profile, input, costs = selectionCosts(profile, input)) {
  const minimumCostByCount = costs.byCount.map(cost => Number.isFinite(cost) ? cost : null);
  const affordableCounts = minimumCostByCount.flatMap((cost, count) => cost != null && cost <= input.budget ? [count] : []);
  const feasibleCounts = affordableCounts.filter(count =>
    count <= input.maxProjects && (input.exactProjects == null || count === input.exactProjects));
  return {
    minimumCostByCount,
    affordableCounts,
    maxAffordable: Math.max(0, ...affordableCounts),
    maxStartable: Math.max(0, ...affordableCounts.filter(count => count <= input.slots)),
    feasibleCounts,
  };
}

export function projectCapacity(profile, input) {
  return calculateCapacity(profile, normalizeInputs(profile, input));
}

function createModel(glpk, profile, input) {
  const affordable = profile.normalBudgetMinimumByCount.filter(cost => cost <= input.budget).length - 1;
  const costs = selectionCosts(profile, input);
  const capacity = calculateCapacity(profile, input, costs);
  const projectLimit = Math.min(input.maxProjects, affordable, Math.max(0, ...capacity.feasibleCounts));
  if (!capacity.feasibleCounts.length) return { impossible: 'Nessuna combinazione di costi, approcci e slot compatibile', capacity };
  if (input.required.size > projectLimit || (input.exactProjects != null && input.exactProjects > projectLimit)) {
    return { impossible: 'Budget o slot insufficiente per il numero di progetti richiesto' };
  }
  const model = {
    name: 'F1M24-development',
    objective: { direction: glpk.GLP_MAX, name: 'utility', vars: [] },
    subjectTo: [], bounds: [], binaries: [], generals: [],
  };
  const upper = (name, vars, ub) => model.subjectTo.push({
    name, vars, bnds: { type: glpk.GLP_UP, ub, lb: 0 },
  });
  const lower = (name, vars, lb) => model.subjectTo.push({
    name, vars, bnds: { type: glpk.GLP_LO, ub: 0, lb },
  });
  const equal = (name, vars, value) => model.subjectTo.push({
    name, vars, bnds: { type: glpk.GLP_FX, ub: value, lb: value },
  });
  const boundedInteger = (name, max) => {
    model.generals.push(name);
    model.bounds.push({ name, type: max ? glpk.GLP_DB : glpk.GLP_FX, lb: 0, ub: max });
  };

  const metricTerms = profile.rankedMetricIndices.map(() => []);
  const crewTerms = [], budgetTerms = [], selectionTerms = [], cfdTerms = [], windTerms = [], growthTerms = [];
  const groups = [];
  const flexibleGrowth = [];
  const addDelta = (name, vector) => {
    profile.rankedMetricIndices.forEach((metric, i) => {
      const coef = vector[metric] / profile.scales[i];
      if (coef !== 0) metricTerms[i].push(variable(name, coef));
    });
  };

  for (const [j, component] of profile.components.entries()) {
    const approaches = eligibleApproaches(component, input).filter(approach => projectCost(component, approach) <= input.budget);
    if (!approaches.length) {
      if (input.required.has(component.id)) return { impossible: 'Componente richiesto senza approccio ammissibile: ' + component.name };
      continue;
    }
    const selected = approaches.map(approach => ({ approach, name: `p${j}_${approach}` }));
    if (selected.some(mode => mode.approach === 'normal') && selected.some(mode => mode.approach === 'intense')) {
      flexibleGrowth.push({
        cost: component.cost, normal: selected.find(mode => mode.approach === 'normal').name,
        intense: selected.find(mode => mode.approach === 'intense').name,
      });
    }
    const gates = selected.map(mode => variable(mode.name, 1));
    upper(`unique_${j}`, gates, 1);
    if (input.required.has(component.id)) equal(`required_${j}`, gates, 1);
    for (const mode of selected) {
      model.binaries.push(mode.name);
      if (input.engineers != null) crewTerms.push(variable(mode.name, crewNeeded(component, mode.approach, input)));
      selectionTerms.push(variable(mode.name, 1));
      const cost = projectCost(component, mode.approach) / COST_UNIT;
      if (!Number.isSafeInteger(cost)) throw new Error('Costo incompatibile con l’unità di budget');
      budgetTerms.push(variable(mode.name, cost));
      if (mode.approach === 'intense') growthTerms.push(variable(mode.name, 1));
      const base = component.vehicle.base.map((coef, k) =>
        coef + component.durationTable[input.durations[component.id]].vehicleDelta[k]);
      addDelta(mode.name, base);
    }
    const gate = (name, maximum) => {
      boundedInteger(name, maximum);
      if (maximum > 0) upper(`gate_${name}`, [variable(name, 1), ...gates.map(term => variable(term.name, -maximum))], 0);
    };
    const priorities = component.attributes.map((_, k) => {
      const name = `x${j}_${k}`;
      gate(name, 10);
      addDelta(name, component.vehicle.priority[k]);
      return name;
    });
    const cfd = `cfd_${j}`, wind = `wind_${j}`;
    gate(cfd, input.cfd);
    gate(wind, input.wind);
    cfdTerms.push(variable(cfd, 1)); windTerms.push(variable(wind, 1));
    addDelta(cfd, component.vehicle.cfd);
    addDelta(wind, component.vehicle.wind);
    groups.push({ component, selected, priorities, cfd, wind, bit: 1 << j });
  }
  if (input.exactProjects != null) equal('project_count', selectionTerms, input.exactProjects);
  else upper('project_limit', selectionTerms, projectLimit);
  upper('budget', budgetTerms, Math.floor(input.budget / COST_UNIT));
  if (crewTerms.length) upper('engineers', crewTerms, input.engineers);
  upper('cfd', cfdTerms, input.cfd);
  upper('wind', windTerms, input.wind);
  if (input.minimumIntense > 0) {
    lower('growth', growthTerms, input.minimumIntense);
    // Flexible intensive modes have identical immediate performance to normal.
    // Extra intensives and assignments to dearer selected components can always
    // be replaced at lower cost, preserving every constraint and the utility.
    upper('flexible_growth_limit', flexibleGrowth.map(mode => variable(mode.intense, 1)), input.minimumIntense);
    flexibleGrowth.sort((a, b) => a.cost - b.cost);
    for (let i = 0; i < flexibleGrowth.length; i++) {
      for (let j = i + 1; j < flexibleGrowth.length; j++) {
        upper(`growth_order_${i}_${j}`, [
          variable(flexibleGrowth[i].normal, 1), variable(flexibleGrowth[j].intense, 1),
        ], 1);
      }
    }
  }
  // The six component-selection variables have only 64 possible subsets.
  // Eliminate every subset whose cheapest eligible approaches exceed budget.
  // This strengthens the relaxation without eliminating any feasible plan.
  for (let mask = 0; mask < 2 ** groups.length; mask++) {
    let profileMask = 0, count = 0;
    const terms = [];
    for (const [index, group] of groups.entries()) {
      const selected = Boolean(mask & (1 << index));
      terms.push(...group.selected.map(mode => variable(mode.name, selected ? 1 : -1)));
      if (!selected) continue;
      count++;
      profileMask |= group.bit;
    }
    if (costs.byMask[profileMask] > input.budget) {
      upper(`unaffordable_subset_${mask}`, terms, count - 1);
    }
  }

  // An epigraph for the minimum of the supporting lines of each concave utility.
  for (const [k, terms] of metricTerms.entries()) {
    const name = `utility_${k}`;
    model.objective.vars.push(variable(name, 1));
    model.bounds.push({ name, type: glpk.GLP_FR, lb: 0, ub: 0 });
    metricLines(profile, input.weights[k], k).forEach((line, i) =>
      upper(`utility_${k}_${i}`, [
        variable(name, 1),
        ...terms.map(term => variable(term.name, -term.coef * line.slope)),
      ], line.intercept));
  }
  return { model, groups, budgetTerms, metricTerms, capacity };
}

function decode(profile, input, groups, values) {
  const configs = [];
  for (const group of groups) {
    const modes = group.selected.filter(mode => Math.round(values[mode.name] ?? 0) === 1);
    if (modes.length > 1) throw new Error('Solver: più di un approccio selezionato');
    if (modes.length === 0) continue;
    configs.push({
      id: group.component.id,
      approach: modes[0].approach,
      positions: group.priorities.map(name => Math.round(values[name] ?? 0)),
      cfd: Math.round(values[group.cfd] ?? 0),
      wind: Math.round(values[group.wind] ?? 0),
      duration: input.durations[group.component.id],
    });
  }
  const plan = evaluatePlan(profile, configs);
  if (input.engineers != null) {
    const crew = allocateEngineers(profile, plan.projects, input.engineers);
    if (!crew) throw new Error('Ingegneri insufficienti per il piano');
    plan.days = crew.days;
    plan.engineersUsed = crew.engineersUsed;
    plan.projects.forEach((project, i) => Object.assign(project, crew.projects[i]));
  }
  const ids = new Set(configs.map(config => config.id));
  if (plan.cost > input.budget || plan.cfd > input.cfd || plan.wind > input.wind ||
      plan.slots > input.maxProjects || plan.intenseProjects < input.minimumIntense ||
      (input.exactProjects != null && plan.slots !== input.exactProjects) ||
      [...input.required].some(id => !ids.has(id)) || [...input.excluded].some(id => ids.has(id)) ||
      (input.deadlineDays != null && plan.days > input.deadlineDays)) {
    throw new Error('Il piano restituito dal solver non rispetta i vincoli');
  }
  return summarizePlan(profile, plan, input);
}

// Also used to verify persisted results without invoking the solver.
export function summarizePlan(profile, plan, input) {
  const utility = scorePlan(profile, plan.vehicleDelta, input.ranks, input.gridSize);
  const impactOrder = plan.projects.map(project => {
    const remainingDelta = plan.vehicleDelta.map((value, k) => value - project.vehicleDelta[k]);
    return {
      id: project.id,
      individualScore: scorePlan(profile, project.vehicleDelta, input.ranks, input.gridSize).score,
      marginalScore: utility.score - scorePlan(profile, remainingDelta, input.ranks, input.gridSize).score,
    };
  }).sort((a, b) => b.marginalScore - a.marginalScore);
  return {
    ...plan, ...utility, impactOrder,
    remaining: { budget: input.budget - plan.cost, slots: input.slots - plan.slots, cfd: input.cfd - plan.cfd, wind: input.wind - plan.wind },
  };
}

/**
 * The solver is injected: Node uses the local GLPK WASM package, and a future
 * browser worker can supply its local adapter with the same contract.
 */
export async function optimizePlan(profile, input, glpk, options = {}) {
  const settings = normalizeInputs(profile, input);
  const built = createModel(glpk, profile, settings);
  if (built.impossible) return { status: 'infeasible', reason: built.impossible, plan: null, capacity: built.capacity };
  const { model, groups } = built;
  const solverOptions = { msglev: glpk.GLP_MSG_OFF, presol: true, mipgap: 0 };
  if (options.timeLimitSeconds != null) {
    if (!Number.isFinite(options.timeLimitSeconds) || options.timeLimitSeconds <= 0) throw new RangeError('Limite temporale non valido');
    solverOptions.tmlim = options.timeLimitSeconds;
  }
  const start = performance.now();
  options.onProgress?.({ phase: 'solving', model: { integers: model.generals.length, binaries: model.binaries.length } });
  const result = await glpk.solve(model, solverOptions);
  const { status, vars, z } = result.result;
  let elapsedMs = performance.now() - start;
  if (![glpk.GLP_OPT, glpk.GLP_FEAS].includes(status)) {
    options.onProgress?.({ phase: 'finished', status: status === glpk.GLP_NOFEAS ? 'infeasible' : 'undetermined' });
    return {
      status: status === glpk.GLP_NOFEAS ? 'infeasible' : 'undetermined',
      reason: status === glpk.GLP_NOFEAS ? 'Nessun piano compatibile con i vincoli' : 'Nessuna soluzione verificata dal solver',
      plan: null, elapsedMs, solverStatus: status,
    };
  }
  let plan = decode(profile, settings, groups, vars);
  let costTieBreak = 'not-needed';
  // Lexicographic preference: among equivalent utility optima, preserve budget.
  // This is a separate solve, so a cost weight cannot distort the main objective.
  const tolerance = 1e-7;
  // The enumerated selection catalog already proves the cheapest feasible
  // cost. No second solve can improve it when the primary meets this bound.
  const floorCost = Math.min(...built.capacity.feasibleCounts.map(n=>built.capacity.minimumCostByCount[n]));
  if (status === glpk.GLP_OPT && plan.cost > floorCost && options.costTieBreak !== false) {
    const remaining = options.timeLimitSeconds == null ? Infinity : options.timeLimitSeconds - elapsedMs / 1000;
    if (remaining > 0.01) {
      const cheaperModel = {
        ...model,
        objective: { direction: glpk.GLP_MIN, name: 'cost', vars: built.budgetTerms },
        subjectTo: [...model.subjectTo, {
          name: 'preserve_utility',
          vars: model.objective.vars,
          bnds: { type: glpk.GLP_LO, lb: z - tolerance, ub: 0 },
        }],
      };
      const secondaryOptions = { ...solverOptions };
      if (Number.isFinite(remaining)) secondaryOptions.tmlim = remaining;
      const secondary = await glpk.solve(cheaperModel, secondaryOptions);
      if ([glpk.GLP_FEAS, glpk.GLP_OPT].includes(secondary.result.status)) {
        const cheaper = decode(profile, settings, groups, secondary.result.vars);
        if (cheaper.score >= z - 2 * tolerance && cheaper.cost <= plan.cost) {
          plan = cheaper;
          costTieBreak = secondary.result.status === glpk.GLP_OPT ? 'optimal' : 'feasible';
        }
      }
      elapsedMs = performance.now() - start;
    } else costTieBreak = 'skipped-time-limit';
  }
  const scoreError = Math.abs(plan.score - z);
  if (status === glpk.GLP_OPT && scoreError > 1e-5) {
    throw new Error('Disallineamento tra modello e valutazione del piano: ' + scoreError);
  }
  options.onProgress?.({ phase: 'finished', status: status === glpk.GLP_OPT ? 'optimal' : 'feasible', score: plan.score });
  return {
    status: status === glpk.GLP_OPT ? 'optimal' : 'feasible',
    objective: OBJECTIVE_VERSION,
    objectiveScore: plan.score,
    solverObjective: z,
    scoreError,
    costTieBreak,
    costTieBreakTolerance: tolerance,
    elapsedMs,
    modelSize: { integers: model.generals.length, binaries: model.binaries.length, constraints: model.subjectTo.length },
    capacity: built.capacity,
    plan,
  };
}

// Individual rankings use the same objective and solver, without reserving ATR
// independently on every component. Once selected, the global plan reallocates
// resources and slider values together.
export async function rankComponents(profile, input, glpk, options = {}) {
  const results = [];
  for (const [i, component] of profile.components.entries()) {
    const result = await optimizePlan(profile, {
      ...input, strategy: 'performance', budget: component.cost, slots: 1, maxProjects: 1,
      exactProjects: 1, engineers: 1, cfdMauh: 0, windHours: 0, requiredComponents: [component.id],
      excludedComponents: [], fixedApproaches: {},
    }, glpk, options);
    results.push({ id: component.id, name: component.name, ...result });
    options.onProgress?.({ phase: 'individual', completed: i + 1, total: profile.components.length, component: component.id });
  }
  return results.sort((a, b) => (b.objectiveScore ?? -Infinity) - (a.objectiveScore ?? -Infinity));
}

function weakMetrics(settings) {
  const deficits = settings.ranks.map(rank => (rank - 1) / (settings.gridSize - 1));
  const upperDeficit = Math.max(...deficits);
  if (upperDeficit === 0) return [];
  return deficits.map((deficit, i) => ({ deficit, i })).filter(item =>
    item.deficit > 0 && item.deficit >= Math.min(0.65, upperDeficit));
}

function coverage(profile, settings, plan) {
  const weak = weakMetrics(settings);
  if (!weak.length) return 0;
  return Math.min(...weak.map(({ i, deficit }) =>
    plan.vehicleDelta[profile.rankedMetricIndices[i]] / profile.scales[i] / deficit));
}

function signature(plan) {
  return JSON.stringify(plan.projects.map(p => [p.id, p.approach, p.positions, p.duration, p.cfd, p.wind, p.engineers]));
}

// Exact-cardinality optima. Every count retains the budget, ATR, deadline,
// durations and component restrictions of the original request.
export async function planByCount(profile, input, glpk, options = {}, primary = null) {
  const capacity = projectCapacity(profile, input);
  const counts = capacity.feasibleCounts;
  const entries = [];
  for (const [index, count] of counts.entries()) {
    const result = primary?.status === 'optimal' && primary.plan?.slots === count
      ? primary : await optimizePlan(profile, { ...input, exactProjects: count }, glpk, {
        ...options, onProgress: undefined,
      });
    entries.push({ count, ...result });
    options.onProgress?.({ phase: 'count', completed: index + 1, total: counts.length, count });
  }
  const certified = entries.filter(entry => entry.status === 'optimal');
  const best = Math.max(0, ...certified.map(entry => entry.objectiveScore));
  for (const [index, entry] of entries.entries()) {
    if (!entry.plan) continue;
    const previous = entries[index - 1];
    const comparable = entry.status === 'optimal' && previous?.status === 'optimal';
    const extraCost = comparable ? entry.plan.cost - previous.plan.cost : null;
    const extraScore = comparable ? entry.objectiveScore - previous.objectiveScore : null;
    entry.comparison = {
      extraCost, extraScore,
      previousCount: comparable ? previous.count : null,
      gainPerMillion: extraCost > 0 ? extraScore / (extraCost / 1e6) : null,
      relativeEfficiency: best > 0 ? entry.objectiveScore / best : null,
      dominated: certified.some(other => other.count !== entry.count &&
        other.plan.cost <= entry.plan.cost && other.objectiveScore >= entry.objectiveScore - 1e-7 &&
        (other.plan.cost < entry.plan.cost || other.objectiveScore > entry.objectiveScore + 1e-7)),
    };
  }
  return { entries, capacity };
}

/**
 * Alternative plans preserve the user's constraints. Economy and balanced
 * coverage use an explicit minimum utility relative to the optimal primary
 * plan; they are optimized independently, not made by editing its sliders.
 */
export async function planAlternatives(profile, input, glpk, options = {}) {
  const primary = await optimizePlan(profile, input, glpk, options);
  const byCount = await planByCount(profile, input, glpk, options, primary);
  if (primary.status !== 'optimal' || primary.objectiveScore <= 0) return { primary, alternatives: [], byCount };
  const settings = normalizeInputs(profile, input);
  const utilityFraction = options.utilityFraction ?? 0.9;
  if (!Number.isFinite(utilityFraction) || utilityFraction < 0 || utilityFraction > 1) throw new RangeError('Frazione utilità non valida');
  const floor = primary.objectiveScore * utilityFraction;
  const alternatives = [];
  const seen = new Set([signature(primary.plan)]);
  const addAlternative = (kind, result, additional = {}) => {
    if (!result.plan?.projects.length || seen.has(signature(result.plan))) return;
    seen.add(signature(result.plan));
    alternatives.push({ kind, ...result, ...additional });
  };
  const advanced = earlyBenefit(profile,primary.plan,settings);
  if (advanced) addAlternative('advance', {
    status:'optimal', objective:'advance', objectiveScore:advanced.score, plan:advanced,
  });
  const solverOptions = { msglev: glpk.GLP_MSG_OFF, presol: true, mipgap: 0 };
  if (options.timeLimitSeconds != null) solverOptions.tmlim = options.timeLimitSeconds;

  for (const kind of ['economy', 'coverage']) {
    const built = createModel(glpk, profile, settings);
    if (built.impossible) continue;
    const { model, groups } = built;
    const utilityObjective = model.objective;
    model.subjectTo.push({
      name: 'minimum_utility',
      vars: model.objective.vars,
      bnds: { type: glpk.GLP_LO, lb: floor, ub: 0 },
    });
    if (kind === 'economy') {
      model.objective = { direction: glpk.GLP_MIN, name: 'cost', vars: built.budgetTerms };
    } else {
      const weak = weakMetrics(settings);
      if (!weak.length) continue;
      const name = 'coverage';
      model.bounds.push({ name, type: glpk.GLP_FR, lb: 0, ub: 0 });
      for (const { i, deficit } of weak) {
        model.subjectTo.push({
          name: 'coverage_' + i,
          vars: [variable(name, 1), ...built.metricTerms[i].map(term => variable(term.name, -term.coef / deficit))],
          bnds: { type: glpk.GLP_UP, lb: 0, ub: 0 },
        });
      }
      model.objective = { direction: glpk.GLP_MAX, name, vars: [variable(name, 1)] };
    }
    const start = performance.now();
    const result = await glpk.solve(model, solverOptions);
    if (![glpk.GLP_OPT, glpk.GLP_FEAS].includes(result.result.status)) continue;
    let plan = decode(profile, settings, groups, result.result.vars);
    let secondaryStatus = 'not-run';
    // At the minimum attainable cost (or maximum coverage), maximize utility
    // again. The secondary objective cannot sacrifice the primary objective.
    if (result.result.status === glpk.GLP_OPT) {
      const remaining = options.timeLimitSeconds == null ? Infinity :
        options.timeLimitSeconds - (performance.now() - start) / 1000;
      if (remaining > 0.01) {
        const fixedObjective = kind === 'economy'
          ? { name: 'fixed_cost', vars: built.budgetTerms,
              bnds: { type: glpk.GLP_FX, lb: plan.cost / COST_UNIT, ub: plan.cost / COST_UNIT } }
          : { name: 'fixed_coverage', vars: model.objective.vars,
              bnds: { type: glpk.GLP_LO, lb: result.result.z - 1e-8, ub: 0 } };
        const secondaryOptions = { ...solverOptions };
        if (Number.isFinite(remaining)) secondaryOptions.tmlim = remaining;
        const secondary = await glpk.solve({
          ...model, objective: utilityObjective,
          subjectTo: [...model.subjectTo, fixedObjective],
        }, secondaryOptions);
        if ([glpk.GLP_OPT, glpk.GLP_FEAS].includes(secondary.result.status)) {
          const refined = decode(profile, settings, groups, secondary.result.vars);
          const preservesObjective = kind === 'economy'
            ? refined.cost === plan.cost
            : coverage(profile, settings, refined) >= coverage(profile, settings, plan) - 1e-7;
          if (preservesObjective && refined.score >= floor - 1e-6 && refined.score >= plan.score - 1e-7) {
            plan = refined;
            secondaryStatus = secondary.result.status === glpk.GLP_OPT ? 'optimal' : 'feasible';
          }
        }
      }
    }
    if (plan.score < floor - 1e-6) throw new Error('Soluzione alternativa sotto la soglia richiesta');
    const scoreCoverage = coverage(profile, settings, plan);
    if ((kind === 'economy' && plan.cost >= primary.plan.cost) ||
        (kind === 'coverage' && scoreCoverage <= coverage(profile, settings, primary.plan) + 1e-6)) continue;
    addAlternative(kind, {
      status: result.result.status === glpk.GLP_OPT ? 'optimal' : 'feasible',
      objective: kind, objectiveScore: plan.score,
      elapsedMs: performance.now() - start, plan, secondaryStatus,
    }, { minimumUtility: floor, coverage: scoreCoverage });
  }

  if (settings.strategy === 'performance') {
    const possibleDays = profile.components.flatMap(component => Array.from(
      { length: Math.min(6, input.engineers ?? 1) },
      (_, i) => [projectDays(component, 'normal', i + 1), projectDays(component, 'rushed', i + 1)]
    ).flat());
    const earlier = Math.max(0, ...possibleDays.filter(days => days < primary.plan.days));
    if (earlier > 0) {
      const faster = await optimizePlan(profile, { ...input, strategy: 'deadline', deadlineDays: earlier }, glpk, options);
      addAlternative('earlier', faster, { deadlineDays: earlier });
    }
    const growth = await optimizePlan(profile, { ...input, strategy: 'growth', minimumIntense: 1 }, glpk, options);
    addAlternative('growth', growth);
  }
  return { primary, alternatives, byCount };
}
