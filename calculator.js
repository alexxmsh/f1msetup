const judgments = {u:'Unknown', o:'Optimal', g:'Great', d:'Good', p:'Bad +', m:'Bad −'};
const judgmentOrder = Object.keys(judgments);

// --- Classe DriverSession: Gestisce un singolo pilota in modo modulare (DRY) ---
class DriverSession extends SetupEngine {
    constructor(suffix, name) {
        super();
        this.suffix = suffix; // "" per Driver 1, "_2" per Driver 2
        this.name = name;
        this.iterationCount = 0;
        this.sawBadFeedback = false;

        // Riferimenti DOM
        this.sliders = {
            A: document.getElementById(`slider-A${this.suffix}`),
            B: document.getElementById(`slider-B${this.suffix}`),
            C: document.getElementById(`slider-C${this.suffix}`),
            D: document.getElementById(`slider-D${this.suffix}`),
            E: document.getElementById(`slider-E${this.suffix}`)
        };

        this.valueSpans = {
            A: document.getElementById(`value-A${this.suffix}`),
            B: document.getElementById(`value-B${this.suffix}`),
            C: document.getElementById(`value-C${this.suffix}`),
            D: document.getElementById(`value-D${this.suffix}`),
            E: document.getElementById(`value-E${this.suffix}`)
        };

        this.feedbackButtons = ['a', 'b', 'c', 'd', 'e'].map(ch =>
            document.getElementById(`button-${ch}${this.suffix}`)
        );

        this.messagesSpan = document.getElementById(this.suffix === "" ? "messages" : "messages_2");
        this.calcBtn = document.getElementById(`calculate-button${this.suffix}`);
        this.presetBtn = document.getElementById(`preset-button${this.suffix}`);
        this.undoBtn = document.getElementById(`undo-button${this.suffix}`);
        this.resetBtn = document.getElementById(`reset-button${this.suffix}`);

        // Stato ricerca
        this.validIndices = new Int32Array(TOTAL_COMBINATIONS);
        this.validCount = TOTAL_COMBINATIONS;
        for (let i = 0; i < TOTAL_COMBINATIONS; i++) {
            this.validIndices[i] = i;
        }

        this.suggestedIdx = 0;
        this.previousIntervals = null;
        this.currentIntervals = [
            new IntervalSet([[0, 1]]),
            new IntervalSet([[0, 1]]),
            new IntervalSet([[0, 1]]),
            new IntervalSet([[0, 1]]),
            new IntervalSet([[0, 1]])
        ];

        // Cronologia per Undo
        this.history = [];

        this.initListeners();
    }

    initListeners() {
        ['A', 'B', 'C', 'D', 'E'].forEach(key => {
            const slider = this.sliders[key];
            const span = this.valueSpans[key];
            const labels = SLIDER_LABELS[key];

            slider.addEventListener('input', () => {
                const val = parseInt(slider.value, 10);
                span.textContent = labels[val];
                this.updateCurrentMarkers();
            });
        });

        this.feedbackButtons.forEach(button => {
            button.addEventListener('click', () => {
                const index = judgmentOrder.indexOf(button.dataset.judgment);
                this.setJudgment(button, judgmentOrder[(index + 1) % judgmentOrder.length]);
            });
        });
        this.resetFeedbacksToUnknown();
        this.calcBtn.addEventListener('click', () => this.calculate());
        this.presetBtn.addEventListener('click', () => {
            const presetSelect = document.getElementById('preset-select');
            if (presetSelect && presetSelect.value) {
                const preset = JSON.parse(presetSelect.value);
                this.setSliderValues(preset.A, preset.B, preset.C, preset.D, preset.E);
            }
        });
        if (this.undoBtn) {
            this.undoBtn.addEventListener('click', () => this.undo());
        }
        this.resetBtn.addEventListener('click', () => {
            const presetSelect = document.getElementById('preset-select');
            const preset = (presetSelect && presetSelect.value) ? JSON.parse(presetSelect.value) : null;
            this.reset(preset);
        });
    }

    setJudgment(button, code) {
        button.dataset.judgment = code;
        button.textContent = judgments[code];
        button.setAttribute('aria-label', button.dataset.label + ', ' + judgments[code]);
    }

    getFeedbackState() {
        return this.feedbackButtons.map(button => button.dataset.judgment);
    }

    resetFeedbacksToUnknown() {
        this.feedbackButtons.forEach(button => this.setJudgment(button, 'u'));
    }

    updateCurrentMarkers() {
        const A = parseInt(this.sliders.A.value, 10);
        const B = parseInt(this.sliders.B.value, 10);
        const C = parseInt(this.sliders.C.value, 10);
        const D = parseInt(this.sliders.D.value, 10);
        const E = parseInt(this.sliders.E.value, 10);

        const [a, b, c, d, e] = calcola_secondarie(A, B, C, D, E);
        const values = [a, b, c, d, e];
        const chars = ['a', 'b', 'c', 'd', 'e'];

        chars.forEach((ch, i) => {
            const marker = document.getElementById(`current-marker-${ch}${this.suffix}`);
            if (marker) {
                const percent = Math.min(100, Math.max(0, values[i] * 100));
                marker.style.left = `${percent}%`;
            }
        });
    }

    updateSuggestedMarkers(suggestedValues) {
        const chars = ['a', 'b', 'c', 'd', 'e'];
        chars.forEach((ch, i) => {
            const marker = document.getElementById(`suggested-marker-${ch}${this.suffix}`);
            if (marker) {
                const percent = Math.min(100, Math.max(0, suggestedValues[i] * 100));
                marker.style.left = `${percent}%`;
            }
        });
    }

    /**
     * Renderizza i segmenti ammissibili dentro ciascuna barra orizzontale.
     * Se l'intervallo è diviso in due parti (es. dopo Good o Great),
     * vengono visualizzati due segmenti separati, rendendo visibile il varco escluso.
     */
    updateIntervalsDisplay() {
        const chars = ['a', 'b', 'c', 'd', 'e'];
        chars.forEach((ch, i) => {
            const currBar = document.getElementById(`interval-bar-${ch}${this.suffix}`);
            const prevBar = document.getElementById(`interval-bar-previous-${ch}${this.suffix}`);

            this.renderSegments(currBar, this.currentIntervals[i], 'interval-segment');
            this.renderSegments(prevBar, this.previousIntervals?.[i], 'interval-segment-previous');
        });
    }

    renderSegments(bar, set, className) {
        const intervals = set?.intervals ?? [];
        // Keep matching elements so transitions can continue from their visible position.
        intervals.forEach(([start, end], index) => {
            const segment = bar.children[index] ?? bar.appendChild(document.createElement('div'));
            segment.className = className;
            segment.style.opacity = '';
            segment.style.left = (start * 100) + '%';
            segment.style.width = (Math.max(0, end - start) * 100) + '%';
        });
        for (const segment of [...bar.children].slice(intervals.length)) {
            if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
                segment.remove();
                continue;
            }
            segment.style.opacity = '0';
            segment.style.width = '0%';
            setTimeout(() => {
                if (segment.style.opacity === '0') segment.remove();
            }, 330);
        }
    }

    setSliderValues(A, B, C, D, E) {
        this.sliders.A.value = A;
        this.sliders.B.value = B;
        this.sliders.C.value = C;
        this.sliders.D.value = D;
        this.sliders.E.value = E;

        this.valueSpans.A.textContent = SLIDER_LABELS.A[A];
        this.valueSpans.B.textContent = SLIDER_LABELS.B[B];
        this.valueSpans.C.textContent = SLIDER_LABELS.C[C];
        this.valueSpans.D.textContent = SLIDER_LABELS.D[D];
        this.valueSpans.E.textContent = SLIDER_LABELS.E[E];

        this.updateCurrentMarkers();
        const [a, b, c, d, e] = calcola_secondarie(A, B, C, D, E);
        this.updateSuggestedMarkers([a, b, c, d, e]);
    }

    setMessage(msg) {
        if (this.messagesSpan) {
            this.message = msg;
            this.messagesSpan.textContent = this.translateMessage ? this.translateMessage(msg) : msg;
        }
    }

    calculate() {
        const curA = parseInt(this.sliders.A.value, 10);
        const curB = parseInt(this.sliders.B.value, 10);
        const curC = parseInt(this.sliders.C.value, 10);
        const curD = parseInt(this.sliders.D.value, 10);
        const curE = parseInt(this.sliders.E.value, 10);

        const feedbacks = this.getFeedbackState();
        // Index zero is valid. Only a completed iteration guarantees a suggestion.
        if (this.iterationCount > 0 && feedbacks.every(code => code === 'u')) {
            this.showSuggestion();
            return;
        }
        const result = this.filterCandidates([curA, curB, curC, curD, curE], feedbacks);
        if (result.error) {
            this.setMessage(result.error);
            return;
        }
        const { nextIndices, nextCount, candidateIntervals } = result;

        // 3. Salva lo snapshot per Undo dopo aver trovato un risultato
        const snapshot = {
            feedbacks,
            sawBadFeedback: this.sawBadFeedback,
            validIndices: this.validIndices.slice(0, this.validCount),
            validCount: this.validCount,
            previousIntervals: this.previousIntervals ? this.previousIntervals.map(i => i.clone()) : null,
            currentIntervals: this.currentIntervals.map(i => i.clone()),
            sliderValues: { A: curA, B: curB, C: curC, D: curD, E: curE },
            suggestedIdx: this.suggestedIdx,
            iterationCount: this.iterationCount,
            message: this.message
        };
        this.history.push(snapshot);
        if (feedbacks.includes('p') || feedbacks.includes('m')) this.sawBadFeedback = true;
        if (this.undoBtn) {
            this.undoBtn.disabled = false;
        }

        // 4. Aggiorna lo stato
        this.validIndices.set(nextIndices.subarray(0, nextCount));
        this.validCount = nextCount;
        this.iterationCount++;

        this.previousIntervals = this.currentIntervals.map(i => i.clone());
        this.currentIntervals = candidateIntervals;

        // 5. Seleziona il prossimo setup ottimale
        this.suggestedIdx = this.selectOptimalSetup(curA, curB, curC, curD, curE, feedbacks);
        this.updateIntervalsDisplay();
        this.resetFeedbacksToUnknown();
        this.showSuggestion();
    }

    showSuggestion() {
        const id = this.suggestedIdx;
        this.setSliderValues(PRIMARY_A[id], PRIMARY_B[id], PRIMARY_C[id], PRIMARY_D[id], PRIMARY_E[id]);
        this.updateSuggestedMarkers([SEC_A[id], SEC_B[id], SEC_C[id], SEC_D[id], SEC_E[id]]);

        if (this.validCount === 1) {
            this.setMessage(`Iteration ${this.iterationCount}: 1 combination left. The optimal solution has been found!`);
        } else {
            this.setMessage(`Iteration ${this.iterationCount}: ${this.validCount.toLocaleString()} combinations remaining.`);
        }
    }

    undo() {
        if (this.history.length === 0) return;

        const snapshot = this.history.pop();
        this.validIndices.set(snapshot.validIndices);
        this.validCount = snapshot.validCount;
        this.sawBadFeedback = snapshot.sawBadFeedback;
        this.previousIntervals = snapshot.previousIntervals ? snapshot.previousIntervals.map(i => i.clone()) : null;
        this.currentIntervals = snapshot.currentIntervals.map(i => i.clone());
        this.suggestedIdx = snapshot.suggestedIdx;
        this.iterationCount = snapshot.iterationCount;

        this.setSliderValues(
            snapshot.sliderValues.A,
            snapshot.sliderValues.B,
            snapshot.sliderValues.C,
            snapshot.sliderValues.D,
            snapshot.sliderValues.E
        );

        this.updateIntervalsDisplay();
        this.setMessage(snapshot.message || "Undo performed.");

        if (this.history.length === 0 && this.undoBtn) {
            this.undoBtn.disabled = true;
        }
    }

    reset(preset) {
        this.history = [];
        if (this.undoBtn) {
            this.undoBtn.disabled = true;
        }

        this.iterationCount = 0;
        this.sawBadFeedback = false;
        this.validCount = TOTAL_COMBINATIONS;
        for (let i = 0; i < TOTAL_COMBINATIONS; i++) {
            this.validIndices[i] = i;
        }

        this.previousIntervals = null;
        this.currentIntervals = [
            new IntervalSet([[0, 1]]),
            new IntervalSet([[0, 1]]),
            new IntervalSet([[0, 1]]),
            new IntervalSet([[0, 1]]),
            new IntervalSet([[0, 1]])
        ];
        this.resetFeedbacksToUnknown();
        this.updateIntervalsDisplay();

        if (preset) {
            this.setSliderValues(preset.A, preset.B, preset.C, preset.D, preset.E);
            this.suggestedIdx = 0;
        } else {
            this.setSliderValues(0, 0, 0, 0, 0);
        }

        this.setMessage("Reset performed.");
    }
}

// --- Inizializzazione dei due piloti ---
const driver1 = new DriverSession("", "First Driver");
const driver2 = new DriverSession("_2", "Second Driver");

// Inizializza display intervalli al caricamento
driver1.updateIntervalsDisplay();
driver2.updateIntervalsDisplay();

// --- Gestione Track Presets ---
function applyPresetsList(presets) {
    const select = document.getElementById('preset-select');
    if (!select) return;

    select.innerHTML = '';
    presets.forEach(p => {
        const opt = document.createElement('option');
        opt.value = JSON.stringify(p);
        opt.textContent = p.name;
        select.appendChild(opt);
    });

    if (presets.length > 0) {
        const first = presets[0];
        select.value = JSON.stringify(first);
        driver1.setSliderValues(first.A, first.B, first.C, first.D, first.E);
        driver2.setSliderValues(first.A, first.B, first.C, first.D, first.E);
        driver1.setMessage("Ready.");
        driver2.setMessage("Ready.");
    }
}

const presetSelect = document.getElementById('preset-select');
if (presetSelect) {
    presetSelect.addEventListener('change', function () {
        if (!this.value) return;
        const p = JSON.parse(this.value);
        driver1.setSliderValues(p.A, p.B, p.C, p.D, p.E);
        driver2.setSliderValues(p.A, p.B, p.C, p.D, p.E);
    });
}

const nextButton = document.getElementById('next-button');
if (nextButton) {
    nextButton.addEventListener('click', function () {
        if (!presetSelect || presetSelect.options.length === 0) return;
        const nextIndex = (presetSelect.selectedIndex + 1) % presetSelect.options.length;
        presetSelect.selectedIndex = nextIndex;

        const nextPreset = JSON.parse(presetSelect.value);
        driver1.reset(nextPreset);
        driver2.reset(nextPreset);
        driver1.setMessage("Reset performed. Next preset loaded.");
        driver2.setMessage("Reset performed. Next preset loaded.");
    });
}

applyPresetsList(DEFAULT_PRESETS);


