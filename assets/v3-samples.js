import { mean, num } from './v3-model.js';
import { lapLength } from './v3-detail.js';

// Próbki FIT z okrążenia albo jego fragmentu. Zakres podajemy w pełnych sekundach od początku okrążenia.
export function selectSamples(records, lap, from = 0, to = lapLength(lap)) {
  return records.filter(x => x.t >= lap.start && x.t < lap.end && x.t >= lap.start + from * 1000 && x.t < lap.start + to * 1000);
}

// Jedyna reguła kwalifikowania próbek biegu. Korzystają z niej analiza jednego okrążenia i porównanie okrążeń.
export function runningSamples(samples, group) {
  const [fastest, slowestStep, fastestStep] = group === 'endurance' ? [5.5, 120, 220] : [12, 100, 300];
  return samples.filter(x => num(x.v) !== null && x.v >= 1.5 && x.v <= fastest && num(x.c) !== null && x.c >= slowestStep && x.c <= fastestStep);
}

// Średnie z zakwalifikowanych próbek. Bez próbek albo bez pomiaru wynikiem jest brak, a nie zero.
export function sampleStats(running) {
  return {
    hr: mean(running.map(x => x.h)),
    pace: running.length ? 1000 / mean(running.map(x => x.v)) : null,
    cadence: mean(running.map(x => x.c)),
  };
}
