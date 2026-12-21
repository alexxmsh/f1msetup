export const COMPONENTS = [
  { id: 'chassis', name: 'Telaio', cost: 1_000_000, designWork: 6600, manufactureCost: 550_000, manufactureWork: 2000, days: 33, rushedDays: 22, duration: 0 },
  { id: 'front-wing', name: 'Alettone anteriore', cost: 1_800_000, designWork: 8700, manufactureCost: 225_000, manufactureWork: 500, days: 44, rushedDays: 29, duration: 5 },
  { id: 'rear-wing', name: 'Alettone posteriore', cost: 1_800_000, designWork: 8700, manufactureCost: 275_000, manufactureWork: 500, days: 44, rushedDays: 29, duration: 0 },
  { id: 'sidepods', name: 'Pance laterali', cost: 1_000_000, designWork: 6600, manufactureCost: 450_000, manufactureWork: 1500, days: 33, rushedDays: 22, duration: 0 },
  { id: 'underfloor', name: 'Sottoscocca', cost: 1_000_000, designWork: 6600, manufactureCost: 400_000, manufactureWork: 1500, days: 33, rushedDays: 22, duration: 0 },
  { id: 'suspension', name: 'Sospensioni', cost: 1_000_000, designWork: 6600, manufactureCost: 300_000, manufactureWork: 1500, days: 33, rushedDays: 22, duration: 0 },
];

export const APPROACHES = {
  normal: { multiplier: 1, speed: 2, expertisePerDay: 0.9, title: 'Normale' },
  rushed: { multiplier: 1.5, speed: 3, expertisePerDay: 0.9, title: 'Affrettato' },
  intense: { multiplier: 3, speed: 2, expertisePerDay: 1.35, title: 'Intensivo' },
};

export const RANKED_METRIC_INDICES = [0, 2, 3, 4, 5, 6, 7, 8];
export const MAX_ENGINEERS = 20;
export function defaultRanks(gridSize = 22) {
  return REFERENCE_RANKS.map(rank => Math.min(rank, gridSize));
}
export const REFERENCE_RANKS = [19, 17, 10, 2, 3, 21, 21, 1];
export const REFERENCE_CAR = [320.19, 1.859, 51.48, 2.477, 3.580, 4.841, 34.62, 45.27, 55.53, 3];
export const POSITIONS = Array.from({ length: 11 }, (_, i) => i);

export function rounded(value, digits = 2) {
  const scale = 10 ** digits;
  return Math.sign(value) * Math.floor(Math.abs(value) * scale + 0.5 + 1e-8) / scale || 0;
}

export function projectCost(component, approach) {
  if (!Object.hasOwn(APPROACHES, approach)) throw new RangeError('Approccio non valido');
  return component.cost * APPROACHES[approach].multiplier;
}

export function projectDays(component, approach, engineers = 1) {
  if (!Object.hasOwn(APPROACHES, approach)) throw new RangeError('Approccio non valido');
  if (!Number.isInteger(engineers) || engineers < 1 || engineers > 6) throw new RangeError('Ingegneri non validi');
  // Base work, speed and +10% per additional engineer from both save databases.
  // Integer arithmetic preserves exact boundaries before rounding up to days.
  return Math.ceil(component.designWork * 10 / (100 * APPROACHES[approach].speed * (9 + engineers)));
}

function scaled(vector, position) {
  return vector.map(coefficient => coefficient * position || 0);
}

// Stable content identifier for invalidating saved results when coefficients
// or the reference cost/utility data change. This is a cache key, not security.
function referenceId(value) {
  let hash = 2166136261;
  for (const char of JSON.stringify(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return 'ref1-' + hash.toString(16).padStart(8, '0');
}

// Compile only quantities that do not depend on rankings, budget, or hours available.
export function compileReferenceProfile(source) {
  const components = COMPONENTS.map(definition => {
    const raw = source.components[definition.name];
    if (!raw) throw new Error('Profilo senza ' + definition.name);
    const attributes = raw.attributes;
    const vehicle = raw.vehicle_model_with_atr;
    const coefficients = vehicle.coefficient_rows_by_input.map(row => row.map(coefficient => coefficient || 0));
    const priority = coefficients.slice(0, attributes.length);
    const [duration, cfd, wind] = coefficients.slice(attributes.length);
    const terms = attributes.map(key => raw.calibrated_rows[key]);
    const durationData = raw.duration;

    return {
      ...definition,
      attributes,
      current: raw.reference_current_attributes,
      competenceCents: terms.map(row => Math.round(row.bonus_competenza_strutture * 100)),
      atr: {
        cfd: attributes.map(key => source.atr_model.cfd_per_session[key]),
        wind: attributes.map(key => source.atr_model.wind_per_session[key]),
      },
      vehicle: { base: vehicle.intercept.map(coefficient => coefficient || 0), priority, duration, cfd, wind },
      sliderTable: attributes.map((_, j) => POSITIONS.map(x => ({
        attributeCents: terms.map(row => Math.round(rounded(row.offset_terms_at_0[j] + row.coefficients_per_step[j] * x) * 100)),
        vehicleDelta: scaled(priority[j], x),
      }))),
      durationTable: POSITIONS.map(x => ({
        km: durationData.minimum_km + durationData.km_per_step * x,
        weight: rounded(durationData.extra_kg_per_step * x, 1),
        weightDelta: rounded(durationData.extra_kg_per_step * x - durationData.reference_installed_extra_kg, 1),
        vehicleDelta: scaled(duration, x),
      })),
    };
  });
  // Normalization is fixed across all plans, including when a user changes duration.
  const scales = RANKED_METRIC_INDICES.map(k => Math.max(...components.map(component =>
    component.vehicle.base[k] +
    component.durationTable[component.duration].vehicleDelta[k] +
    component.vehicle.priority.reduce((total, row) => total + Math.max(0, row[k] * 10), 0)
  )));
  if (scales.some(value => !Number.isFinite(value) || value <= 0)) throw new Error('Scala di prestazione non valida');

  const knots = [0, 0.125, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12, 16];
  const utilitySegments = knots.slice(1).map((right, i) => {
    const left = knots[i];
    const slope = (Math.log1p(right) - Math.log1p(left)) / (right - left);
    return { slope, intercept: Math.log1p(left) - slope * left };
  });
  const normalBudgetMinimumByCount = [0];
  for (const cost of components.map(component => component.cost).sort((a, b) => a - b)) {
    normalBudgetMinimumByCount.push(normalBudgetMinimumByCount.at(-1) + cost);
  }

  return {
    schemaVersion: 1,
    modelId: referenceId({ components, scales, utilitySegments }),
    reference: '2026-06-22, partita di riferimento; pance laterali confermate successivamente',
    metrics: source.vehicle_metrics,
    decimals: source.vehicle_decimals,
    referenceCar: REFERENCE_CAR,
    rankedMetricIndices: RANKED_METRIC_INDICES,
    scales,
    utilityKnots: knots,
    utilitySegments,
    normalBudgetMinimumByCount,
    components,
  };
}
