import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { launch, startProblem } from '../assets/v3-start.js';

const never = new Promise(() => {});
const quiet = async run => {
  const { error } = console;
  console.error = () => {};
  try { return await run(); } finally { console.error = error; }
};
const watch = () => {
  const seen = [];
  return { seen, failed: stage => seen.push(stage), slow: () => seen.push('slow') };
};

test('nieudany import kończy się komunikatem o wczytaniu', async () => {
  const view = watch();
  await quiet(() => launch(() => Promise.reject(new TypeError('import')), { ...view, wait: 1000 }));
  assert.deepEqual(view.seen, ['load']);
});

test('błąd po wczytaniu to błąd startu', async () => {
  const view = watch();
  await quiet(() => launch(async () => {}, { ...view, started: Promise.reject(new Error('x')), wait: 1000 }));
  assert.deepEqual(view.seen, ['init']);
});

test('poprawny start niczego nie pokazuje', async () => {
  const view = watch();
  await launch(async () => {}, { ...view, started: Promise.resolve(), wait: 5 });
  await new Promise(done => setTimeout(done, 20));
  assert.deepEqual(view.seen, []);
});

test('wolny import i wolna sesja dają podpowiedź bez uznania startu za nieudany', async () => {
  for (const load of [() => never, async () => {}]) {
    const view = watch();
    void launch(load, { ...view, started: never, wait: 5 });
    await new Promise(done => setTimeout(done, 30));
    assert.deepEqual(view.seen, ['slow']);
  }
});

test('komunikat rozróżnia brak sieci, wczytanie i start, bez szczegółów technicznych', () => {
  const texts = [startProblem('load', false), startProblem('load'), startProblem('init')].map(({ title, text }) => `${title} ${text}`);
  assert.equal(new Set(texts).size, 3);
  assert.match(texts[0], /Brak połączenia/);
  assert.deepEqual(startProblem('init', false), startProblem('load', false));
  for (const text of texts) assert.doesNotMatch(text, /http|supabase|esm|token|import|Error/i);
});

test('strona uruchamia aplikację przez plik bez własnych importów', async () => {
  const page = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const start = await readFile(new URL('../assets/v3-start.js', import.meta.url), 'utf8');
  assert.deepEqual([...page.matchAll(/<script[^>]*src="([^"]+)"/g)].map(([, src]) => src), ['./assets/v3-start.js']);
  assert.match(page, /<template id="startFailure">/);
  assert.doesNotMatch(start, /^import /m);
});
