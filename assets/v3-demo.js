// Dane demonstracyjne: w całości zmyślone, liczone względem dzisiejszej daty i w kształcie odpowiedzi API.
// Widoki, plan, tryby i analizy korzystają z nich tak samo jak z danych konta.
import { day } from './v3-model.js';
import { measureSegment } from './v3-segments.js';

const second = 1000, cycles = 9;
const mean = values => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const round = (value, digits = 0) => value === null ? null : Number(value.toFixed(digits));

// Jedna próbka na sekundę. Falowanie jest stałe, więc każde uruchomienie daje te same wyniki.
function record(started, specs) {
  const records = [], laps = [];
  let t = Date.parse(started), heart = 92, distance = 0;
  for (const { s: seconds, v, h, c, burst, wave = 0, join = false } of specs) {
    const start = t, first = join ? laps.at(-1).first : records.length;
    for (let i = 0; i < seconds; i++, t += second) {
      const swing = 0.03 * Math.sin(i / 17) + 0.02 * Math.sin(i / 5.3);
      // Sprint narasta przez pierwsze sekundy. Mecz przeplata marsz, trucht i szybki bieg.
      const speed = Math.max(0, burst ? v * Math.min(1, (i + 2) / 5) : v * (1 + swing) + wave * Math.sin(i / 11) * Math.sin(i / 47));
      const target = h === null ? null : h + 7 * Math.sin(i / 90) + (wave ? 8 * Math.sin(i / 160) : 0);
      if (target !== null) heart += (target - heart) / 28;
      const cadence = wave ? (speed < 1.5 ? 104 : 132 + speed * 11) : c + 3 * Math.sin(i / 23);
      distance += speed;
      records.push({ t, h: target === null ? null : Math.round(heart), v: round(speed, 3), c: 2 * Math.round(cadence / 2), p: null, d: round(distance, 2) });
    }
    const own = records.slice(first), beats = own.map(x => x.h).filter(x => x !== null), maxSpeed = Math.max(...own.map(x => x.v));
    // Dołączony odcinek należy do tego samego okrążenia, bo zawodnik nie nacisnął przycisku.
    const previous = join ? laps.pop() : null;
    laps.push({
      first, index: laps.length, start: previous?.start ?? start, end: t, seconds: own.length, distance: round(own.reduce((sum, x) => sum + x.v, 0), 2),
      hr: round(mean(beats)), maxHr: beats.length ? Math.max(...beats) : null, cadence: round(mean(own.map(x => x.c))), power: null,
      maxSpeed, trigger: 'manual', invalid: maxSpeed > 12,
    });
  }
  return { records, laps: laps.map(({ first, ...lap }) => lap) };
}

// Te same reguły co w podsumowaniu spokojnego biegu na serwerze, więc wynik zgadza się z próbkami.
function summarize(id, date, { laps, records }, reported) {
  const candidates = laps.filter(lap => !lap.invalid && lap.seconds >= 600 && lap.cadence >= 120 && lap.distance > 0).sort((a, b) => b.seconds - a.seconds);
  const matching = candidates.filter(lap => reported && Math.abs(lap.seconds - reported.duration_seconds) < 4 && Math.abs(lap.distance - reported.distance_m) < 30);
  const matched = matching.length === 1, own = (matched ? matching : candidates)[0] ?? null;
  const { hrSeconds, gap } = own ? measureSegment({ role: 'work', lap: own.index }, laps, records) : {}, lap = own && { ...own, hrSeconds, gap };
  const result = { id, date, kind: 'easy', lapCount: laps.length, recordCount: records.length, lap, quality: matched ? 'reported_segment' : 'candidate', matches: matching.length, bands: [], timeInRange: null };
  if (!lap) return result;
  const samples = records.filter(x => x.t >= lap.start && x.t < lap.end && x.h !== null && x.v >= 1.5 && x.v <= 5.5 && x.c >= 120 && x.c <= 220);
  const count = check => samples.filter(check).length;
  result.timeInRange = { valid: samples.length, inside: count(x => x.h >= 130 && x.h <= 145), above: count(x => x.h > 145), below: count(x => x.h < 130) };
  const steady = samples.filter(x => x.t >= lap.start + 300 * second);
  for (let lo = 120; lo <= 160; lo += 5) {
    const own = steady.filter(x => x.h >= lo && x.h < lo + 5);
    result.bands.push({ lo, hi: lo + 4, n: own.length, pace: own.length >= 60 ? 1000 / mean(own.map(x => x.v)) : null, hr: mean(own.map(x => x.h)), cadence: mean(own.map(x => x.c)) });
  }
  return result;
}

const warmup = { s: 600, v: 2.6, h: 124, c: 160 }, cooldown = { s: 420, v: 2.3, h: 128, c: 154 };
const walk = seconds => ({ s: seconds, v: 1.25, h: 126, c: 104 });
// Jeden z biegów nie ma pomiaru tętna, a w innym pasek rozłączył się po 4 minutach części głównej.
const easyRun = k => [
  { s: 600, v: 2.65, h: 126, c: 160 },
  { s: 1800 + (k % 3) * 120, v: 3.06 - k * 0.02, h: 139 + (k % 3), c: 168 },
  walk(240),
].flatMap(lap => k === 4 ? [{ ...lap, h: null }] : k === 8 && lap.s >= 1800 ? [{ ...lap, s: 240 }, { ...lap, s: lap.s - 240, h: null, join: true }] : [lap]);
// Bieg ciągły, który zegarek podzielił na dwa okrążenia.
const twoLaps = [{ s: 600, v: 2.3, h: 116, c: 160 }, { s: 1200, v: 2.75, h: 140, c: 169 }, { s: 600, v: 2.75, h: 146, c: 171 }, walk(240)];
// Bieżnia: zegarek szacuje 4,5 km, a wyświetlacz pokazywał stałe 9 km/h.
const treadmill = [{ s: 600, v: 1.8, h: 118, c: 156 }, { s: 2400, v: 1.875, h: 140, c: 166 }, walk(240)];
// Bieżnia ze zmianami prędkości w jednym okrążeniu.
const speedChanges = [{ s: 600, v: 1.9, h: 117, c: 156 }, { s: 900, v: 2.1, h: 134, c: 164 }, { s: 900, v: 2.35, h: 141, c: 168, join: true }, { s: 600, v: 2.5, h: 146, c: 171, join: true }, walk(240)];
const recoveryRun = k => [walk(240), { s: 1500, v: 2.42 - k * 0.01, h: 121 + k % 2, c: 162 }, walk(180)];
const tempoRun = k => k === 4 ? [warmup, { s: 1200, v: 3.4, h: 161, c: 174 }, cooldown]
  : [warmup, ...[0, 1, 2].flatMap(i => [{ s: 420, v: 3.62 - k * 0.015 - i * 0.02, h: 162 + i * 3, c: 176 }, ...(i < 2 ? [walk(120)] : [])]), cooldown];
// 10 × 15 s szybko i 20 s truchtu w jednym okrążeniu zegarka. Po ostatnim powtórzeniu nie ma przerwy.
const shortIntervals = k => [warmup, ...Array.from({ length: 10 }, (_, i) => [{ s: 15, v: 5.3 - k * 0.03 - i * 0.015, h: 188, c: 184, join: i > 0 },
  ...(i < 9 ? [{ s: 20, v: 1.9, h: 148, c: 150, join: true }] : [])]).flat(), cooldown];
const shortBlock = Array.from({ length: 10 }, (_, i) => [{ role: 'work', from: 600 + i * 35, to: 615 + i * 35 }, { role: 'rest', from: 615 + i * 35, to: 635 + i * 35 }]).flat().slice(0, -1);
const lapRange = (first, count) => Array.from({ length: count }, (_, i) => ({ role: i % 2 ? 'rest' : 'work', lap: first + i }));
const isShort = k => k === 1 || k === 5;
// Piramida: odcinki o różnej długości, której nie da się zestawić z innymi treningami.
const pyramid = [warmup, ...[60, 120, 180, 120, 60].flatMap((s, i) => [{ s, v: 4.1 - s / 600, h: 166 + i * 2, c: 180 }, ...(i < 4 ? [walk(90)] : [])]), cooldown];
const intervals = k => isShort(k) ? shortIntervals(k) : k === 7 ? pyramid : [
  warmup,
  ...[3.88, 3.83, 3.86, 3.77].flatMap((v, i) => [{ s: 180, v: v - k * 0.015, h: 168 + i * 2, c: 178 }, ...(i < 3 ? [walk(120)] : [])]),
  // Skok GPS: prędkość ponad próg jakości wyklucza całe okrążenie.
  ...(k === 3 ? [{ s: 45, v: 13.6, h: 128, c: 90 }] : []),
  cooldown,
];
const sprints = k => [warmup, ...Array.from({ length: 6 }, (_, i) => [{ s: 7, v: 7.7 - i * 0.05 - k * 0.03, h: 150, c: 236, burst: true }, walk(113)]).flat(), cooldown];
const half = (k, part) => Array.from({ length: 3 }, (_, i) => ({ s: 900, v: 2.05 - k * 0.02 - part * 0.08 - i * 0.03, h: 150 + i * 3 + part * 2, c: 0, wave: 2.3 }));

const instructions = (goal, priority, body) => `[APH PLAN V1]\n\n[CEL]\n${goal}\n\n[PRIORYTET]\n${priority}\n\n${body}`;
const plans = {
  easy: ['Przykład · spokojny bieg', '45 min', 'Niska', 'Park', instructions('Budowanie bazy tlenowej.', 'Utrzymaj swobodny oddech przez cały bieg.',
    '[PARAMETRY]\nHR: 130–145 bpm\nRPE docelowe: 3/10\n\n[ROZGRZEWKA]\n10 min bardzo spokojnego biegu\n\n[CZĘŚĆ GŁÓWNA]\n30 min równego biegu w zakresie HR\n\n[SCHŁODZENIE]\n5 min marszu\n\n[DOSTOSOWANIE]\nGdy tętno przekroczy zakres, zwolnij lub przejdź do marszu.')],
  lower: ['Przykład · siła, dolna część ciała', '60 min', 'Średnia', 'Siłownia', instructions('Utrzymanie siły nóg i stabilizacji.', 'Zachowaj kontrolę zejścia w każdej serii.',
    '[ROZGRZEWKA]\n5 min spokojnego ruchu\nMobilizacja bioder i skoków\n\n[ĆWICZENIE]\nBack squat\nSeria 1: 70 kg × 4\nSeria 2: 72,5 kg × 4\nSeria 3: 75 kg × 4\nDocelowe RPE: 6–7\nPrzerwa: 3 min\nTechnika: Kolana prowadź w linii stóp.\nDostosowanie: Gdy RPE przekroczy 8, wróć do ciężaru z serii 1.\n\n[ĆWICZENIE]\nRomanian deadlift\nSerie: 3 × 6\nCiężar: 50–55 kg\nDocelowe RPE: 7\nPrzerwa: 2 min\n\n[ĆWICZENIE]\nBulgarian split squat\nSerie: 2 × 6 na nogę\nCiężar: 2 hantle po 14 kg\nPrzerwa: 90 s\n\n[ĆWICZENIE]\nCopenhagen plank\nSerie: 2 × 20 s na stronę')],
  intervals: ['Przykład · interwały 4 × 3 min', '45 min', 'Wysoka', 'Bieżnia', instructions('Powtarzalna intensywność odcinków.', 'Ostatni odcinek w tempie pierwszego.',
    '[PARAMETRY]\nHR odcinków: 165–175 bpm\nTempo sugerowane: 4:15–4:25/km\nPrzerwa: 2 min marszu\n\n[ROZGRZEWKA]\n10 min spokojnego biegu\n\n[CZĘŚĆ GŁÓWNA]\n4 × 3 min biegu\n2 min marszu pomiędzy odcinkami\n\n[SCHŁODZENIE]\n7 min spokojnego biegu')],
  shortIntervals: ['Przykład · interwały 10 × 15/20 s', '25 min', 'Wysoka', 'Bieżnia', instructions('Szybkość powtórzeń przy krótkiej przerwie.', 'Utrzymaj prędkość do ostatniego powtórzenia.',
    '[PARAMETRY]\nRPE docelowe: 8/10\n\n[ROZGRZEWKA]\n10 min spokojnego biegu\n\n[CZĘŚĆ GŁÓWNA]\n10 × 15 s szybko, 20 s truchtu\n\n[SCHŁODZENIE]\n7 min spokojnego biegu')],
  pyramid: ['Przykład · interwały, piramida 1–2–3–2–1 min', '35 min', 'Wysoka', 'Stadion', instructions('Zmiana długości wysiłku.', 'Równy oddech w najdłuższym odcinku.',
    '[PARAMETRY]\nRPE docelowe: 8/10\n\n[ROZGRZEWKA]\n10 min spokojnego biegu\n\n[CZĘŚĆ GŁÓWNA]\n1, 2, 3, 2 i 1 min biegu\n90 s marszu pomiędzy odcinkami\n\n[SCHŁODZENIE]\n7 min spokojnego biegu')],
  tempoSteady: ['Przykład · tempo ciągłe 20 min', '40 min', 'Średnia', 'Park', instructions('Utrzymanie równego tempa.', 'Równy rytm od początku do końca.',
    '[PARAMETRY]\nRPE docelowe: 7/10\n\n[ROZGRZEWKA]\n10 min spokojnego biegu\n\n[CZĘŚĆ GŁÓWNA]\n20 min równego biegu\n\n[SCHŁODZENIE]\n7 min spokojnego biegu')],
  tempo: ['Przykład · tempo 3 × 7 min', '45 min', 'Średnia', 'Park', instructions('Utrzymanie równego tempa.', 'Trzeci odcinek nie wolniej niż pierwszy.',
    '[PARAMETRY]\nRPE docelowe: 7/10\n\n[ROZGRZEWKA]\n10 min spokojnego biegu\n\n[CZĘŚĆ GŁÓWNA]\n3 × 7 min\n2 min marszu pomiędzy odcinkami\n\n[SCHŁODZENIE]\n7 min spokojnego biegu')],
  recovery: ['Przykład · bieg regeneracyjny', '30 min', 'Bardzo niska', 'Las', instructions('Rozruch po meczu.', 'Swobodna rozmowa przez cały bieg.',
    '[CZĘŚĆ GŁÓWNA]\n25 min bardzo spokojnego biegu')],
  acceleration: ['Przykład · przyspieszenia 6 × 40 m', '40 min', 'Wysoka', 'Boisko', instructions('Jakość pierwszych kroków.', 'Pełna przerwa przed każdym powtórzeniem.',
    '[ROZGRZEWKA]\n10 min spokojnego biegu i skipy\n\n[CZĘŚĆ GŁÓWNA]\n6 × 40 m, powrót marszem\n\n[SCHŁODZENIE]\n7 min spokojnego biegu')],
  upper: ['Przykład · siła, górna część ciała', '50 min', 'Średnia', 'Siłownia', instructions('Utrzymanie siły górnej części ciała.', 'Pełny zakres ruchu w podciąganiu.',
    '[ROZGRZEWKA]\nMobilizacja barków\n\n[ĆWICZENIE]\nPull-up\nSerie: 3 × 5\nCiężar: masa własna\nDocelowe RPE: 7–8\nPrzerwa: 2 min\n\n[ĆWICZENIE]\nLandmine press\nSerie: 3 × 8\nCiężar: 25 kg\nDocelowe RPE: 7\n\n[ĆWICZENIE]\nSuitcase carry\nSerie: 2 × 25–30 m na stronę\nCiężar: 20 kg\n\n[ĆWICZENIE]\nWyciskanie hantli\nSerie: 2 × 8\nCiężar: 2 hantle po 12 kg\n\n[ĆWICZENIE]\nPodciąganie z pomocą\nSerie: 2 × 6\nCiężar: pomoc 10 kg\n\n[ĆWICZENIE]\nFace pull\nSerie: 2 × 10\nCiężar: niebieska guma')],
  // Starszy zapis, bez sekcji.
  match: ['Przykład · mecz', '90 min', 'Mecz', 'Stadion', 'Rozgrzewka 20 min. Po meczu lekki posiłek i uzupełnienie płynów.'],
  mobility: ['Przykład · mobilność', '20 min', 'Bardzo niska', 'Dom', instructions('Rozluźnienie po meczu.', 'Ruch bez bólu.', '[MOBILNOŚĆ]\nBiodra, skoki i łydki, po 2 min na stronę')],
  rest: ['Przykład · dzień odpoczynku', null, null, null, 'Sen i spacer według samopoczucia.'],
};
// Powtarzany mikrocykl liczony od dzisiaj, więc zawsze jest co wykonać, porównać i otworzyć.
const microcycle = [['easy', 'lower'], ['rest'], ['intervals'], ['acceleration'], ['upper'], ['match'], ['mobility']];

// W zakończonych tygodniach interwały i tempo są na zmianę, a co drugi tydzień kończy bieg regeneracyjny.
const unitsOf = (index, k) => k > 0 && index === 2 && k % 2 === 0 ? ['tempo'] : k > 0 && index === 6 && k % 2 ? ['mobility', 'recovery'] : microcycle[index];
const textOf = (kind, k) => plans[kind === 'intervals' && isShort(k) ? 'shortIntervals' : kind === 'intervals' && k === 7 ? 'pyramid' : kind === 'tempo' && k === 4 ? 'tempoSteady' : kind];

const strengthSets = {
  lower(k) {
    const step = [0, 0, 2.5, 2.5, 5, 2.5, 5, 7.5, 7.5, 10][k];
    return [
      ...[70, 72.5, 75].map((load, i) => ['Back squat', 1, i + 1, { load_kg: load - step, repetitions: 4, rpe: [6, 6.5, 7][i] }]),
      ...[1, 2, 3].map(n => ['Romanian deadlift', 2, n, { load_kg: k === 2 ? 55 : 52.5, repetitions: 6, rpe: 7 }]),
      ...[1, 2].map(n => ['Bulgarian split squat', 3, n, { load_kg: k === 1 ? 14 : 28, repetitions: 6, rpe: 7, reported_notes: `${k === 1 ? '2 hantle po 14 kg' : '28 kg łącznie'}; 6 powt. na nogę` }]),
      // Bez RPE, bo nie każda seria ma ocenę.
      ...[k < 3 ? 25 : 20, 20].map((seconds, i) => ['Copenhagen plank', 4, i + 1, { duration_seconds: seconds, reported_notes: `${seconds} s na stronę` }]),
    ];
  },
  upper: k => [
    ...[1, 2, 3].map(n => ['Pull-up', 1, n, { repetitions: k === 1 && n === 3 ? 4 : 5, rpe: 7 + (n - 1) / 2, reported_notes: 'masa własna' }]),
    // Ostatni trening przerwano wcześniej. W starszym jedna seria nie ma ciężaru.
    ...(k === 1 ? [1] : [1, 2, 3]).map(n => ['Landmine press', 2, n, { ...(k === 3 && n === 3 ? {} : { load_kg: 25 - (k > 3 ? 2.5 : 0) }), repetitions: 8, rpe: 7 }]),
  ],
};
// Zakresy zapisane razem z raportem: rodzaj i numer tygodnia wstecz.
const scopes = {
  easy: { 1: { environment: 'outdoor', segments: [{ role: 'work', lap: 1 }, { role: 'work', lap: 2 }] }, 2: { environment: 'treadmill', segments: [{ role: 'work', lap: 1, speed_kmh: 9 }] },
    7: { environment: 'treadmill', segments: [[600, 1500, 8.5], [1500, 2400, 9.5], [2400, 3000, 10]].map(([from, to, speed_kmh]) => ({ role: 'work', from, to, speed_kmh })) } },
  recovery: Object.fromEntries([1, 3, 5, 7, 9].map(k => [k, { environment: 'outdoor', segments: [{ role: 'work', lap: 1 }] }])),
  // Najstarszy trening tempowy i interwałowy nie mają zapisanych odcinków.
  tempo: { 2: { segments: lapRange(1, 5) }, 4: { segments: lapRange(1, 1) }, 6: { segments: lapRange(1, 5) } },
  intervals: { 1: { segments: shortBlock }, 3: { segments: lapRange(1, 5) }, 5: { segments: shortBlock }, 7: { segments: lapRange(1, 9) } },
};
const matchKinds = { 3: 'assistant', 5: 'technical' };
const notes = 'Dane przykładowe do prezentacji interfejsu.';

function dailyMetrics(today) {
  return Array.from({ length: 60 }, (_, ago) => ago).filter(ago => ago !== 4).map(ago => ({
    calendar_date: day(-ago, today),
    // Najnowsze pomiary mają różne daty: sen z dziś, HRV z wczoraj, tętno sprzed dwóch dni.
    hrv_last_night_ms: ago === 0 ? null : [76, 80, 74, 68, 83, 84, 81][ago % 7], hrv_weekly_avg_ms: ago === 0 ? null : 79,
    hrv_baseline_low_ms: ago === 0 ? null : 70, hrv_baseline_high_ms: ago === 0 ? null : 95, hrv_status: ago === 0 ? null : ago % 7 === 3 ? 'UNBALANCED' : 'BALANCED',
    sleep_seconds: [26400, 28500, 28200, 24300, 28800, 25100, 29100][ago % 7],
    resting_hr_bpm: ago < 2 ? null : [49, 48, 50, 51, 47, 50, 48][ago % 7],
  })).reverse();
}

export function createDemo(today = day()) {
  const activities = [], sessions = [], sets = [], runs = [], metadata = [], fit = [], summaries = [], plan = [], main_parts = [];
  const recordings = new Map();
  let lastId = 900000;

  // Potwierdzony zakres części głównej w kształcie odpowiedzi API.
  const mainScope = (session_id, activity, recording, { segments, corrections = {}, environment = null, confirmed = true }) => ({
    session_id, activity_id: String(activity), version: 1, saved_at: `${today}T08:00:00Z`, confirmed, environment, corrections,
    unmeasured: recording ? null : 'no_fit', lap_count: recording?.laps.length ?? null,
    segments: segments.map(segment => ({ ...segment, measured: recording ? measureSegment(segment, recording.laps, recording.records) : null })),
  });

  // Suma zapisu Garmin powstaje z tych samych próbek co okrążenia.
  function garmin(name, started, specs, { hasFit = true, load, type = 'running' }) {
    const garmin_activity_id = ++lastId, recording = record(started, specs), { laps, records } = recording;
    const beats = records.map(x => x.h).filter(x => x !== null);
    if (hasFit) {
      recordings.set(String(garmin_activity_id), recording);
      fit.push({ garmin_activity_id, fit_lap_count: laps.length, fit_record_count: records.length });
    }
    return {
      garmin_activity_id, activity_name: name, activity_type: type, started_at_utc: started, duration_s: records.length,
      distance_m: round(records.at(-1).d), average_hr_bpm: round(mean(beats)), max_hr_bpm: beats.length ? Math.max(...beats) : null, training_load: load,
    };
  }

  function match(date, k) {
    // Kolejno: dwa kompletne mecze, inna rola, jedna połowa, sędzia techniczny, mecz tylko z raportu i dalej komplety.
    if (k === 6) return null;
    const started = part => `${date}T${part ? '11:03' : '10:00'}:00Z`;
    const parts = (k === 4 ? [0] : [0, 1]).map(part => garmin('Przykład · mecz', started(part), half(k, part), { hasFit: k < 5 && !(k === 2 && part), load: 96 - k * 3 + part * 6 }));
    const complete = parts.length === 2, total = field => complete ? parts.reduce((sum, x) => sum + x[field], 0) : null, duration = total('duration_s');
    return {
      ...parts[0], activity_name: `Przykład · mecz ${k}`, segments_count: parts.length, segments_expected: 2,
      segments: parts.map(({ activity_name, activity_type, ...values }) => values), duration_s: duration, distance_m: total('distance_m'), training_load: total('training_load'),
      average_hr_bpm: complete ? parts.reduce((sum, x) => sum + x.average_hr_bpm * x.duration_s, 0) / duration : null, max_hr_bpm: Math.max(...parts.map(x => x.max_hr_bpm)),
    };
  }

  // Aktywność Garmin danej jednostki albo null, gdy trening zna tylko raport.
  function activity(kind, date, k) {
    const at = time => `${date}T${time}:00Z`;
    if (kind === 'easy') return k === 5 ? null : garmin('Przykład · bieg', at('06:00'), k === 1 ? twoLaps : k === 2 ? treadmill : k === 7 ? speedChanges : easyRun(k), { hasFit: k !== 3, type: k === 2 || k === 7 ? 'treadmill_running' : 'running', load: 62 + (k % 3) * 4 });
    if (kind === 'recovery') return garmin('Przykład · bieg', at('08:30'), recoveryRun(k), { load: 22 });
    if (kind === 'tempo') return garmin('Przykład · tempo', at('16:30'), tempoRun(k), { load: 96 - k });
    if (kind === 'intervals') return garmin('Przykład · interwały', at('16:30'), intervals(k), { load: 118 - k * 2 });
    if (kind === 'acceleration') return garmin('Przykład · przyspieszenia', at('16:00'), sprints(k), { load: 74 - k });
    if (kind === 'match') return match(date, k);
    if (kind === 'mobility') return null;
    const minutes = (kind === 'lower' ? 58 : 47) + (k % 3) * 2;
    return {
      garmin_activity_id: ++lastId, activity_name: 'Przykład · siła', activity_type: 'strength_training', started_at_utc: at('17:30'),
      duration_s: minutes * 60, distance_m: null, average_hr_bpm: 104 + k % 4, max_hr_bpm: 141 + k % 5, training_load: k === 3 ? null : 34 + (k % 3) * 3,
    };
  }

  const rpe = { easy: 3, recovery: 2, tempo: 7, lower: 7, intervals: 8, acceleration: 5, upper: 6.5, match: 7, mobility: 1 };
  function complete(kind, date, k) {
    const own = activity(kind, date, k), id = `demo-${kind}-${k}`, status = kind === 'upper' && k === 1 || kind === 'intervals' && k === 3 ? 'partial' : 'completed';
    const session = {
      id, garmin_activity_id: own?.garmin_activity_id ?? null, session_date: date, status, source: kind === 'mobility' ? 'manual' : 'demo',
      session_type: ['lower', 'upper'].includes(kind) ? 'strength' : ['match', 'mobility'].includes(kind) ? kind : 'running',
      match_role: kind === 'match' ? matchKinds[k] ?? 'main' : null, session_rpe: kind === 'acceleration' && k === 2 ? null : rpe[kind],
      pain_report: kind === 'upper' && k === 1 ? '2/10, bark; trening skrócony' : kind === 'lower' && k === 1 ? '0/10' : null, user_notes: notes,
    };
    sessions.push(session);
    metadata.push({ id, session_date: date, session_type: session.session_type, status, match_role: session.match_role, garmin_activity_id: session.garmin_activity_id, kind: matchKinds[k] === 'technical' && kind === 'match' ? 'technical' : kind });
    if (own) activities.push(own);
    for (const [exercise_name, exercise_order, set_number, values] of strengthSets[kind]?.(k) ?? []) sets.push({ session_id: id, exercise_name, exercise_order, set_number, ...values });
    // Raport większości biegów wskazuje okrążenie części głównej. Jeden bieg ma tylko kandydata.
    const recording = recordings.get(String(own?.garmin_activity_id)), main = recording?.laps[1];
    const detail = kind === 'easy' && recording && k === 1 ? { duration_seconds: 1800, distance_m: 4950 }
      : kind === 'easy' && recording && (k === 2 || k === 7) ? k === 7 ? { duration_seconds: 2400, distance_m: 6168 } : { duration_seconds: 2400, distance_m: 6000 }
      : kind === 'easy' && recording && k !== 6 ? { duration_seconds: main.seconds, distance_m: round(main.distance) }
      : kind === 'easy' && !own ? { duration_seconds: 2400, distance_m: 6600 } : kind === 'match' && !own ? { duration_seconds: 5400, distance_m: null } : kind === 'mobility' ? { duration_seconds: 1200, distance_m: null } : null;
    if (detail) runs.push({ session_id: id, effort_category: kind === 'easy' ? 'easy' : null, ...detail });
    if (kind === 'easy' && recording) summaries.push(summarize(String(own.garmin_activity_id), date, recording, detail));
    const scope = own && scopes[kind]?.[k];
    if (scope) main_parts.push(mainScope(id, own.garmin_activity_id, recording, scope));
    return id;
  }

  // Aktywność bez raportu, której rodzaj ustalono w aplikacji. Pasuje do jednej jednostki planu, ale jej nie rozlicza.
  const classifications = {};
  function recordOnly(kind, date, k) {
    const own = activity(kind, date, k);
    activities.push(own);
    classifications[`g:${own.garmin_activity_id}`] = kind;
    return null;
  }

  for (let offset = -7 * cycles; offset <= 13; offset++) {
    const date = day(offset, today), k = Math.ceil(-offset / 7);
    unitsOf((offset + 7 * cycles) % 7, k).forEach((kind, i) => {
      // Jedna jednostka bez potwierdzenia i jedna odwołana, obie w poprzednich tygodniach.
      const skipped = kind === 'upper' && k === 2, cancelled = kind === 'mobility' && k === 2;
      const [title, duration_label, intensity, location, text] = textOf(kind, k);
      const linked_session_id = offset < 0 && kind !== 'rest' && !skipped && !cancelled ? (kind === 'acceleration' && k === 1 ? recordOnly : complete)(kind, date, k) : null;
      plan.push({
        plan_date: date, slot: i + 1, kind: kind === 'rest' ? 'other' : kind, title, duration_label, intensity, location, instructions: text,
        status: kind === 'rest' ? 'rest' : cancelled ? 'cancelled' : 'planned', linked_session_id, updated_at: `${day(-1, today)}T09:00:00Z`,
      });
    });
  }
  // Aktywność z zegarka bez raportu i bez ustalonego rodzaju.
  activities.push({ garmin_activity_id: ++lastId, activity_name: 'Przykład · spacer', activity_type: 'walking', started_at_utc: `${day(-6, today)}T15:00:00Z`, duration_s: 2700, distance_m: 3600, average_hr_bpm: 88, max_hr_bpm: 104, training_load: 6 });

  const newest = (rows, key) => rows.sort((a, b) => a[key] < b[key] ? 1 : -1);
  return {
    data: { daily: dailyMetrics(today), activities: newest(activities, 'started_at_utc'), sessions: newest(sessions, 'session_date'), sets, runs, imports: [] },
    meta: { metadata, fit, summaries: newest(summaries, 'date'), summaryError: false, main_parts, capabilities: { main_parts: 1 }, plan, planError: false, favorites: ['Back squat'], classifications },
    fit(id) {
      const recording = recordings.get(String(id));
      return recording ? { id: String(id), ...recording, recordCount: recording.records.length, warnings: [] } : null;
    },
  };
}

// Szkice z demo żyją tylko w pamięci i nigdy nie dotykają zapisu prywatnego konta.
export const demoStorage = () => ({ getItem: () => null, setItem() {}, removeItem() {} });
