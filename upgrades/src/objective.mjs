import { RANKED_METRIC_INDICES } from './profile.mjs';
import { integer } from './simulator.mjs';

export const OBJECTIVE_VERSION = 'concave-piecewise-linear-v1';
export function rankWeights(ranks, gridSize) {
  integer(gridSize, 'Auto in griglia', 20, 22);
  if (![20, 22].includes(gridSize)) throw new RangeError('Griglia 20 o 22 auto');
  if (!Array.isArray(ranks) || ranks.length !== RANKED_METRIC_INDICES.length) {
    throw new RangeError('Servono otto posizioni in griglia');
  }
  return Array.from(ranks, rank => {
    const g = (integer(rank, 'Posizione', 1, gridSize) - 1) / (gridSize - 1);
    return { gain: 0.15 + 0.85 * g, loss: 1 + 0.5 * (1 - g) };
  });
}

// The minimum of supporting lines defines one exact, concave, piecewise-linear
// objective. It approximates log(1+z) on the positive side and extends the final
// segment for gains beyond the last node. Negative gains have a higher slope.
export function metricLines(profile, weight, index) {
  const lines = [
    { slope: weight.loss, intercept: 0 },
    ...profile.utilitySegments.map(segment => ({
      slope: segment.slope * weight.gain,
      intercept: segment.intercept * weight.gain,
    })),
  ];
  const gap = profile.custom?.['gap'+index];
  if (gap != null) {
    const target = gap / profile.scales[index];
    const utility = Math.min(...lines.map(line => line.slope*target + line.intercept));
    // Keep a small positive incentive after reaching the chosen target.
    const slope = lines.at(-1).slope * .25;
    lines.push({ slope, intercept: utility - slope*target });
  }
  return lines;
}

export function scorePlan(profile, delta, ranks, gridSize) {
  const weights = rankWeights(ranks, gridSize);
  const byMetric = profile.rankedMetricIndices.map((metric, i) => {
    const normalized = delta[metric] / profile.scales[i];
    return Math.min(...metricLines(profile, weights[i], i).map(line =>
      line.slope * normalized + line.intercept));
  });
  return { score: byMetric.reduce((a, b) => a + b, 0), byMetric };
}
