import { APPROACHES, rounded, projectCost, projectDays } from './profile.mjs';

export function integer(value, label, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new RangeError(`${label}: valore intero da ${min} a ${max} richiesto.`);
  }
  return value;
}

function add(target, values, factor = 1) {
  for (let i = 0; i < target.length; i++) target[i] += values[i] * factor;
}

export function evaluateProject(profile, config) {
  const component = profile.components.find(item => item.id === config.id);
  if (!component) throw new RangeError('Componente sconosciuto');
  if (!Array.isArray(config.positions) || config.positions.length !== component.attributes.length) {
    throw new RangeError('Numero di priorità errato per ' + component.name);
  }
  const positions = Array.from(config.positions, value => integer(value, 'Priorità', 0, 10));
  const duration = integer(config.duration ?? component.duration, 'Durata', 0, 10);
  const cfd = integer(config.cfd ?? 0, 'Sessioni CFD');
  const wind = integer(config.wind ?? 0, 'Ore galleria');
  const approach = config.approach ?? 'normal';
  if (!Object.hasOwn(APPROACHES, approach)) throw new RangeError('Approccio sconosciuto');

  const attributeCents = [...component.competenceCents];
  const vehicleDelta = [...component.vehicle.base];
  const lifespan = component.durationTable[duration];
  positions.forEach((value, j) => {
    const entry = component.sliderTable[j][value];
    add(attributeCents, entry.attributeCents);
    add(vehicleDelta, entry.vehicleDelta);
  });
  add(vehicleDelta, lifespan.vehicleDelta);
  add(vehicleDelta, component.vehicle.cfd, cfd);
  add(vehicleDelta, component.vehicle.wind, wind);
  vehicleDelta[9] = lifespan.weightDelta;
  component.attributes.forEach((key, j) => {
    attributeCents[j] += Math.round(rounded(component.atr.cfd[j] * cfd) * 100);
    attributeCents[j] += Math.round(rounded(component.atr.wind[j] * wind) * 100);
  });
  const attributeDelta = attributeCents.map(value => value / 100);
  return {
    id: component.id,
    name: component.name,
    positions,
    duration,
    cfd,
    cfdMauh: cfd / 10,
    wind,
    approach,
    cost: projectCost(component, approach),
    days: projectDays(component, approach),
    timeEstimate: 'reference-one-engineer',
    attributes: component.attributes.map((key, j) => ({
      key,
      delta: attributeDelta[j],
      value: rounded(component.current[j] + attributeDelta[j]),
    })),
    lifespanKm: lifespan.km,
    extraWeight: lifespan.weight,
    vehicleDelta,
    displayDelta: vehicleDelta.map((value, j) => rounded(value, profile.decimals[j])),
  };
}

export function evaluatePlan(profile, configs) {
  if (new Set(configs.map(config => config.id)).size !== configs.length) {
    throw new RangeError('Un solo progetto per componente nella stessa ondata');
  }
  const projects = configs.map(config => evaluateProject(profile, config));
  const vehicleDelta = profile.metrics.map(() => 0);
  for (const project of projects) add(vehicleDelta, project.vehicleDelta);
  return {
    projects,
    vehicleDelta,
    displayDelta: vehicleDelta.map((value, j) => rounded(value, profile.decimals[j])),
    cost: projects.reduce((total, project) => total + project.cost, 0),
    cfd: projects.reduce((total, project) => total + project.cfd, 0),
    wind: projects.reduce((total, project) => total + project.wind, 0),
    slots: projects.length,
    days: Math.max(0, ...projects.map(project => project.days)),
    intenseProjects: projects.filter(project => project.approach === 'intense').length,
  };
}
