import test from 'node:test';
import assert from 'node:assert/strict';
import { compareExercise, exerciseGroups } from '../assets/v3-model.js';

function compare(...sessions) {
  const rows = sessions.map((session, i) => ({
    key: String(i),
    date: `2026-01-0${i + 1}`,
    status: 'completed',
    sets: [session].flat().map((set, index) => ({
      exercise_name: 'Back squat', set_number: index + 1, repetitions: 4, rpe: 7, ...set,
    })),
  }));
  return compareExercise(exerciseGroups(rows).get('Back squat'));
}

test('67,5 → 80 → 70 kg: porównuje z najbliższą sesją, nawet przy spadku', () => {
  const result = compare({ load_kg: 67.5 }, { load_kg: 80 }, { load_kg: 70 });
  assert.equal(result.delta, -10);
  assert.equal(result.date, '2026-01-02');
});

for (const [previous, expected] of [[80, -10], [67.5, 2.5], [70, 0]]) {
  test(`${previous} → 70 kg: zmiana o ${expected} kg`, () => {
    const result = compare({ load_kg: previous }, { load_kg: 70 });
    assert.equal(result?.delta, expected);
  });
}

test('brak porównywalnej serii daje null', () => {
  for (const mismatch of [{ set_number: 2 }, { repetitions: 5 }, { rpe: 7.6 }, { rpe: null }, { load_kg: null }]) {
    assert.equal(compare({ load_kg: 60, ...mismatch }, { load_kg: 70 }), null);
  }
});

test('pomija nieporównywalną sesję i uwzględnia różnicę RPE równą 0,5', () => {
  const result = compare({ load_kg: 75, rpe: 7.5 }, { load_kg: 60, repetitions: 5 }, { load_kg: 70 });
  assert.equal(result.delta, -5);
  assert.equal(result.date, '2026-01-01');
});

const loads = weights => weights.map(load_kg => ({ load_kg }));

for (const [previous, current, expected, setNumber] of [
  [[60, 70, 80], [60, 72.5, 85], 5, 3],
  [[60, 70, 80], [60, 70, 70], -10, 3],
  [[70, 70, 70], [70, 65, 65], -5, 2],
  [[70, 70, 70], [70, 72.5, 75], 5, 3],
  [[70, 70, 70], [70, 70, 70], 0, 1],
  [[50, 90, 75], [80, 85, 88], -5, 2],
]) {
  test(`${previous.join('/')} → ${current.join('/')}: seria nr ${setNumber}, zmiana o ${expected} kg`, () => {
    const result = compare(loads(previous), loads(current));
    assert.equal(result.delta, expected);
    assert.equal(result.current.set_number, setNumber);
    assert.equal(result.previous.set_number, setNumber);
  });
}

test('bliższa sesja z jedną zgodną parą ma pierwszeństwo, nawet gdy zmiana wynosi zero', () => {
  const result = compare(
    loads([90, 100]),
    [{ load_kg: 95, repetitions: 5 }, { load_kg: 60 }],
    loads([80, 60]),
  );
  assert.equal(result.date, '2026-01-02');
  assert.equal(result.current.set_number, 2);
  assert.equal(result.delta, 0);
});
