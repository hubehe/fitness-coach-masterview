// Regeneracja: ostatni pomiar każdej metryki z własną datą, średnie z liczbą pomiarów i trzy ostatnie noce.
import { date, day, esc, fmt, inRange, mean, num, sleep } from './v3-model.js';
import { formatCount, hrvStatusLabel } from './v3-format.js';
import { latestMeasure } from './v3-today.js';

const metrics = [
  { key: 'sleep_seconds', label: 'Sen', text: sleep, nights: 3 },
  { key: 'hrv_last_night_ms', label: 'Nocne HRV', text: value => `${fmt(value)} ms`, nights: 7 },
  { key: 'resting_hr_bpm', label: 'Tętno spoczynkowe', text: value => `${fmt(value)} bpm` },
];

// Zakres bazowy należy do dnia, przy którym go zapisano. Sama jedna granica to nie zakres.
export function baselineOf(row) {
  const bounds = [num(row?.hrv_baseline_low_ms), num(row?.hrv_baseline_high_ms)];
  return bounds.includes(null) ? null : bounds;
}

export function recoveryNow(daily, today = day()) {
  return metrics.map(({ key, label, nights }) => {
    const latest = latestMeasure(daily, key);
    const values = nights ? daily.filter(row => inRange(row.calendar_date, nights, today)).map(row => num(row[key])).filter(value => value !== null) : [];
    const row = key === 'hrv_last_night_ms' && latest ? daily.find(item => item.calendar_date === latest.date && num(item[key]) !== null) : null;
    return {
      key, label, latest,
      average: nights ? { nights, value: mean(values), count: values.length } : null,
      hrv: row ? { status: row.hrv_status ?? null, baseline: baselineOf(row) } : null,
    };
  });
}

// Zawsze trzy kolejne daty, także gdy dla którejś nie ma żadnych danych.
export function recentNights(daily, today = day()) {
  return [0, -1, -2].map(offset => day(offset, today)).map(night => {
    const row = daily.find(item => item.calendar_date === night);
    return { date: night, values: metrics.map(({ key }) => num(row?.[key])) };
  });
}

function age(from, today) {
  const days = Math.round((Date.parse(today) - Date.parse(from)) / 86400000);
  return days === 0 ? 'dziś' : days === 1 ? 'wczoraj' : days > 1 ? `${formatCount(days, 'day')} temu` : '';
}

const fullDate = value => `${date(value)}.${value.slice(0, 4)}`;
const weekday = value => new Date(`${value}T12:00:00Z`).toLocaleDateString('pl-PL', { weekday: 'short', timeZone: 'UTC' });

export function recoveryView(daily, today = day()) {
  return `<div class="recovery-now">${recoveryNow(daily, today).map(({ label, latest, average, hrv }, i) => {
    const { text } = metrics[i];
    const lines = [
      average && `Średnia z ${average.nights} nocy: ${average.value === null ? '—' : text(average.value)} (pomiary: ${average.count}/${average.nights})`,
      hrv && `Status Garmin z tego dnia: ${hrvStatusLabel(hrv.status)}`,
      hrv && (hrv.baseline ? `Zakres bazowy Garmin z tego dnia: ${hrv.baseline.map(value => fmt(value)).join('–')} ms` : 'Brak zakresu bazowego Garmin z tego dnia'),
    ].filter(Boolean);
    const when = latest && [fullDate(latest.date), age(latest.date, today)].filter(Boolean).join(' · ');
    return `<section><h2>${label}</h2><p class="recovery-value">${latest ? `<strong>${esc(text(latest.value))}</strong> <span>${esc(when)}</span>` : '<strong>Brak pomiaru</strong>'}</p>${
      lines.map(line => `<p class="small">${esc(line)}</p>`).join('')}</section>`;
  }).join('')}</div>`;
}

export function nightsView(daily, today = day()) {
  const rows = recentNights(daily, today).map(({ date: night, values }) => `<tr><th scope="row">${esc(weekday(night))} ${esc(date(night))}</th>${
    values.every(value => value === null) ? '<td colspan="3" class="small">Brak danych z tego dnia</td>'
      : values.map((value, i) => value === null ? '<td class="small">Brak</td>' : `<td>${esc(metrics[i].text(value))}</td>`).join('')}</tr>`).join('');
  return `<table class="table nights"><thead><tr><th scope="col">Dzień</th><th scope="col">Sen</th><th scope="col">HRV</th><th scope="col">RHR</th></tr></thead><tbody>${rows}</tbody></table>`;
}
