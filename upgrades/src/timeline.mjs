import { rounded, projectDays, defaultRanks } from './profile.mjs';
import { scorePlan } from './objective.mjs';
import { integer } from './simulator.mjs';

export function engineeringDays(component, approach, engineers = 1) {
  return projectDays(component, approach, engineers);
}

// All projects start together. For a candidate deadline, each piece needs
// exactly its smallest crew meeting that deadline. Scanning the possible
// completion days proves the minimum makespan and the minimum crew at it.
export function allocateEngineers(profile, projects, available) {
  integer(available, 'Ingegneri disponibili', 0);
  if (projects.length > available) return null;
  if (!projects.length) return { days: 0, engineersUsed: 0, projects: [] };
  const choices = projects.map(project => {
    const component = profile.components.find(c => c.id === project.id);
    if (!component) throw new RangeError('Componente sconosciuto');
    return Array.from({ length: 6 }, (_, index) => ({
      engineers: index + 1, days: engineeringDays(component, project.approach, index + 1),
    }));
  });
  const deadlines = [...new Set(choices.flatMap(rows => rows.map(row => row.days)))].sort((a, b) => a - b);
  for (const deadline of deadlines) {
    const assignments = choices.map(rows => rows.find(row => row.days <= deadline));
    if (assignments.some(row => !row)) continue;
    const engineersUsed = assignments.reduce((sum, row) => sum + row.engineers, 0);
    if (engineersUsed <= available) return {
      days: Math.max(...assignments.map(row => row.days)),
      engineersUsed,
      projects: projects.map((project, i) => ({ id: project.id, ...assignments[i] })),
    };
  }
  return null;
}

function popcount(mask) {
  let count = 0;
  while (mask) { mask &= mask - 1; count++; }
  return count;
}

// Weight is the only tracked car metric for which a positive delta is a loss.
function direction(metric) { return metric === 9 ? -1 : 1; }

export function planTimeline(profile, plan, input, { engineersAvailable = null, delays = {} } = {}) {
  const projects = plan.projects;
  if (new Set(projects.map(p => p.id)).size !== projects.length || projects.length > 6) {
    throw new RangeError('Il calendario richiede al massimo sei componenti distinti');
  }
  const allocation = engineersAvailable == null
    ? { engineersUsed: plan.engineersUsed ?? projects.length, days: plan.days, projects: projects.map(p => ({ id: p.id, engineers: p.engineers ?? 1, days: p.days })) }
    : allocateEngineers(profile, projects, engineersAvailable);
  if (!allocation) return { status: 'infeasible', reason: 'Ingegneri insufficienti per avviare tutti i progetti insieme' };
  const schedule = projects.map((p, index) => {
    const assignment = allocation.projects[index];
    integer(assignment.days, 'Giorni progettazione', 1);
    const delay = integer(delays[p.id] ?? 0, 'Giorni produzione e attesa');
    return { ...assignment, availableDay: assignment.days + delay, name: p.name, approach: p.approach };
  });
  const subsets = scoreSubsets(profile,projects,input);
  const size = subsets.length, full = size - 1;
  const dates = [...new Set(schedule.map(p => p.availableDay))].sort((a, b) => a - b);
  const availableMasks = dates.map(day => schedule.reduce((mask, p, index) =>
    p.availableDay <= day ? mask | (1 << index) : mask, 0));
  const ids = mask => projects.filter((_, i) => mask & (1 << i)).map(p => p.id);
  const finalDelta = subsets[full].displayDelta;
  const losses = delta => delta.flatMap((value, index) => direction(index) * value < 0 ? [{ index, value }] : []);
  function temporaryLosses(delta) {
    return delta.flatMap((value, index) => {
      const signed = direction(index) * value;
      return signed < Math.min(0, direction(index) * finalDelta[index]) - 1e-8 ? [{ index, value }] : [];
    });
  }
  function describe(path) {
    let previous = 0, previousAvailable = 0, utilityDays = 0;
    const events = path.map((mask, index) => {
      const available = availableMasks[index], subset = subsets[mask];
      utilityDays += subset.score * ((dates[index + 1] ?? dates[index]) - dates[index]);
      const event = {
        day: dates[index], newlyAvailable: ids(available & ~previousAvailable),
        install: ids(mask & ~previous), waiting: ids(available & ~mask), installed: ids(mask),
        score: subset.score, displayDelta: subset.displayDelta,
        losses: losses(subset.displayDelta), temporaryLosses: temporaryLosses(subset.displayDelta),
      };
      previous = mask;
      previousAvailable = available;
      return event;
    });
    return { utilityDays, events };
  }
  return {
    status: 'optimal', schedule, engineersUsed: allocation.engineersUsed, designDays: allocation.days,
    availabilityDay: Math.max(0, ...dates), configurations: size,
    immediate: describe(availableMasks),
    recommended: describe(bestInstallations(subsets,dates,availableMasks).path),
    protected: describe(bestInstallations(subsets,dates,availableMasks,temporaryLosses).path),
  };
}

function scoreSubsets(profile, projects, input) {
  const size = 2 ** projects.length;
  const subsets = Array.from({ length: size }, (_, mask) => {
    const delta = profile.metrics.map(() => 0);
    projects.forEach((project, index) => {
      if (mask & (1 << index)) project.vehicleDelta.forEach((value, metric) => { delta[metric] += value; });
    });
    return { delta, displayDelta: delta.map((value, i) => rounded(value, profile.decimals[i])),
      score: scorePlan(profile, delta, input.ranks ?? defaultRanks(input.gridSize), input.gridSize ?? 22).score };
  });
  return subsets;
}

// Only spend spare engineers when earlier installation increases cumulative utility.
// The standard plan already has the unique minimum crew for its completion date.
export function earlyBenefit(profile, plan, input) {
  const spare = input.engineers - plan.engineersUsed;
  if (!(spare > 0) || plan.slots < 2 || input.strategy === 'growth') return null;
  const subsets = scoreSubsets(profile,plan.projects,input);
  const choices = plan.projects.map(p=>{
    const c=profile.components.find(c=>c.id===p.id);
    const rows=[p];
    for(let n=p.engineers+1;n<=Math.min(6,p.engineers+spare);n++){
      const days=projectDays(c,p.approach,n);
      if(days<rows.at(-1).days) rows.push({...p,engineers:n,days});
    }
    return rows;
  });
  // Independent of the final score: a piece can wait until another offsets a loss.
  // For each installed subset retain the best accumulated score through this date.
  function utilityDays(projects) {
    const dates=[...new Set(projects.map(p=>p.days))].sort((a,b)=>a-b);
    const masks=dates.map(day=>projects.reduce((m,p,j)=>p.days<=day?m|(1<<j):m,0));
    return bestInstallations(subsets,dates,masks).utility;
  }
  const base=utilityDays(plan.projects);
  let best=base, extra=0, selected=null;
  const rows=[];
  function search(i,used){
    if(i===choices.length){
      if(!used)return;
      const score=utilityDays(rows);
      if(score>best+1e-9 || (Math.abs(score-best)<=1e-9 && used<extra)){
        best=score; extra=used; selected=rows.slice();
      }
      return;
    }
    for(const row of choices[i]){
      const cost=used+row.engineers-plan.projects[i].engineers;
      if(cost>spare)break;
      rows[i]=row;
      search(i+1,cost);
    }
  }
  search(0,0);
  if(!selected)return null;
  return {...plan, projects:selected, engineersUsed:plan.engineersUsed+extra,
    advance:{extra,utilityDays:best-base,changes:selected.flatMap((p,i)=>
      p.days<plan.projects[i].days?[{id:p.id,name:p.name,from:plan.projects[i].days,to:p.days}]:[])}};
}

function bestInstallations(subsets,dates,availableMasks,temporaryLosses) {
    const full=subsets.length-1;
    // At each completion date, transitions may only add available pieces.
    // Maximize the integral of the same model utility until final delivery.
    // Ties prefer earlier installations (more installed-piece days).
    let states = new Map([[0, { utility: 0, installedDays: 0, path: [] }]]);
    for (const [index, available] of availableMasks.entries()) {
      const next = new Map();
      const days = (dates[index + 1] ?? dates[index]) - dates[index];
      for (let mask = available; ; mask = (mask - 1) & available) {
        if ((index < dates.length - 1 || mask === full) &&
            (!temporaryLosses || !temporaryLosses(subsets[mask].displayDelta).length)) {
          for (const [previous, state] of states) {
            if ((previous & mask) !== previous) continue;
            const utility = state.utility + subsets[mask].score * days;
            const installedDays = state.installedDays + popcount(mask) * days;
            const best = next.get(mask);
            if (!best || utility > best.utility + 1e-10 ||
                (Math.abs(utility - best.utility) <= 1e-10 && installedDays > best.installedDays)) {
              next.set(mask, { utility, installedDays, path: [...state.path, mask] });
            }
          }
        }
        if (mask === 0) break;
      }
      states = next;
    }
    return states.get(full) ?? {path:[],utility:0};
  }
