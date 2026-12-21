import { profileStatus } from './guide.mjs';
import { scorePlan } from './objective.mjs';
import { evaluatePlan } from './simulator.mjs';
import { COMPONENTS, APPROACHES } from './profile.mjs';
import { budgetDollars, freeEngineerLimit, MAX_ENGINEERS, MAX_PROJECTS, ATTRIBUTES, METRICS, PLANS, STEPS, STRATEGIES, sessionInput } from './ui-state.mjs';
import { planTimeline } from './timeline.mjs';

const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

const formats = new Map();
function formatter(digits) {
  if (!formats.has(digits)) formats.set(digits,new Intl.NumberFormat('en-US', {minimumFractionDigits:digits,maximumFractionDigits:digits}));
  return formats.get(digits);
}
const millionFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });
export const num = (value, digits = 0) => formatter(digits).format(value).replaceAll(',', ' ');
export const money = value => num(value) + ' $';
export const millions = value => millionFormat.format(value / 1e6).replaceAll(',', ' ') + ' M $';
export const signed = (value, digits = 2) => (value > 0 ? '+' : '') + num(value || 0, digits);

function field(name, label, value, { suffix = '', type = 'number', min = 0, max, step = 'any', hint = '' } = {}) {
  const scale = max ?? ({ budget: 15, cfdMauh: 10, windHours: 120 })[name];
  const fine = ['budget','windHours','cfdMauh','deadlineDays'].includes(name);
  const tick = step === 'any' ? 0.1 : Number(step);
  return `<div class="field" data-control="${name}">
    <label for="field-${name}" class="field-label">${label}</label>

    <span class="input-wrap"><input lang="en" id="field-${name}" required data-setting="${name}" type="${step === 1 ? type : 'text'}" inputmode="${step === 1 ? 'numeric' : 'decimal'}"
      min="${min}" ${max != null ? `max="${max}"` : ''} step="${step}" value="${escape(value)}"${hint ? ` aria-describedby="hint-${name}"` : ''}>
      ${suffix ? `<span class="input-unit">${suffix}</span>` : ''}</span>
    <div class="dial ${fine ? '' : 'single'}">
      ${fine ? `<button type="button" data-nudge="-1" aria-label="Riduci ${label}">−</button>` : ''}
      <input type="range" data-slide="field-${name}" aria-label="Regola ${label}" min="${min}" max="${max ?? Math.max(scale, Number(value) || 0)}" step="${tick}" value="${escape(value || min)}">
      ${fine ? `<button type="button" data-nudge="1" aria-label="Aumenta ${label}">+</button>` : ''}
    </div>
    ${hint ? `<small id="hint-${name}">${hint}</small>` : ''}
  </div>`;
}

function stats(label, value, extra = '') {
  return `<div class="stat"><span>${label}</span><strong>${value}</strong>${extra ? `<small>${extra}</small>` : ''}</div>`;
}

function heading(kicker, title, description) {
  return `<div class="stage-heading"><span class="eyebrow">${kicker}</span><h1>${title}</h1><p>${description}</p></div>`;
}

export function stepper(state) {
  return `<ol>${STEPS.map((item, index) => {
    const step = index + 1;
    const current = step === state.step;
    const completed = step < state.step || (step < state.furthest && step !== 4);
    const disabled = step > state.furthest || step === 4 || (step === 5 && !state.result);
    return `<li class="${current ? 'current' : ''} ${completed ? 'complete' : ''}">
      <button type="button" data-go="${step}" ${disabled ? 'disabled' : ''} ${current ? 'aria-current="step"' : ''}>
        <span class="step-number">${completed && !current ? '✓' : step}</span>
        <span class="step-label"><span class="full-label">${item.title}</span><span class="short-label">${item.short}</span></span>
      </button></li>`;
  }).join('')}</ol>`;
}

export function periodPanel(state) {
  const draft = Boolean(state.periodDraft);
  return `<button type="button" class="secondary-button" data-action="${draft ? 'cancel-period' : 'new-period'}" ${state.step === 4 ? 'disabled' : ''}>
      ${draft ? 'Annulla bozza' : 'Nuovo periodo ATR'}</button>`;
}

export function resources(settings, activeProjects = [], periodDraft = null) {
  const carryover = new Set(activeProjects.map(project => project.id));
  return `<section class="stage">
    ${heading('01 / Configurazione', 'Risorse di sviluppo', periodDraft ? 'Inserisci le disponibilità attuali del nuovo periodo ATR. Puoi cambiare anche la griglia.' : settings.resourcesReviewed ? 'Controlla il budget e le disponibilità residue.' : 'Valori di esempio. Adattali alla tua partita e premi Avanti per confermarli.')}
    <div class="panel">
      <h2>Budget e capacità</h2>
      <div class="field-grid">
        ${field('budget', 'Budget da investire', settings.budget, { suffix: 'M $', hint: 'Milioni di dollari da investire nei progetti.' })}
        ${field('slots', 'Slot di progettazione liberi', settings.slots, { suffix: 'slot', min: 0, max: Math.max(0, MAX_PROJECTS - activeProjects.length), step: 1, hint: 'Posti attualmente disponibili nel centro di progettazione.' })}
      </div>
      ${field('engineers', 'Ingegneri liberi', settings.engineers, { min: 0, max: freeEngineerLimit(activeProjects), step: 1, hint: 'Fino a 20 totali, da 1 a 6 per progetto. Indica solo quelli liberi.' })}
      <div class="divider"></div>
      <h2>Test aerodinamici (ATR)</h2>
      <div class="field-grid">
        ${field('cfdMauh', 'Ore MAU CFD', settings.cfdMauh, { suffix: 'MAUh', step: '0.1', hint: 'Ore di simulazione rimaste nel periodo ATR.' })}
        ${field('windHours', 'Galleria del vento', settings.windHours, { suffix: 'h', step: 1, hint: 'Ore di utilizzo rimaste nel periodo ATR.' })}
      </div>
      <div class="divider"></div>
      <div class="grid-choice"><div><h2>Auto in griglia</h2><p>Numero di auto presenti nel campionato.</p></div>
        <div class="segmented" role="group" aria-label="Auto in griglia">
          ${[20, 22].map(n => `<button data-grid="${n}" type="button" aria-pressed="${settings.gridSize === n}">${n} auto</button>`).join('')}
        </div>
      </div>
    </div>
    ${periodDraft ? `<details class="panel carryover-panel" ${carryover.size ? 'open' : ''}><summary>Progetti già in sviluppo (facoltativo) ${carryover.size ? '· ' + carryover.size + (carryover.size===1?' selezionato':' selezionati') : ''}</summary>
      <p class="helper-text">Se un progetto è ancora attivo nel gioco, selezionane il componente per escluderlo dal nuovo piano. Inserisci sopra gli slot già liberi e le risorse rimaste. La selezione evita duplicazioni e non scala altre risorse.</p>
      <div class="carryover-options">${COMPONENTS.map(component => `<label class="carryover-option"><input type="checkbox" data-carryover="${component.id}" ${carryover.has(component.id) ? 'checked' : carryover.size >= MAX_PROJECTS ? 'disabled' : ''}><span>${component.name}</span></label>`).join('')}</div>
    </details>` : activeProjects.length ? `<div class="panel active-panel"><div class="panel-heading"><h2>Progetti in sviluppo</h2><span class="panel-note">${activeProjects.length} ${activeProjects.length===1?'registrato':'registrati'}</span></div>
      <p class="helper-text">I progetti avviati nella sessione hanno già scalato le risorse. A fine progetto libera lo slot e gli ingegneri. Per i progetti del periodo precedente aggiorna a mano gli ingegneri liberi.</p>
      ${activeProjects.map(project => `<div class="active-row"><div><strong>${COMPONENTS.find(c => c.id === project.id)?.name}</strong><small>${project.origin === 'carryover' ? 'Già in sviluppo all’inizio del periodo' : (APPROACHES[project.approach]?.title ?? '—') + ' · ' + millions(project.cost)}</small></div>
        <button type="button" class="secondary-button" data-release="${project.id}">Libera slot</button></div>`).join('')}
    </div>` : ''}
    <button class="advanced-entry" type="button" data-advanced><span>Personalizzazione avanzata<small>${profileStatus(settings)}</small></span><b>›</b></button>
  </section>`;
}

function rankLevel(rank, grid) {
  if (!Number.isInteger(rank) || rank < 1 || rank > grid) return { text: '—', color: 'neutral', fraction: 0 };
  const deficit = (rank - 1) / (grid - 1);
  return {
    text: deficit < .25 ? 'Competitiva' : deficit < .6 ? 'Intermedia' : 'Da migliorare',
    color: deficit < .25 ? 'good' : deficit < .6 ? 'mid' : 'bad',
    fraction: 100 * (1 - deficit),
  };
}

export function rankRow(metric, i, settings) {
  const level = rankLevel(Number(settings.ranks[i]), settings.gridSize);
  return `<div class="rank-row" data-rank-row="${i}">
    <div class="rank-info">
      <label for="rank-${i}">${metric.name}</label>

      <span class="rank-description ${level.color}">${level.text}</span>
    </div>
    <div class="rank-control">

      <input id="rank-${i}" required data-rank="${i}" type="number" step="1" inputmode="numeric" min="1" max="${settings.gridSize}" value="${escape(settings.ranks[i])}">

    </div>
    <input type="range" data-slide="rank-${i}" aria-label="Posizione ${metric.name}" min="1" max="${settings.gridSize}" value="${escape(settings.ranks[i])}">
  </div>`;
}

export function updateRankRow(row, settings) {
  const i = Number(row.dataset.rankRow);
  const level = rankLevel(Number(settings.ranks[i]), settings.gridSize);
  row.querySelector('[data-slide]').value = settings.ranks[i] || 1;
  const text = row.querySelector('.rank-description');
  text.className = 'rank-description ' + level.color;
  text.textContent = level.text;
}

export function performance(settings) {
  return `<section class="stage">
    ${heading('02 / Prestazioni', 'Dove perde la vettura?', settings.ranksReviewed ? 'Aggiorna le posizioni cambiate nel riepilogo prestazioni.' : 'Verifica le posizioni di esempio nel riepilogo prestazioni e confermale con Avanti.')}
    <div class="panel rank-panel">
      <div class="panel-heading"><h2>Confronto con la griglia</h2><span class="panel-note">1ª = migliore</span></div>
      <div class="rank-grid">${METRICS.map((metric, i) => rankRow(metric, i, settings)).join('')}</div>
      <div class="inline-note"><span class="key-dot good"></span> Competitiva <span class="key-dot mid"></span> Intermedia <span class="key-dot bad"></span> Da migliorare</div>
    </div>
  </section>`;
}

export function durationCard(component, settings) {
  const position = Number(settings.durations[component.id]);
  const data = component.durationTable[position];
  return `<div class="duration-card" data-duration-card="${component.id}">
    <div class="duration-top"><label for="dur-${component.id}">${component.name}</label><output class="duration-number">${position}</output></div>
    <div class="duration-dial"><input id="dur-${component.id}" data-duration="${component.id}" type="range" min="0" max="10" step="1" value="${position}" aria-label="Durata ${component.name}" style="--range-progress:${position * 10}%">
    <span class="duration-marks" aria-hidden="true">${"<i></i>".repeat(11)}</span></div>
    <div class="duration-bottom"><strong>${num(data.km)} km</strong><span>+ ${num(data.weight, 1)} kg</span></div>
  </div>`;
}

export function updateDurationCard(card, component, position) {
  const data = component.durationTable[position];
  card.querySelector('.duration-number').textContent = position;
  card.querySelector('input').style.setProperty('--range-progress', position * 10 + '%');
  card.querySelector('.duration-bottom strong').textContent = num(data.km) + ' km';
  card.querySelector('.duration-bottom span').textContent = '+ ' + num(data.weight, 1) + ' kg';
}

export function strategy(settings, profile) {
  const max = Math.min(Number(settings.slots), Number(settings.engineers));
  return `<section class="stage">
    ${heading('03 / Strategia', 'Configura lo sviluppo', 'Scegli la durata dei componenti e il tuo obiettivo. Le priorità aerodinamiche verranno ottimizzate automaticamente.')}
    <div class="panel">
      <div class="panel-heading"><h2>Durata minima dei componenti</h2><button class="text-button" type="button" data-action="reset-durations">Ripristina</button></div>
      <div class="duration-grid">${profile.components.map(c => durationCard(c, settings)).join('')}</div>
    </div>
    <div class="panel strategy-panel">
      <h2>Obiettivo del piano</h2>
      <div class="strategy-grid">${Object.entries(STRATEGIES).map(([id, value]) => `<label class="strategy-option">
        <input type="radio" name="strategy" data-setting="strategy" value="${id}" ${settings.strategy === id ? 'checked' : ''}>
        <span><strong>${value.title}</strong><small>${value.description}</small></span><i aria-hidden="true"></i>
      </label>`).join('')}</div>
      ${settings.strategy === 'deadline' ? field('deadlineDays', 'Termine di progettazione', settings.deadlineDays, { suffix: 'giorni', min: 1, max: 365, step: 1, hint: 'Il piano combina approcci e ingegneri per rispettare il termine.' }) : ''}
      ${settings.strategy === 'growth' ? field('minimumIntense', 'Progetti intensivi minimi', settings.minimumIntense, { suffix: 'progetti', min: 1, max: 6, step: 1, hint: 'L’intensivo aumenta la competenza futura, con un costo di progettazione triplo.' }) : ''}
      <div class="divider"></div>
      <label class="field select-field" for="max-projects"><span class="field-label">Numero massimo di progetti</span>
        <select id="max-projects" data-setting="maxProjects">
          <option value="auto" ${settings.maxProjects === 'auto' ? 'selected' : ''}>Automatico — usa al meglio gli slot</option>
          ${Array.from({ length: Number.isInteger(max) && max > 0 ? Math.min(max, 6) : 0 }, (_, i) => i + 1).map(n =>
            `<option value="${n}" ${Math.min(Number(settings.maxProjects), max) === n ? 'selected' : ''}>Fino a ${n} ${n === 1 ? 'progetto' : 'progetti'}</option>`).join('')}
        </select>
      </label>
    </div>
  </section>`;
}

export function sideSummary(settings, step, engine, activeProjects = []) {
  const entered = value => value === '' || value == null ? NaN : Number(value);
  let budget;
  try { budget=budgetDollars(settings.budget); } catch { budget=NaN; }
  const cfd = entered(settings.cfdMauh);
  const wind = entered(settings.windHours);
  const slots = entered(settings.slots);
  let capacity = null;
  try { capacity = engine?.capacity(sessionInput({ settings, activeProjects })); } catch {}
  const weak = settings.ranks.map((rank, i) => ({ rank: Number(rank), name: METRICS[i].short }))
    .filter(x => x.rank >= 1 && x.rank <= settings.gridSize).sort((a, b) => b.rank - a.rank).slice(0, 3);
  return `<div class="summary-panel"><div class="sidebar-heading"><h2>Riepilogo</h2><span class="indicator"><i></i> ${Object.keys(settings.custom ?? {}).length ? 'Personalizzato' : 'Standard'}</span></div>
    <div class="sidebar-main"><span>Per i progetti</span><strong>${Number.isFinite(budget) && budget >= 0 ? millions(budget) : '—'}</strong></div>
    <div class="mini-stats">
      ${stats('CFD', Number.isFinite(cfd) && cfd >= 0 ? num(cfd, 1) + ' MAUh' : '—')}
      ${stats('Galleria', Number.isFinite(wind) && wind >= 0 ? num(wind) + ' h' : '—')}
      ${stats('Slot liberi', Number.isInteger(slots) && slots >= 0 ? String(slots) : '—')}
      ${stats('Ingegneri', escape(settings.engineers || '—'))}
      ${stats('Avviabili', capacity ? String(capacity.maxStartable) : '—')}
    </div>
    ${step >= 2 ? `<div class="summary-section"><h3>Priorità attuali</h3>${weak.map(x => `<div class="weak-row"><span>${x.name}</span><strong class="ordinal bad">${x.rank}ª</strong></div>`).join('')}</div>` : ''}
    ${step >= 3 ? `<div class="summary-section"><h3>Strategia</h3><strong>${STRATEGIES[settings.strategy]?.title ?? '—'}</strong></div>` : ''}
    <div class="summary-foot">Le posizioni della griglia determinano la priorità. I divari numerici reali dagli avversari dipendono dalla partita.</div>
  </div>`;
}

export function calculation(progress) {
  const total = 6;
  const completed = progress.ranked || 0;
  const fraction = progress.phase === 'rank' ? 0.08 + completed / total * .52 :
    progress.phase === 'plan' ? .63 + .27 * ((progress.counts ?? 0) / (progress.totalCounts || 1)) : .94;
  return `<section class="calculate-stage">
    <div class="solver-mark"><div class="spinner" aria-hidden="true"></div><span>F1</span></div>
    <span class="eyebrow">04 / Ottimizzazione</span>
    <h1>Ottimizzo la vettura</h1>
    <p>Il motore confronta le configurazioni e assegna le risorse ai progetti compatibili.</p>
    <div class="calculation-track" role="progressbar" aria-label="Fase del calcolo" aria-valuetext="${progress.phase === 'rank' ? completed + ' componenti su 6' : 'Ricerca del piano'}"><span style="width:${fraction * 100}%"></span></div>
    <div class="calculation-list">
      <div class="${progress.phase === 'rank' ? 'working' : 'finished'}"><span>${progress.phase === 'rank' ? '●' : '✓'}</span><strong>Configurazioni individuali</strong><small>${completed}/6</small></div>
      <div class="${progress.phase === 'plan' ? 'working' : progress.phase === 'done' ? 'finished' : ''}"><span>${progress.phase === 'done' ? '✓' : progress.phase === 'plan' ? '●' : '○'}</span><strong>Allocazione globale e alternative</strong><small>${progress.phase === 'rank' ? 'In attesa' : progress.totalCounts ? `${progress.counts}/${progress.totalCounts} piani` : 'Ricerca'}</small></div>
    </div>
    <button class="secondary-button" type="button" data-action="cancel">Interrompi calcolo</button>
  </section>`;
}

export function activeResult(result, key) {
  if (key?.startsWith('count-')) {
    return result.bundle.byCount?.entries.find(entry => entry.count === Number(key.slice(6))) || result.bundle.primary;
  }
  return key === 'primary' ? result.bundle.primary : result.bundle.alternatives.find(a => a.kind === key) || result.bundle.primary;
}

function countTiles(result, key, active) {
  const entries = result.bundle.byCount?.entries.filter(entry => entry.count > 0 && entry.plan) || [];
  if (entries.length < 2) return '';
  return `<div class="panel variants-panel count-panel"><div class="panel-heading"><h2>Quanti progetti vuoi avviare?</h2><span class="panel-note">Piani ottimizzati separatamente</span></div>
    <div class="variant-grid count-grid">${entries.map(entry => {
      const { count, plan, comparison } = entry;
      const id = 'count-' + count;
      const selected = key === id || (key === 'primary' && active.plan?.slots === count);
      const percent = comparison?.relativeEfficiency == null ? null : Math.round(comparison.relativeEfficiency * 100);
      return `<button type="button" class="variant ${selected ? 'selected' : ''}" data-plan="${id}" aria-pressed="${selected}">
        <span class="variant-title">${count} ${count === 1 ? 'progetto' : 'progetti'}${count === result.bundle.primary.plan?.slots ? (count===1?' · consigliato':' · consigliati') : ''}</span>
        <span class="variant-price">${millions(plan.cost)}</span>
        <span class="variant-meta">${entry.status === 'optimal' ? 'Ottimo verificato' : 'Soluzione ammissibile'}${comparison?.dominated ? ' · meno conveniente' : ''}</span>
        ${percent == null ? '' : `<span class="variant-index"><span style="width:${Math.max(0, Math.min(100, percent))}%"></span><small>${percent}% del miglior indice</small></span>`}
      </button>`;
    }).join('')}</div>
    <details class="count-comparison individual-ranking"><summary>Confronta benefici e costi aggiuntivi</summary>
      <p class="helper-text">Confronto con il miglior piano del numero precedente. I componenti e le ore ATR possono cambiare tra un piano e l’altro.</p>
      ${entries.map(entry => {
        const change = entry.comparison;
        return `<div class="count-comparison-row"><strong>${entry.count} ${entry.count === 1 ? 'progetto' : 'progetti'}</strong>
          <span>${entry.plan.projects.map(project => escape(project.name)).join(' · ')}</span>
          ${change?.previousCount != null ? `<span>Rispetto a ${change.previousCount}: ${signed(change.extraScore, 3)} indice · ${signed(change.extraCost / 1e6)} M $</span>` : ''}
          ${change?.gainPerMillion != null ? `<span>Indice/M $ aggiuntivo: ${num(change.gainPerMillion, 3)}</span>` : ''}
        </div>`;
      }).join('')}
    </details>
    <p class="helper-text">Seleziona un piano per visualizzare i componenti e tutti gli slider consigliati.</p>
  </div>`;
}

function performanceRow(metric, i, plan, primaryInput, profile) {
  const rank = primaryInput.ranks[i];
  const delta = plan.displayDelta[metric.index];
  const magnitude = Math.min(1, Math.abs(delta) / profile.scales[i]);
  return `<div class="effect-row">
    <div class="effect-name"><span>${metric.name}</span><small>${rank}ª attuale</small></div>
    <div class="effect-track" aria-hidden="true"><div class="effect-zero"></div><i class="effect-value ${delta >= 0 ? 'positive' : 'negative'}" style="width:${magnitude * 50}%;"></i></div>
    <strong class="${delta > 0 ? 'good' : delta < 0 ? 'bad' : 'neutral'}">${signed(delta, metric.digits)} <small>${metric.unit}</small></strong>
  </div>`;
}

function planTiles(result, key) {
  const entries = [{ kind: 'primary', ...result.bundle.primary }, ...result.bundle.alternatives].filter(item => item.plan);
  const mainScore = result.bundle.primary.objectiveScore;
  if (entries.length < 2) return '';
  return `<div class="panel variants-panel"><div class="panel-heading"><h2>Confronta le strategie</h2><span class="panel-note">Stesse risorse disponibili</span></div>
    <div class="variant-grid">${entries.map(item => {
      const meta = PLANS[item.kind] || PLANS.primary;
      const ratio = mainScore > 0 ? Math.round((item.objectiveScore / mainScore) * 100) : null;
      return `<button type="button" data-plan="${item.kind}" class="variant ${key === item.kind ? 'selected' : ''}" aria-pressed="${key === item.kind}">
        <span class="variant-title">${meta.title}</span>
        <span class="variant-price">${millions(item.plan.cost)}</span>
        <span class="variant-meta">${item.plan.slots} ${item.plan.slots===1?'progetto':'progetti'} · ${item.plan.days} g</span>
        ${item.plan.advance ? `<span class="variant-meta">${item.plan.engineersUsed} ingegneri (+${item.plan.advance.extra})</span>` : ''}
        ${ratio != null ? `<span class="variant-index"><span style="width:${Math.max(0, Math.min(100, ratio))}%"></span><small>${ratio}% efficacia</small></span>` : ''}
      </button>`;
    }).join('')}</div>
    <p class="helper-text">${PLANS[key]?.description || PLANS.primary.description} L’indice confronta l’efficacia con il piano principale, secondo il modello.</p>
  </div>`;
}

function atrPanel(plan, input, profile, pending) {
  const projects = plan.impactOrder.map(item => plan.projects.find(p => p.id === item.id));
  const cfd = plan.cfd + plan.remaining.cfd;
  const wind = plan.wind + plan.remaining.wind;
  const funded = projects.filter(p => p.cfd || p.wind);
  const label = !funded.length ? 'Nessuna ora assegnata' : funded.length === 1
    ? 'Un solo destinatario · ' + funded[0].name
    : 'Ore distribuite su ' + funded.length + ' componenti';
  function meter(value, total, kind) {
    const width = total ? 100 * value / total : 0;
    return `<div class="atr-meter ${kind}"><strong>${kind === 'cfd' ? num(value / 10, 1) : value}</strong>
      <span aria-hidden="true"><i style="width:${width}%"></i></span></div>`;
  }
  let comparison = '';
  if (funded.length) {
    const score = configs => scorePlan(profile, evaluatePlan(profile, configs).vehicleDelta, input.ranks, input.gridSize);
    const base = score(projects.map(p => ({ ...p, cfd: 0, wind: 0 })));
    const actual = score(projects);
    const gains = METRICS.map((metric, i) => ({
      name: metric.short, rank: input.ranks[i], gain: actual.byMetric[i] - base.byMetric[i],
    })).filter(m => m.gain > 1e-8).sort((a,b) => b.gain - a.gain);
    const share = (total, i) => Math.floor(total / projects.length) + Number(i < total % projects.length);
    const equal = score(projects.map((p,i) => ({ ...p, cfd: share(plan.cfd,i), wind: share(plan.wind,i) })));
    comparison = `${gains.length ? `<p class="helper-text">Benefici principali secondo il modello · ${gains.slice(0,2).map(m => m.name + ' (' + m.rank + 'ª in griglia)').join(' e ')}</p>` : ''}
      <details class="individual-ranking"><summary>Quanto incidono le ore?</summary>
        <p class="helper-text">Guadagno di indice rispetto agli stessi pezzi e slider con zero ore. Le posizioni peggiori pesano di più.</p>
        <div class="atr-row"><span>Piano selezionato</span><strong>${signed(actual.score-base.score,4)}</strong></div>
        ${projects.length > 1 ? `<div class="atr-row"><span>Quote uniformi</span><strong>${signed(equal.score-base.score,4)}</strong></div>
        <p class="helper-text">Stesse ore divise fra i progetti. Gli scatti residui seguono l’ordine di contributo.</p>` : ''}
      </details>`;
  }
  return `<section class="panel atr-panel" data-result-pane="atr">
    <h2>Distribuzione ATR</h2>
    <p class="atr-label">${pending ? 'Selezione modificata · dati dell’ultimo calcolo' : label}</p>
    <div class="atr-row atr-heading"><span>Componente</span><span>CFD · MAUh</span><span>Galleria · h</span></div>
    ${projects.map(p => `<div class="atr-row" data-atr="${p.id}"><span>${p.name}</span>${meter(p.cfd,cfd,'cfd')}${meter(p.wind,wind,'wind')}</div>`).join('')}
    <div class="atr-row atr-total"><span>Assegnate</span><strong>${num(plan.cfd / 10,1)}</strong><strong>${plan.wind}</strong></div>
    <div class="atr-row"><span>Residue</span><strong>${num(plan.remaining.cfd / 10,1)}</strong><strong>${plan.remaining.wind}</strong></div>
    ${comparison}
  </section>`;
}

function projectDetails(project) {
  return `<div class="project-meta"><div><span>Approccio</span><strong>${APPROACHES[project.approach]?.title || '—'}</strong></div>
    <div><span>CFD</span><strong>${num(project.cfdMauh, 1)} MAUh</strong></div>
    <div><span>Galleria</span><strong>${project.wind} h</strong></div>
    <div><span>Vita minima</span><strong>${num(project.lifespanKm)} km</strong></div></div>
    <p class="helper-text estimate-note">Le variazioni sono stime. Per adattarle alla tua partita, inserisci i tuoi dati nella fase 1, in Personalizzazione avanzata.</p>
    <div class="project-priorities">${project.attributes.map((attribute, i) => `<div class="priority-row"><span>${ATTRIBUTES[attribute.key]}</span><div class="priority-track"><span style="width:${project.positions[i] * 10}%"></span></div><strong>${project.positions[i]}</strong><span class="priority-delta ${attribute.delta > 0 ? 'good' : attribute.delta < 0 ? 'bad' : ''}">${signed(attribute.delta)} ${['L','I','H'].includes(attribute.key) ? 'kN' : 'p.p.'}</span></div>`).join('')}
      <div class="priority-row duration-priority"><span>Durata</span><div class="priority-track"><span style="width:${project.duration * 10}%"></span></div><strong>${project.duration}</strong><span class="priority-delta">${num(project.lifespanKm)} km</span></div>
    </div>
    <button class="secondary-button copy-button" type="button" data-copy="${project.id}">Copia impostazioni</button>`;
}

export function componentList(result, active, selectedIds, activeProjects = []) {
  const selected = new Set(selectedIds);
  const activeIds = new Set(active.plan?.projects.map(p => p.id) ?? []);
  const pending = activeIds.size !== selected.size || [...selected].some(id => !activeIds.has(id));
  const impacts = active.plan?.impactOrder ?? [];
  const ordered = [
    ...impacts.map(impact => result.ranking.find(item => item.id === impact.id)).filter(Boolean),
    ...result.ranking.filter(item => !activeIds.has(item.id)),
  ];
  return `<div class="panel component-panel"><div class="panel-heading"><h2>Progetti e impostazioni</h2><span class="panel-note">${selected.size}/6 ${selected.size===1?'selezionato':'selezionati'}</span></div>
    <p class="helper-text">Ordine per contributo al piano. Slider da 0 a 10, con 5 al centro. La durata è l’ultimo valore.</p>
    <div class="component-list">${ordered.map((item, i) => {
      const planned = active.plan?.projects.find(p => p.id === item.id);
      const project = planned || item.plan?.projects[0];
      const selectedNow = selected.has(item.id);
      const ongoing = activeProjects.find(project => project.id === item.id);
      const impact = active.plan?.impactOrder?.find(p => p.id === item.id);
      return `<article class="component-card ${planned ? 'included' : ''}">
        <div class="component-head">
          <div class="component-position" title="${planned ? 'Posizione nel piano' : 'Posizione individuale'}">${planned ? String(i + 1).padStart(2, '0') : '—'}</div>
          <div class="component-name"><h3>${escape(item.name)}</h3><span>${ongoing?.origin === 'carryover' ? 'Già in sviluppo nel nuovo periodo' : (ongoing ? 'In sviluppo' : planned ? 'Nel piano' : 'Progetto individuale') + ' · ' + (project ? millions(ongoing?.cost ?? project.cost) : '—')}${planned && (planned.cfd || planned.wind) ? ` · ${num(planned.cfdMauh, 1)} CFD / ${planned.wind} h` : ''}</span></div>
          <div class="component-score"><small>${ongoing ? 'Attivo' : impact ? 'Contributo' : 'Indice individuale'}</small><strong>${ongoing ? '—' : num(impact?.marginalScore ?? item.objectiveScore ?? 0, 2)}</strong></div>
          <label class="check-select" title="${ongoing ? 'Progetto già in sviluppo' : selectedNow ? 'Escludi' : 'Includi'} ${escape(item.name)}"><input type="checkbox" data-select-project="${item.id}" ${selectedNow ? 'checked' : ''} ${ongoing ? 'disabled' : ''}><span aria-hidden="true"></span><span class="sr-only">Seleziona ${escape(item.name)}</span></label>
        </div>
        ${planned ? `<div class="setup-strip"><b>${APPROACHES[planned.approach].title} · ${planned.engineers ?? 1} ${planned.engineers === 1 ? 'ingegnere' : 'ingegneri'} · ${planned.days} g</b><div aria-label="Slider in ordine di gioco">${planned.positions.map((v,j) => `<span title="${ATTRIBUTES[planned.attributes[j].key]}">${v}</span>`).join('')}<span title="Durata">${planned.duration}</span></div></div>` : ''}
        ${project && !ongoing ? `<details class="component-detail"><summary>Impostazioni del progetto <span>${project.days} giorni</span></summary>${projectDetails(project)}</details>` : ''}
      </article>`;
    }).join('')}</div>
    <details class="individual-ranking"><summary>Classifica individuale senza ATR</summary><ol>${result.ranking.map(item => `<li>${escape(item.name)} <strong>${num(item.objectiveScore, 3)}</strong></li>`).join('')}</ol></details>
    <div class="selection-actions"><span class="selection-note ${pending ? 'highlight' : ''}">${pending ? 'Selezione modificata. Ricalcola per applicarla.' : 'Modifica i componenti per confrontare un piano personalizzato.'}</span>
      <button type="button" class="secondary-button" data-action="restore-plan">Raccomandazione</button>
      <button type="button" class="primary-button" data-action="recalculate" ${!pending ? 'disabled' : ''}>Ricalcola selezione</button>
    </div>
    ${!pending && active.plan?.projects.length ? `<div class="registration"><p>Quando avvii questi progetti nel gioco, puoi registrare l’avvio per aggiornare le risorse e gli slot liberi.</p>
      <button type="button" class="secondary-button" data-action="register-plan">${active.plan.projects.length===1?'Registra 1 progetto avviato':'Registra '+active.plan.projects.length+' progetti avviati'}</button></div>` : ''}
  </div>`;
}

function timelinePanel(plan, input, profile, engineers) {
  const base = planTimeline(profile, plan, input);
  const timeline = engineers == null ? base : planTimeline(profile, plan, input, { engineersAvailable: engineers });
  const names = ids => ids.map(id => escape(plan.projects.find(p => p.id === id)?.name)).join(' · ');
  const metricNames = new Map([...METRICS.map(metric => [metric.index, metric]), [1, { name: 'Accelerazione', unit: 'G', digits: 3 }], [9, { name: 'Peso extra', unit: 'kg', digits: 1 }]]);
  const lossText = loss => {
    const metric = metricNames.get(loss.index);
    return metric ? `${metric.name} ${signed(loss.value, metric.digits)} ${metric.unit}` : '';
  };
  function eventRows(path) {
    return path.events.map(event => `<div class="timeline-event">
      <div class="timeline-day">Giorno <strong>${event.day}</strong></div>
      <div class="timeline-event-body">
        <p><small>Progettazione terminata</small> ${names(event.newlyAvailable)}</p>
        <p><small>Da installare quando prodotti</small> ${event.install.length ? names(event.install) : 'Attendi i prossimi pezzi'}</p>
        ${event.waiting.length ? `<p><small>Da tenere in attesa</small> ${names(event.waiting)}</p>` : ''}
        <p><small>Efficacia stimata</small> ${num(event.score, 3)}</p>
        ${event.temporaryLosses.length ? `<p class="timeline-loss"><small>Perdite compensate almeno in parte più avanti</small> ${event.temporaryLosses.map(lossText).join(' · ')}</p>` : ''}
        ${event.losses.some(loss => !event.temporaryLosses.some(temporary => temporary.index === loss.index)) ?
          `<p class="timeline-loss"><small>Altri peggioramenti rispetto a oggi</small> ${event.losses.filter(loss => !event.temporaryLosses.some(temporary => temporary.index === loss.index)).map(lossText).join(' · ')}</p>` : ''}
        <details class="timeline-metrics"><summary>Prestazioni intermedie</summary>
          ${event.displayDelta.map((value, index) => {
            const metric = metricNames.get(index);
            return `<div><span>${metric.name}</span><strong class="${value === 0 ? 'neutral' : (index === 9 ? value < 0 : value > 0) ? 'good' : 'bad'}">${signed(value, metric.digits)} ${metric.unit}</strong></div>`;
          }).join('')}
        </details>
      </div>
    </div>`).join('');
  }
  const controls = `<label class="field select-field timeline-engineers"><span class="field-label">Simula un altro organico solo nel calendario</span>
    <select data-schedule-engineers><option value="reference" ${engineers == null ? 'selected' : ''}>Piano calcolato (${plan.engineersUsed ?? plan.slots} ${(plan.engineersUsed ?? plan.slots)===1?'ingegnere':'ingegneri'})</option>
      ${Array.from({ length: MAX_ENGINEERS + 1 }, (_, n) => `<option value="${n}" ${engineers === n ? 'selected' : ''}>${n} ${n===1?'ingegnere disponibile':'ingegneri disponibili'}</option>`).join('')}
    </select></label>`;
  return `<section class="panel timeline-panel" data-result-pane="timeline">
    <div class="panel-heading"><h2>Calendario di sviluppo</h2><span class="panel-note">Stime dal giorno di avvio</span></div>
    ${controls}
    ${plan.advance && engineers == null ? `<p class="helper-text"><strong>Beneficio anticipato</strong><br>${plan.advance.changes.map(c=>escape(c.name)+' · '+c.from+' → '+c.to+' giorni').join('<br>')}</p>` : ''}
    <p class="helper-text">Partenza contemporanea. Le date indicano la fine della progettazione; produzione e disponibilità dei pezzi possono aggiungere giorni. Più ingegneri riducono la crescita della competenza. Il confronto accelera il piano selezionato mantenendo costi, approcci e slider.</p>
    ${timeline.status === 'infeasible' ? `<p class="timeline-loss" role="status">${escape(timeline.reason)}. Aumenta gli ingegneri o scegli meno progetti.</p>` : `
      <div class="timeline-summary">${stats('Progettazione conclusa', timeline.designDays + ' giorni', base.designDays === timeline.designDays ? 'Come nel piano' : signed(timeline.designDays - base.designDays, 0) + ' giorni sul piano')}
        ${stats('Ingegneri assegnati', String(timeline.engineersUsed), plan.advance && engineers == null ? 'Beneficio anticipato' : 'Minimo per questa scadenza')}</div>
      <div class="timeline-crew">${timeline.schedule.map(project => `<div><strong>${escape(project.name)}</strong><span>${APPROACHES[project.approach].title} · ${project.engineers} ${project.engineers === 1 ? 'ingegnere' : 'ingegneri'} · ${project.days} g</span></div>`).join('')}</div>
      <h3>Installazione consigliata</h3><p class="helper-text">Massimizza l’efficacia stimata durante l’attesa del piano completo.</p>
      ${eventRows(timeline.recommended)}
      <details class="timeline-alternative"><summary>Alternativa prudente · evita i peggioramenti temporanei</summary>
        <p class="helper-text">Mantiene le prestazioni almeno al livello iniziale o al livello finale previsto, se peggiore.</p>${eventRows(timeline.protected)}</details>
      <details class="timeline-alternative"><summary>Confronto · installazione immediata di ogni pezzo</summary>
        ${eventRows(timeline.immediate)}</details>
      ${engineers != null ? '<p class="helper-text">Per applicare questo organico aggiorna gli ingegneri nelle Risorse e ricalcola.</p>' : ''}
    `}
  </section>`;
}

export function results(result, key, selection, profile, view = 'components', activeProjects = [], scheduleEngineers = null) {
  const active = activeResult(result, key);
  const plan = active.plan;
  if (!plan) return `<section class="stage results-stage">
    ${heading('05 / Piano', 'Nessun piano compatibile', active.reason || 'Modifica le risorse o la strategia e riprova.')}
    ${componentList(result, active, selection, activeProjects)}
  </section>`;
  const certified = active.status === 'optimal';
  const counts = countTiles(result, key, active);
  const hasVariants = Boolean(counts) || [{ kind: 'primary', ...result.bundle.primary }, ...result.bundle.alternatives].filter(item => item.plan).length > 1;
  const currentView = (view === 'strategies' && !hasVariants) || (['timeline','atr'].includes(view) && !plan.slots) ? 'components' : view;
  return `<section class="stage results-stage" data-result-view="${currentView}">
    ${heading('05 / Risultati', 'Il tuo piano di sviluppo', 'Apri un componente per vedere i nomi degli slider e copiare le impostazioni.')}
    <div class="result-banner">
      <div class="result-main">
        <span class="result-type"><span class="reference-dot"></span>${key.startsWith('count-') ? 'Miglior piano per numero di progetti' : PLANS[key]?.title || PLANS.primary.title}</span>
        <h2>${plan.slots ? `${plan.slots} ${plan.slots === 1 ? 'progetto' : 'progetti'} ${plan.slots === 1 ? 'consigliato' : 'consigliati'}` : result.input.engineers === 0 ? 'Nessun ingegnere libero' : 'Nessun progetto consigliato'}</h2>
        <span class="result-status">${profile.custom ? 'Profilo personalizzato · ' : ''}${certified ? '✓ Ottimo del modello verificato' : 'Soluzione ammissibile'} · ${Math.round(active.elapsedMs || 0)} ms · ${plan.slots}/${result.input.slots} slot</span>
      </div>
      <div class="result-totals">
        ${stats('Budget utilizzato', millions(plan.cost), millions(plan.remaining.budget) + ' residui')}
        ${stats('CFD assegnato', num(plan.cfd / 10, 1) + ' MAUh', num(plan.remaining.cfd / 10, 1) + ' rimaste')}
        ${stats('Galleria assegnata', plan.wind + ' h', plan.remaining.wind + ' h rimaste')}
        ${stats('Completamento', plan.slots ? plan.days + ' giorni' : '—', result.input.engineers===1 ? 'Ingegneri · '+(plan.engineersUsed ?? plan.slots)+'/1' : (plan.engineersUsed ?? plan.slots) + ' di ' + result.input.engineers + ' ingegneri')}
      </div>
    </div>

    <nav class="result-tabs" aria-label="Dettagli del piano">
      ${[
        { id: 'components', name: 'Pezzi' },
        ...(plan.slots ? [{ id: 'atr', name: 'ATR' }] : []),
        ...(hasVariants ? [{ id: 'strategies', name: 'Strategie' }] : []),
        { id: 'impact', name: 'Impatto' },

        ...(plan.slots ? [{ id: 'timeline', name: 'Tempi' }] : []),
      ].map(tab => `<button data-result-view="${tab.id}" aria-pressed="${currentView === tab.id}" type="button">${tab.name}</button>`).join('')}
    </nav>

    <div class="result-columns">
      <div class="result-rank" data-result-pane="components">${componentList(result, active, selection, activeProjects)}</div>
      <div class="result-analysis">
      ${plan.slots ? atrPanel(plan, result.input, profile, selection.length !== plan.slots || plan.projects.some(p => !selection.includes(p.id))) : ''}
      <div class="panel effects-panel" data-result-pane="impact"><div class="panel-heading"><h2>Impatto sulla vettura</h2><span class="panel-note">Variazione stimata</span></div>
        <div class="effects-list">${METRICS.map((metric, i) => performanceRow(metric, i, plan, result.input, profile)).join('')}</div>
        <div class="extra-metrics">${stats('Accelerazione', signed(plan.displayDelta[1], 3) + ' G')}${stats('Peso totale extra', signed(plan.displayDelta[9], 1) + ' kg')}</div>
        <p class="helper-text">Barre normalizzate per attributo. Stime del profilo standard. Le posizioni finali dipendono dal divario reale con gli avversari.</p>
      </div>

    </div>
    </div>
    ${hasVariants ? `<div class="strategy-results" data-result-pane="strategies">${counts}${planTiles(result, key)}</div>` : ''}
    ${plan.slots ? timelinePanel(plan, result.input, profile, scheduleEngineers) : ''}
  </section>`;
}
