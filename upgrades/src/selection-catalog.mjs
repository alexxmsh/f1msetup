import { projectCost, projectDays } from './profile.mjs';

const catalogs = new WeakMap();
const MODES = ['normal', 'rushed', 'intense'];

// Each base-4 digit represents an omitted component or one of its three modes.
// Typed arrays keep all 4^6 selections compact and reusable across solves.
export function selectionCatalog(profile) {
  if (catalogs.has(profile)) return catalogs.get(profile);
  const size = 4 ** profile.components.length;
  const cost = new Float64Array(size);
  const mask = new Uint8Array(size);
  const count = new Uint8Array(size);
  const days = new Uint16Array(size);
  const intenseCount = new Uint8Array(size);
  const modes = MODES.map(() => new Uint8Array(size));
  for (const [i, component] of profile.components.entries()) {
    const stride = 4 ** i;
    for (let digit = 1; digit <= 3; digit++) {
      const approach = MODES[digit - 1];
      const componentCost = projectCost(component, approach);
      const componentDays = projectDays(component, approach);
      for (let previous = 0; previous < stride; previous++) {
        const index = digit * stride + previous;
        const bit = 1 << i;
        cost[index] = cost[previous] + componentCost;
        mask[index] = mask[previous] | bit;
        count[index] = count[previous] + 1;
        days[index] = Math.max(days[previous], componentDays);
        intenseCount[index] = intenseCount[previous] + Number(approach === 'intense');
        for (let mode = 0; mode < 3; mode++) {
          modes[mode][index] = modes[mode][previous] | (mode === digit - 1 ? bit : 0);
        }
      }
    }
  }
  const catalog = { size, cost, mask, count, days, intenseCount, modes, queries: new Map() };
  catalogs.set(profile, catalog);
  return catalog;
}

// Mode eligibility, crew requirements, mandatory components and intensity affect minimum
// subset costs. Budget, sliders, ATR, rankings and count limits do not.
export function minimumSelectionCosts(profile, eligible, required, minimumIntense, engineers = null, crewNeeded) {
  const catalog = selectionCatalog(profile);
  const allowed = [0, 0, 0];
  let requiredMask = 0;
  for (const [i, component] of profile.components.entries()) {
    for (const approach of eligible(component)) allowed[MODES.indexOf(approach)] |= 1 << i;
    if (required.has(component.id)) requiredMask |= 1 << i;
  }
  const crews = engineers == null ? [] : MODES.map(mode =>
    profile.components.map(component => crewNeeded(component, mode)));
  const key = [...allowed, requiredMask, minimumIntense, engineers, ...crews.flat()].join(',');
  if (catalog.queries.has(key)) return catalog.queries.get(key);
  const byMask = new Float64Array(2 ** profile.components.length).fill(Infinity);
  const byCount = new Array(profile.components.length + 1).fill(Infinity);
  const [normal, rushed, intense] = catalog.modes;
  for (let i = 0; i < catalog.size; i++) {
    if ((catalog.mask[i] & requiredMask) !== requiredMask || catalog.intenseCount[i] < minimumIntense ||
        (normal[i] & ~allowed[0]) || (rushed[i] & ~allowed[1]) || (intense[i] & ~allowed[2])) continue;
    if (engineers != null) {
      let used = 0;
      for (const [mode, masks] of catalog.modes.entries()) {
        for (let bits = masks[i]; bits; bits &= bits - 1) {
          used += crews[mode][31 - Math.clz32(bits & -bits)];
        }
      }
      if (used > engineers) continue;
    }
    const mask = catalog.mask[i], count = catalog.count[i], cost = catalog.cost[i];
    if (cost < byMask[mask]) byMask[mask] = cost;
    if (cost < byCount[count]) byCount[count] = cost;
  }
  const result = { byMask, byCount };
  // Keep the cache bounded even for repeated manual component selections.
  if (catalog.queries.size >= 64) catalog.queries.delete(catalog.queries.keys().next().value);
  catalog.queries.set(key, result);
  return result;
}
