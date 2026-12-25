import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePrescription } from '../assets/v3-prescription.js';

const marker = '[APH PLAN V1]';
const instruction = (...lines) => [marker, ...lines].join('\n');

test('wersja V1 rozpoznaje sekcje i zachowuje kolejność nadaną przez autora', () => {
  const names = ['CEL', 'PRIORYTET', 'PARAMETRY', 'ROZGRZEWKA', 'CZĘŚĆ GŁÓWNA', 'SCHŁODZENIE', 'DOSTOSOWANIE', 'WSKAZÓWKI'];
  const source = instruction(...names.flatMap(name => [`[${name}]`, 'Treść testowa', '']));
  const result = parsePrescription(source);
  assert.equal(result.format, 'v1');
  assert.equal(result.original, source);
  assert.deepEqual(result.sections.map(s => s.name), names);
  assert.deepEqual(result.sections.map(s => s.kind), [
    'goal', 'priority', 'parameters', 'stage', 'stage', 'stage', 'adjustment', 'tips',
  ]);
});

test('zwykły tekst, znaczniki w środku i niejednoznaczny nagłówek nie uruchamiają parsera', () => {
  for (const source of [
    'Bieg spokojny.\n\nHR: 130–145 bpm\n[CEL]\nZakończ marszem.',
    'Raport\n[APH PLAN V1]\n[CEL]\nOdczyt', 'APH PLAN V1\n[CEL]\nOdczyt',
    '[aph plan v1]\n[CEL]\nOdczyt', '```\n[APH PLAN V1]\n[CEL]\nOdczyt\n```',
  ]) {
    assert.deepEqual(parsePrescription(source), { format: 'plain', original: source, sections: [] });
  }
});

test('brakujące i puste sekcje są opcjonalne, brak wejścia nie tworzy instrukcji', () => {
  const source = instruction('[PRIORYTET]', '', '   ', '[CZĘŚĆ GŁÓWNA]', '15 min spaceru', '[PARAMETRY]', '   ');
  const result = parsePrescription(source);
  assert.equal(result.format, 'v1');
  assert.deepEqual(result.sections.map(s => s.text), ['15 min spaceru']);
  assert.deepEqual(parsePrescription(null), { format: 'plain', original: '', sections: [] });
});

test('nieznane sekcje pozostają w przekazanej kolejności z literalną treścią', () => {
  const source = instruction('[SPRZĘT]', '2 znaczniki', '[CEL]', 'Technika', '[MOBILNOŚĆ]', 'Łagodne ćwiczenia');
  const result = parsePrescription(source);
  assert.deepEqual(result.sections.map(({name, title, kind, text}) => [name, title, kind, text]), [
    ['SPRZĘT', 'SPRZĘT', 'extra', '2 znaczniki'],
    ['CEL', 'Cel', 'goal', 'Technika'],
    ['MOBILNOŚĆ', 'MOBILNOŚĆ', 'extra', 'Łagodne ćwiczenia'],
  ]);
});

test('nieznana wersja pozostawia pełny tekst zamiast zgadywać strukturę', () => {
  const source = '\uFEFF\r\n [APH PLAN V2] \r\n[CEL]\r\nOdpoczynek  \r\n';
  assert.deepEqual(parsePrescription(source), { format: 'unsupported', original: source, sections: [] });
});

test('po błędzie komplet wcześniejszych i późniejszych instrukcji zostaje w oryginale', () => {
  for (const source of [
    instruction('[CEL]', 'Treść', '[CZĘŚĆ GŁÓWNA', 'Dalsza treść'),
    instruction('Treść przed sekcją', '[CEL]', 'Więcej'),
    instruction('[ ]', 'Treść'), instruction('[CEL]', 'Treść', '[APH PLAN V2]', 'Więcej'),
    instruction(''),
  ]) assert.deepEqual(parsePrescription(source), { format: 'malformed', original: source, sections: [] });
});

test('powtarzające się bloki i wielowierszowa treść pozostają w kolejności', () => {
  const source = instruction('[CZĘŚĆ GŁÓWNA]', 'Pierwszy odcinek', '  Uwagi', '', 'Drugi akapit',
    '[SPRZĘT]', 'Pachołki', '[CZĘŚĆ GŁÓWNA]', 'Kolejny blok', 'Następny wiersz');
  const sections = parsePrescription(source).sections;
  assert.deepEqual(sections.map(s => s.text), [
    'Pierwszy odcinek\n  Uwagi\n\nDrugi akapit', 'Pachołki', 'Kolejny blok\nNastępny wiersz',
  ]);
  assert.equal(sections.filter(s => s.name === 'CZĘŚĆ GŁÓWNA').length, 2);
});

test('długi wstęp i kilka priorytetów pozostają w oryginalnym miejscu instrukcji', () => {
  const warmup = Array.from({ length: 40 }, (_, i) => `Krok przygotowania ${i + 1}`);
  const source = instruction('[ROZGRZEWKA]', ...warmup, '[PRIORYTET]', 'Kontrola tętna',
    '[CZĘŚĆ GŁÓWNA]', '4 × 3 min biegu', '[PRIORYTET]', 'Równe zakończenie odcinków');
  const result = parsePrescription(source);
  assert.equal(result.original, source);
  assert.deepEqual(result.sections.map(({name, text}) => [name, text]), [
    ['ROZGRZEWKA', warmup.join('\n')], ['PRIORYTET', 'Kontrola tętna'],
    ['CZĘŚĆ GŁÓWNA', '4 × 3 min biegu'], ['PRIORYTET', 'Równe zakończenie odcinków'],
  ]);
});

test('polskie znaki i warianty końca wiersza pozostają czytelne, źródło pozostaje identyczne', () => {
  for (const newline of ['\n', '\r\n', '\r']) {
    const source = ['\uFEFF', '  [APH PLAN V1]  ', '[CZĘŚĆ GŁÓWNA]', '  Żółć, ćwiczenie  ', '', ' Łączność', ''].join(newline);
    const result = parsePrescription(source);
    assert.equal(result.format, 'v1');
    assert.equal(result.original, source);
    assert.equal(result.sections[0].text, '  Żółć, ćwiczenie  \n\n Łączność');
  }
});

test('parametry zachowują jednostki, zakresy, dwukropki, brak wartości i jawne zero', () => {
  const source = instruction('[PARAMETRY]', 'HR: 165–175 bpm', 'Tempo: 4:15–4:20/km',
    'Obciążenie: 12,5–15 kg', 'Bez wskazanego ciężaru: ', '4:22/km jako notatka',
    '', 'Drugi wiersz uwagi', 'Dodatkowe serie: 0', 'Przerwa: 0 s');
  const section = parsePrescription(source).sections[0];
  assert.deepEqual(section.blocks, [
    { kind: 'parameters', rows: [
      { label: 'HR', value: '165–175 bpm' },
      { label: 'Tempo', value: '4:15–4:20/km' },
      { label: 'Obciążenie', value: '12,5–15 kg' },
    ] },
    { kind: 'text', text: 'Bez wskazanego ciężaru: \n4:22/km jako notatka\n\nDrugi wiersz uwagi' },
    { kind: 'parameters', rows: [
      { label: 'Dodatkowe serie', value: '0' },
      { label: 'Przerwa', value: '0 s' },
    ] },
  ]);
});

test('parser przekazuje znaczniki HTML jako dane tekstowe, również w tytule i parametrach', () => {
  const text = '<img src=x onerror="window.test=true"> & <em>opis</em>';
  const source = instruction('[<b>NAGŁÓWEK</b>]', text, '[PARAMETRY]', `<b>Opis</b>: ${text}`);
  const result = parsePrescription(source);
  assert.equal(result.original, source);
  assert.equal(result.sections[0].title, '<b>NAGŁÓWEK</b>');
  assert.equal(result.sections[0].text, text);
  assert.deepEqual(result.sections[1].blocks[0].rows, [{ label: '<b>Opis</b>', value: text }]);
});
