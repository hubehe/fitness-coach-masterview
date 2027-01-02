import test from 'node:test';
import assert from 'node:assert/strict';
import { mainPart } from '../assets/v3-main-part.js';
import { runHeadline } from '../assets/v3-run-view.js';
import { runsOf } from '../assets/v3-run-progress.js';

test('Trzy prace i tylko dwie przerwy między nimi w Tempo', () => {
  const laps = [420,360,90,360,90,360,240];
  const segments = laps.slice(1,-1).map((seconds,i) => ({
    lap:i+1, role:i%2 ? 'rest' : 'work', measured:{ seconds, distance:seconds*3, hr:i%2 ? 132 : 155, hrSeconds:seconds },
  }));
  const run = { kind:'tempo', group:'endurance', status:'completed', main:{ activity_id:1, confirmed:true, segments } };
  const part = mainPart(runsOf([run],'tempo')[0]);
  assert.equal(part.values.seconds.value,1080);
  assert.equal(part.rest.seconds.value,180);
  assert.equal(part.values.hr.value,155);
  assert.equal(part.rest.hr.value,132);
});
test('Dwie prędkości bieżni po rozgrzewce zachowują czas, oryginał i HR właściwych odcinków', () => {
  const segments = [9,10.2].map((speed_kmh,i) => ({
    role:'work', from:480+i*600, to:1080+i*600, speed_kmh,
    measured:{ seconds:600, distance:1300, hr:132+i*10, hrSeconds:600 },
  }));
  const part = mainPart({main:{activity_id:1, confirmed:true, environment:'treadmill', segments}});
  assert.equal(part.values.distance.value,3200);
  assert.equal(part.original.distance.value,2600);
  assert.equal(part.values.hr.value,137);
  assert.match(runHeadline(part,null,'easy'), /6:15\/km/);
});
