/**
 * F1 Manager 2024 Setup Calculator
 * Algoritmo avanzato a segmenti disgiunti (IntervalSet), prerel09:
 * - Esclusione rigorosa del campo Great per feedback Good
 * - Esclusione rigorosa del campo Optimal per feedback Great
 * - Rendering dinamico a segmenti multipli e zone escluse
 * - Selezione basata su centri di segmento e ottimizzazione box
 * - Selezione del prossimo setup con criterio d'informazione della prerel04,
 *   shortlist diversificata e potatura anticipata senza perdere candidati migliori
 * - Supporto completo Undo e compatibilita' locale/web
 */

// --- Etichette per gli slider primari ---
const SLIDER_LABELS = {
    A: ["0.0", "0.5", "1.0", "1.5", "2.0", "2.5", "3.0", "3.5", "4.0", "4.5", "5.0", "5.5", "6.0", "6.5", "7.0", "7.5", "8.0", "8.5", "9.0", "9.5", "10.0"],
    B: ["9.0", "9.5", "10.0", "10.5", "11.0", "11.5", "12.0", "12.5", "13.0", "13.5", "14.0", "14.5", "15.0", "15.5", "16.0"],
    C: ["9:1", "8:2", "7:3", "6:4", "5:5", "4:6", "3:7", "2:8", "1:9"],
    D: ["-2.70°", "-2.75°", "-2.80°", "-2.85°", "-2.90°", "-2.95°", "-3.00°", "-3.05°", "-3.10°", "-3.15°", "-3.20°", "-3.25°", "-3.30°", "-3.35°", "-3.40°", "-3.45°", "-3.50°"],
    E: ["0.00°", "0.05°", "0.10°", "0.15°", "0.20°", "0.25°", "0.30°", "0.35°", "0.40°", "0.45°", "0.50°", "0.55°", "0.60°", "0.65°", "0.70°", "0.75°", "0.80°", "0.85°", "0.90°", "0.95°", "1.00°"]
};

// --- Costanti di tolleranza di F1 Manager 2024 ---
const TUNING = {
    o: 0.006964, // Optimal (semi-ampiezza)
    g: 0.04,     // Great
    d: 0.10,     // Good
    plus: 0.10,  // Bad + (target >= test + 0.10)
    minus: 0.10  // Bad - (target <= test - 0.10)
};

// --- Classe IntervalSet: Rappresenta e manipola unioni finite di intervalli disgiunti ---
class IntervalSet {
    constructor(intervals = [[0, 1]]) {
        this.intervals = this.clean(intervals);
    }

    clean(raw) {
        const valid = [];
        for (const [start, end] of raw) {
            const s = Math.max(0, start);
            const e = Math.min(1, end);
            if (s <= e) {
                valid.push([s, e]);
            }
        }
        if (valid.length === 0) return [];
        valid.sort((a, b) => a[0] - b[0]);

        const merged = [valid[0]];
        for (let i = 1; i < valid.length; i++) {
            const last = merged[merged.length - 1];
            const curr = valid[i];
            if (curr[0] <= last[1] + 1e-7) {
                last[1] = Math.max(last[1], curr[1]);
            } else {
                merged.push(curr);
            }
        }
        return merged;
    }

    intersect(other) {
        const res = [];
        for (const [a1, a2] of this.intervals) {
            for (const [b1, b2] of other.intervals) {
                const s = Math.max(a1, b1);
                const e = Math.min(a2, b2);
                if (s <= e) {
                    res.push([s, e]);
                }
            }
        }
        return new IntervalSet(res);
    }

    contains(val, eps = 1e-6) {
        for (let i = 0; i < this.intervals.length; i++) {
            const [s, e] = this.intervals[i];
            if (val >= s - eps && val <= e + eps) return true;
        }
        return false;
    }

    isEmpty() {
        return this.intervals.length === 0;
    }

    clone() {
        return new IntervalSet(this.intervals.map(p => [...p]));
    }

    /**
     * Genera il vincolo ammissibile in base al feedback del pilota.
     * - 'o': [val - TUNING.o, val + TUNING.o]
     * - 'g': [val - TUNING.g, val - TUNING.o] U [val + TUNING.o, val + TUNING.g] (esclude Optimal)
     * - 'd': [val - TUNING.d, val - TUNING.g] U [val + TUNING.g, val + TUNING.d] (esclude Great e Optimal)
     * - 'p': [val + TUNING.plus, 1.0]
     * - 'm': [0.0, val - TUNING.minus]
     * - 'u': [0.0, 1.0]
     */
    static fromFeedback(val, fb) {
        if (fb === 'o') {
            return new IntervalSet([
                [val - TUNING.o, val + TUNING.o]
            ]);
        }
        if (fb === 'g') {
            return new IntervalSet([
                [val - TUNING.g, val - TUNING.o],
                [val + TUNING.o, val + TUNING.g]
            ]);
        }
        if (fb === 'd') {
            return new IntervalSet([
                [val - TUNING.d, val - TUNING.g],
                [val + TUNING.g, val + TUNING.d]
            ]);
        }
        if (fb === 'p') {
            return new IntervalSet([
                [val + TUNING.plus, 1.0]
            ]);
        }
        if (fb === 'm') {
            return new IntervalSet([
                [0.0, val - TUNING.minus]
            ]);
        }
        return new IntervalSet([[0, 1]]);
    }
}

// --- Calcolo delle 5 variabili secondarie dell'auto ---
function calcola_secondarie(A, B, C, D, E) {
    const a = 0.5 + A * 0.02 - B / 35 - C / 80 + D / 160;
    const b = 0.45 - A * 0.01 + B / 70 + C * 3 / 160 - D / 64 + E * 0.01;
    const c = 0.2 + A * 3 / 200 + B / 56 - C * 3 / 160 + D / 64 - E / 400;
    const d = 0.25 - A * 3 / 400 + B / 56 + C / 16 - D / 160;
    const e = 1.0 - A / 200 - B * 9 / 140;
    return [a, b, c, d, e];
}

// --- Spazio globale combinazioni in memoria contigua (TypedArray) ---
const TOTAL_COMBINATIONS = 21 * 15 * 9 * 17 * 21; // 1,012,095 combinazioni

const PRIMARY_A = new Uint8Array(TOTAL_COMBINATIONS);
const PRIMARY_B = new Uint8Array(TOTAL_COMBINATIONS);
const PRIMARY_C = new Uint8Array(TOTAL_COMBINATIONS);
const PRIMARY_D = new Uint8Array(TOTAL_COMBINATIONS);
const PRIMARY_E = new Uint8Array(TOTAL_COMBINATIONS);

const SEC_A = new Float32Array(TOTAL_COMBINATIONS);
const SEC_B = new Float32Array(TOTAL_COMBINATIONS);
const SEC_C = new Float32Array(TOTAL_COMBINATIONS);
const SEC_D = new Float32Array(TOTAL_COMBINATIONS);
const SEC_E = new Float32Array(TOTAL_COMBINATIONS);

function initCombinationsDB() {
    let idx = 0;
    for (let A = 0; A <= 20; A++) {
        for (let B = 0; B <= 14; B++) {
            for (let C = 0; C <= 8; C++) {
                for (let D = 0; D <= 16; D++) {
                    for (let E = 0; E <= 20; E++) {
                        PRIMARY_A[idx] = A;
                        PRIMARY_B[idx] = B;
                        PRIMARY_C[idx] = C;
                        PRIMARY_D[idx] = D;
                        PRIMARY_E[idx] = E;

                        const [a, b, c, d, e] = calcola_secondarie(A, B, C, D, E);
                        SEC_A[idx] = a;
                        SEC_B[idx] = b;
                        SEC_C[idx] = c;
                        SEC_D[idx] = d;
                        SEC_E[idx] = e;

                        idx++;
                    }
                }
            }
        }
    }
}
initCombinationsDB();

// --- Helper per il lookahead a 2 stinti ---
// Codice feedback per una singola dimensione, dato diff = target - test:
// 0 = Optimal, 1 = Great, 2 = Good, 3 = Bad + (target >= test + 0.10), 4 = Bad -
function fbCode(diff) {
    const a = Math.abs(diff);
    if (a <= TUNING.o) return 0;
    if (a <= TUNING.g) return 1;
    if (a <= TUNING.d) return 2;
    return diff >= TUNING.plus ? 3 : 4;
}

// Chiave del feedback completo (5 dimensioni, base 5 => 3125 esiti possibili)
function feedbackKey(testId, targetId) {
    return fbCode(SEC_A[targetId] - SEC_A[testId]) +
        fbCode(SEC_B[targetId] - SEC_B[testId]) * 5 +
        fbCode(SEC_C[targetId] - SEC_C[testId]) * 25 +
        fbCode(SEC_D[targetId] - SEC_D[testId]) * 125 +
        fbCode(SEC_E[targetId] - SEC_E[testId]) * 625;
}

const FB_KEYS = 3125;
const FB_COUNTS = new Uint16Array(FB_KEYS);
const FB_TOUCHED = [];
const OPENING_CACHE_10A = new Map();

/**
 * Dato l'insieme di target ancora possibili dopo il primo feedback ("members"),
 * trova il miglior secondo setup C2: quello che minimizza la dimensione del
 * bucket piu' grande dopo il secondo feedback (caso peggiore), con la somma dei
 * quadrati come spareggio (dimensione attesa).
 * I candidati C2 sono presi tra i membri stessi del bucket (centrali + distribuiti).
 */
function bestSecondMove(members, maxCand) {
    const n = members.length;
    if (n === 1) return { worst: 1, sumSq: 1 };

    // Selezione dei candidati C2
    let cands;
    if (n <= maxCand) {
        cands = members;
    } else {
        let mA = 0, mB = 0, mC = 0, mD = 0, mE = 0;
        for (let i = 0; i < n; i++) {
            const id = members[i];
            mA += SEC_A[id]; mB += SEC_B[id]; mC += SEC_C[id]; mD += SEC_D[id]; mE += SEC_E[id];
        }
        mA /= n; mB /= n; mC /= n; mD /= n; mE /= n;

        const scored = new Array(n);
        for (let i = 0; i < n; i++) {
            const id = members[i];
            const dA = SEC_A[id] - mA, dB = SEC_B[id] - mB, dC = SEC_C[id] - mC,
                dD = SEC_D[id] - mD, dE = SEC_E[id] - mE;
            scored[i] = { id, d: dA * dA + dB * dB + dC * dC + dD * dD + dE * dE };
        }
        scored.sort((x, y) => x.d - y.d);

        const nearCount = maxCand >> 1;
        cands = [];
        for (let i = 0; i < nearCount; i++) cands.push(scored[i].id);
        const rest = n - nearCount;
        const extra = maxCand - nearCount;
        const stride = rest / extra;
        for (let i = 0; i < extra; i++) cands.push(scored[nearCount + Math.floor(i * stride)].id);
    }

    let bestWorst = Infinity;
    let bestSumSq = Infinity;

    for (let c = 0; c < cands.length; c++) {
        const cId = cands[c];
        FB_TOUCHED.length = 0;

        for (let t = 0; t < n; t++) {
            const key = feedbackKey(cId, members[t]);
            if (FB_COUNTS[key] === 0) FB_TOUCHED.push(key);
            FB_COUNTS[key]++;
        }

        let worst = 0, sumSq = 0;
        for (let b = 0; b < FB_TOUCHED.length; b++) {
            const k = FB_TOUCHED[b];
            const cnt = FB_COUNTS[k];
            sumSq += cnt * cnt;
            if (cnt > worst) worst = cnt;
            FB_COUNTS[k] = 0;
        }

        if (worst < bestWorst || (worst === bestWorst && sumSq < bestSumSq)) {
            bestWorst = worst;
            bestSumSq = sumSq;
        }
    }

    return { worst: bestWorst, sumSq: bestSumSq };
}

class SetupEngine {
    filterCandidates([curA, curB, curC, curD, curE], feedbacks) {
        const [cal_a, cal_b, cal_c, cal_d, cal_e] = calcola_secondarie(curA, curB, curC, curD, curE);
        const testVals = [cal_a, cal_b, cal_c, cal_d, cal_e];
        const hasFeedback = feedbacks.some(f => f !== 'u');
        if (!hasFeedback) {
            return { error: "Please provide at least one feedback (different from Unknown)." };
        }

        // 1. Calcola i nuovi insiemi di intervalli intersecando con i vincoli del feedback
        const candidateIntervals = [];
        for (let k = 0; k < 5; k++) {
            const fb = feedbacks[k];
            const constraint = IntervalSet.fromFeedback(testVals[k], fb);
            const updated = this.currentIntervals[k].intersect(constraint);
            if (updated.isEmpty()) {
                return { error: "Error! Inconsistent feedback: no solution exists in this range. Check your feedback and try again." };
            }
            candidateIntervals.push(updated);
        }

        // Esclusione combinazione esatta appena provata se non ottimale
        const excludeCurrentExact = feedbacks.some(f => f !== 'o' && f !== 'u');

        // 2. Filtra la griglia dei candidati
        const nextIndices = new Int32Array(this.validCount);
        let nextCount = 0;

        for (let i = 0; i < this.validCount; i++) {
            const id = this.validIndices[i];

            if (excludeCurrentExact &&
                PRIMARY_A[id] === curA &&
                PRIMARY_B[id] === curB &&
                PRIMARY_C[id] === curC &&
                PRIMARY_D[id] === curD &&
                PRIMARY_E[id] === curE) {
                continue;
            }

            const candSec = [SEC_A[id], SEC_B[id], SEC_C[id], SEC_D[id], SEC_E[id]];
            let satisfiesAll = true;

            for (let k = 0; k < 5; k++) {
                if (!candidateIntervals[k].contains(candSec[k])) {
                    satisfiesAll = false;
                    break;
                }
            }

            if (satisfiesAll) {
                nextIndices[nextCount++] = id;
            }
        }

        if (nextCount === 0) {
            return { error: "Error! No combination found that matches all criteria. Check your feedback and try again." };
        }

        return { nextCount, nextIndices, candidateIntervals };
    }

    /**
     * Selezione prerel09, basata sul criterio che ha reso efficace la prerel04.
     * La prima fase sceglie candidati informativi e centrati negli intervalli;
     * la seconda stima la dimensione residua media e il caso peggiore.
     * Aggiunge candidati diversificati e usa un limite inferiore del punteggio
     * per saltare valutazioni che non possono battere il candidato migliore.
     */
    selectOptimalSetup(currentA, currentB, currentC, currentD, currentE, feedbacks) {
        if (this.sawBadFeedback) {
            const exploratoryId = this.selectExploratorySetup11B(currentA, currentB, currentC, currentD, currentE);
            const currentId = (((currentA * 15 + currentB) * 9 + currentC) * 17 + currentD) * 21 + currentE;
            if (exploratoryId !== currentId) return exploratoryId;
            return this.selectOptimalSetup09(currentA, currentB, currentC, currentD, currentE);
        }
        // Il confronto esaustivo cresce come N². Per aperture parziali ampie
        // riutilizziamo la selezione campionata degli stint successivi.
        const largePartial = feedbacks.includes('u') && this.validCount > 5000;
        if (this.iterationCount === 1 && !largePartial) {
            return this.selectOpeningSetup10A(currentA, currentB, currentC, currentD, currentE, feedbacks);
        }
        return this.selectOptimalSetup09(currentA, currentB, currentC, currentD, currentE);
    }

    // Esplora esattamente la partizione della popolazione residua al primo
    // feedback. Il risultato è memorizzato per preset + vettore feedback.
    selectOpeningSetup10A(currentA, currentB, currentC, currentD, currentE, feedbacks) {
        if (this.validCount <= 1) return this.validIndices[0] || 0;
        const feedbackKeyNow = feedbacks.join('');
        const cacheKey = `${currentA},${currentB},${currentC},${currentD},${currentE}|${feedbackKeyNow}`;
        if (OPENING_CACHE_10A.has(cacheKey)) return OPENING_CACHE_10A.get(cacheKey);

        const bucketCounts = new Uint16Array(FB_KEYS);
        const touched = [];
        const n = this.validCount;
        let bestId = this.validIndices[0];
        let bestExpected = Infinity;
        let bestWorst = Infinity;

        for (let c = 0; c < n; c++) {
            const candidateId = this.validIndices[c];
            let sumSquared = 0;
            let worst = 0;
            touched.length = 0;

            for (let t = 0; t < n; t++) {
                const targetId = this.validIndices[t];
                const key = feedbackKey(candidateId, targetId);
                const oldCount = bucketCounts[key];
                if (oldCount === 0) touched.push(key);
                const newCount = oldCount + 1;
                bucketCounts[key] = newCount;
                sumSquared += 2 * oldCount + 1;
                if (newCount > worst) worst = newCount;
            }

            for (let b = 0; b < touched.length; b++) bucketCounts[touched[b]] = 0;
            const expectedRemaining = sumSquared / n;
            if (expectedRemaining < bestExpected ||
                (expectedRemaining === bestExpected && worst < bestWorst)) {
                bestExpected = expectedRemaining;
                bestWorst = worst;
                bestId = candidateId;
            }
        }

        OPENING_CACHE_10A.set(cacheKey, bestId);
        return bestId;
    }

    selectOptimalSetup09(currentA, currentB, currentC, currentD, currentE) {
        if (this.validCount === 0) return 0;
        if (this.validCount <= 2) return this.validIndices[0];

        // 1. Calcola medie empiriche della popolazione di candidati validi rimasti
        let sumA = 0, sumB = 0, sumC = 0, sumD = 0, sumE = 0;
        const sampleStep = this.validCount > 10000 ? Math.ceil(this.validCount / 5000) : 1;
        let sampledCount = 0;

        for (let i = 0; i < this.validCount; i += sampleStep) {
            const id = this.validIndices[i];
            sumA += SEC_A[id];
            sumB += SEC_B[id];
            sumC += SEC_C[id];
            sumD += SEC_D[id];
            sumE += SEC_E[id];
            sampledCount++;
        }

        const muA = sumA / sampledCount;
        const muB = sumB / sampledCount;
        const muC = sumC / sampledCount;
        const muD = sumD / sampledCount;
        const muE = sumE / sampledCount;

        // STADIO 1: ranking preliminare come prerel04.
        const scoredCandidates = [];

        const evalStep = this.validCount > 20000 ? Math.ceil(this.validCount / 8000) : 1;
        for (let i = 0; i < this.validCount; i += evalStep) {
            const id = this.validIndices[i];
            const vA = SEC_A[id], vB = SEC_B[id], vC = SEC_C[id], vD = SEC_D[id], vE = SEC_E[id];

            const dPop = (
                (vA - muA) * (vA - muA) +
                (vB - muB) * (vB - muB) +
                (vC - muC) * (vC - muC) +
                (vD - muD) * (vD - muD) +
                (vE - muE) * (vE - muE)
            );

            let segPenalty = 0;
            const vals = [vA, vB, vC, vD, vE];
            for (let k = 0; k < 5; k++) {
                const val = vals[k];
                const iSet = this.currentIntervals[k];
                let bestNormDist = 1.0;

                for (let j = 0; j < iSet.intervals.length; j++) {
                    const [s, e] = iSet.intervals[j];
                    if (val >= s - 1e-6 && val <= e + 1e-6) {
                        const mid = (s + e) * 0.5;
                        const halfSpan = Math.max(0.005, (e - s) * 0.5);
                        const dist = Math.abs(val - mid) / halfSpan;
                        if (dist < bestNormDist) {
                            bestNormDist = dist;
                        }
                    }
                }
                segPenalty += bestNormDist * bestNormDist;
            }

            const distChange = (
                Math.abs(PRIMARY_A[id] - currentA) / 20 +
                Math.abs(PRIMARY_B[id] - currentB) / 14 +
                Math.abs(PRIMARY_C[id] - currentC) / 8 +
                Math.abs(PRIMARY_D[id] - currentD) / 16 +
                Math.abs(PRIMARY_E[id] - currentE) / 20
            );

            const coarseScore = dPop * 10 + segPenalty * 0.5 + distChange * 0.05;
            scoredCandidates.push({ id, coarseScore, distChange });
        }

        scoredCandidates.sort((a, b) => a.coarseScore - b.coarseScore);

        // Mantiene i 24 candidati migliori e aggiunge 8 punti di controllo
        // distribuiti nella classifica per non perdere soluzioni meno ovvie.
        const TOP_M = Math.min(24, scoredCandidates.length);
        const finalists = scoredCandidates.slice(0, TOP_M);
        const EXTRA = Math.min(8, scoredCandidates.length - TOP_M);
        if (EXTRA > 0) {
            const stride = (scoredCandidates.length - TOP_M) / EXTRA;
            for (let x = 0; x < EXTRA; x++) {
                finalists.push(scoredCandidates[TOP_M + Math.floor(x * stride)]);
            }
        }

        // STADIO 2: minimizza residuo atteso e penalizza il bucket peggiore.
        const N_SAMPLE = Math.min(this.validCount, 300);
        const sStep = this.validCount / N_SAMPLE;
        const sampleIds = new Int32Array(N_SAMPLE);
        for (let i = 0; i < N_SAMPLE; i++) {
            sampleIds[i] = this.validIndices[Math.floor(i * sStep)];
        }

        let bestId = finalists[0].id;
        let bestScore = Infinity;
        const bucketCounts = new Uint16Array(7776);
        const touchedBuckets = [];

        for (let f = 0; f < finalists.length; f++) {
            const cand = finalists[f];
            const cId = cand.id;
            let sumSquared = 0;
            let maxBucket = 0;
            let pruned = false;
            touchedBuckets.length = 0;

            // Conta le dimensioni dei bucket senza creare Map e array per ogni
            // feedback. La somma dei quadrati cresce monotonicamente.
            for (let s = 0; s < N_SAMPLE; s++) {
                const tId = sampleIds[s];
                const key = feedbackKey(cId, tId);
                const oldCount = bucketCounts[key];
                if (oldCount === 0) {
                    touchedBuckets.push(key);
                }
                const newCount = oldCount + 1;
                bucketCounts[key] = newCount;
                sumSquared += 2 * oldCount + 1;
                if (newCount > maxBucket) maxBucket = newCount;

                // Il punteggio parziale è un limite inferiore del punteggio
                // finale: se già non può battere il best, interrompi il conteggio.
                if ((s & 31) === 31 && Number.isFinite(bestScore)) {
                    const lowerBound = sumSquared / N_SAMPLE + 0.35 * maxBucket + cand.distChange * 0.15;
                    if (lowerBound >= bestScore) {
                        pruned = true;
                        break;
                    }
                }
            }

            for (let b = 0; b < touchedBuckets.length; b++) bucketCounts[touchedBuckets[b]] = 0;
            if (pruned) continue;

            const score = sumSquared / N_SAMPLE + 0.35 * maxBucket + cand.distChange * 0.15;

            if (score < bestScore) {
                bestScore = score;
                bestId = cId;
            }
        }

        return bestId;
    }

    selectExploratorySetup11B(currentA, currentB, currentC, currentD, currentE) {
        if (this.validCount === 0) return 0;
        if (this.validCount <= 2) return this.validIndices[0];

        // 1. Calcola medie empiriche della popolazione di candidati validi rimasti
        let sumA = 0, sumB = 0, sumC = 0, sumD = 0, sumE = 0;
        const sampleStep = this.validCount > 10000 ? Math.ceil(this.validCount / 5000) : 1;
        let sampledCount = 0;

        for (let i = 0; i < this.validCount; i += sampleStep) {
            const id = this.validIndices[i];
            sumA += SEC_A[id];
            sumB += SEC_B[id];
            sumC += SEC_C[id];
            sumD += SEC_D[id];
            sumE += SEC_E[id];
            sampledCount++;
        }

        const muA = sumA / sampledCount;
        const muB = sumB / sampledCount;
        const muC = sumC / sampledCount;
        const muD = sumD / sampledCount;
        const muE = sumE / sampledCount;

        // STADIO 1: ranking preliminare come prerel04.
        const scoredCandidates = [];

        // Query pool: ipotesi ancora valide più un campione regolare dell'intero
        // spazio legale. Una prova può essere informativa anche se è già esclusa
        // come possibile obiettivo.
        const queryIds = [];
        const seenQueryIds = new Set();
        const addQuery = id => {
            if (!seenQueryIds.has(id)) {
                seenQueryIds.add(id);
                queryIds.push(id);
            }
        };
        const validEvalStep = this.validCount > 20000 ? Math.ceil(this.validCount / 8000) : 1;
        for (let i = 0; i < this.validCount; i += validEvalStep) addQuery(this.validIndices[i]);
        const globalStep = Math.ceil(TOTAL_COMBINATIONS / 12000);
        for (let id = 0; id < TOTAL_COMBINATIONS; id += globalStep) addQuery(id);
        const currentId = (((currentA * 15 + currentB) * 9 + currentC) * 17 + currentD) * 21 + currentE;
        addQuery(currentId);

        for (let i = 0; i < queryIds.length; i++) {
            const id = queryIds[i];
            const vA = SEC_A[id], vB = SEC_B[id], vC = SEC_C[id], vD = SEC_D[id], vE = SEC_E[id];

            const dPop = (
                (vA - muA) * (vA - muA) +
                (vB - muB) * (vB - muB) +
                (vC - muC) * (vC - muC) +
                (vD - muD) * (vD - muD) +
                (vE - muE) * (vE - muE)
            );

            let segPenalty = 0;
            const vals = [vA, vB, vC, vD, vE];
            for (let k = 0; k < 5; k++) {
                const val = vals[k];
                const iSet = this.currentIntervals[k];
                let bestNormDist = 1.0;

                for (let j = 0; j < iSet.intervals.length; j++) {
                    const [s, e] = iSet.intervals[j];
                    if (val >= s - 1e-6 && val <= e + 1e-6) {
                        const mid = (s + e) * 0.5;
                        const halfSpan = Math.max(0.005, (e - s) * 0.5);
                        const dist = Math.abs(val - mid) / halfSpan;
                        if (dist < bestNormDist) {
                            bestNormDist = dist;
                        }
                    }
                }
                segPenalty += bestNormDist * bestNormDist;
            }

            const distChange = (
                Math.abs(PRIMARY_A[id] - currentA) / 20 +
                Math.abs(PRIMARY_B[id] - currentB) / 14 +
                Math.abs(PRIMARY_C[id] - currentC) / 8 +
                Math.abs(PRIMARY_D[id] - currentD) / 16 +
                Math.abs(PRIMARY_E[id] - currentE) / 20
            );

            // Do not reject a probe because it lies outside the surviving
            // target intervals: it may still divide the posterior well.
            const coarseScore = dPop * 10 + distChange * 0.05;
            scoredCandidates.push({ id, coarseScore, distChange });
        }

        scoredCandidates.sort((a, b) => a.coarseScore - b.coarseScore);

        // Mantiene i 24 candidati migliori e aggiunge 8 punti di controllo
        // distribuiti nella classifica per non perdere soluzioni meno ovvie.
        const TOP_M = Math.min(24, scoredCandidates.length);
        const finalists = scoredCandidates.slice(0, TOP_M);
        const EXTRA = Math.min(8, scoredCandidates.length - TOP_M);
        if (EXTRA > 0) {
            const stride = (scoredCandidates.length - TOP_M) / EXTRA;
            for (let x = 0; x < EXTRA; x++) {
                finalists.push(scoredCandidates[TOP_M + Math.floor(x * stride)]);
            }
        }

        // STADIO 2: minimizza residuo atteso e penalizza il bucket peggiore.
        const N_SAMPLE = Math.min(this.validCount, 300);
        const sStep = this.validCount / N_SAMPLE;
        const sampleIds = new Int32Array(N_SAMPLE);
        for (let i = 0; i < N_SAMPLE; i++) {
            sampleIds[i] = this.validIndices[Math.floor(i * sStep)];
        }

        let bestId = finalists[0].id;
        let bestScore = Infinity;
        const bucketCounts = new Uint16Array(7776);
        const touchedBuckets = [];

        for (let f = 0; f < finalists.length; f++) {
            const cand = finalists[f];
            const cId = cand.id;
            let sumSquared = 0;
            let maxBucket = 0;
            let pruned = false;
            touchedBuckets.length = 0;

            // Conta le dimensioni dei bucket senza creare Map e array per ogni
            // feedback. La somma dei quadrati cresce monotonicamente.
            for (let s = 0; s < N_SAMPLE; s++) {
                const tId = sampleIds[s];
                const key = feedbackKey(cId, tId);
                const oldCount = bucketCounts[key];
                if (oldCount === 0) {
                    touchedBuckets.push(key);
                }
                const newCount = oldCount + 1;
                bucketCounts[key] = newCount;
                sumSquared += 2 * oldCount + 1;
                if (newCount > maxBucket) maxBucket = newCount;

                // Il punteggio parziale è un limite inferiore del punteggio
                // finale: se già non può battere il best, interrompi il conteggio.
                if ((s & 31) === 31 && Number.isFinite(bestScore)) {
                    const lowerBound = sumSquared / N_SAMPLE + 0.35 * maxBucket + cand.distChange * 0.15;
                    if (lowerBound >= bestScore) {
                        pruned = true;
                        break;
                    }
                }
            }

            for (let b = 0; b < touchedBuckets.length; b++) bucketCounts[touchedBuckets[b]] = 0;
            if (pruned) continue;

            const score = sumSquared / N_SAMPLE + 0.35 * maxBucket + cand.distChange * 0.15;

            if (score < bestScore) {
                bestScore = score;
                bestId = cId;
            }
        }

        return bestId;
    }


}
