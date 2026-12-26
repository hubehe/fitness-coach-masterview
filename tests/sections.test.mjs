import test from 'node:test';
import assert from 'node:assert/strict';
import { activePlace, menu, moduleList, moduleSwitch, modules, pages, sections } from '../assets/v3-sections.js';

const activeLinks = html => [...html.matchAll(/<a href="#(\w+)" class="active"( aria-current="\w+")?/g)].map(match => match[1]);

test('menu ma pięć obszarów, a dotychczasowe adresy modułów nadal działają', () => {
  assert.deepEqual(sections.map(item => item.label), ['Dziś', 'Plan', 'Dziennik', 'Postępy', 'Sędzia']);
  for (const page of ['overview', 'planner', 'training', 'running', 'speed', 'strength', 'recovery', 'analytics']) assert(pages.has(page), page);
});

test('moduł zaznacza siebie i Postępy', () => {
  for (const { page } of modules) assert.deepEqual(activePlace(page), { area: 'progress', module: page });
  assert.deepEqual(activeLinks(menu('strength')), ['progress', 'strength']);
  assert.match(menu('strength'), /href="#strength" class="active" aria-current="page"/);
  assert.match(menu('strength'), /href="#progress" class="active" aria-current="true"/);
});

test('szczegóły sesji zaznaczają obszar, z którego je otwarto', () => {
  assert.deepEqual(activePlace('detail', 'running'), { area: 'progress', module: 'running' });
  assert.deepEqual(activePlace('detail', 'referee'), { area: 'referee', module: null });
  assert.deepEqual(activePlace('detail', 'overview'), { area: 'overview', module: null });
  assert.deepEqual(activePlace('detail', undefined), { area: 'training', module: null });
  // Szczegóły nie są stroną modułu, więc nie dostają aria-current="page".
  assert.doesNotMatch(menu('detail', 'running'), /aria-current="page"/);
});

test('tryb treningowy należy do Planu', () => {
  assert.deepEqual(activePlace('workout', 'overview'), { area: 'planner', module: null });
});

test('każdy moduł Postępów jest dostępny jednym wyborem', () => {
  for (const { page } of modules) {
    assert(menu('overview').includes(`href="#${page}"`));
    assert(moduleList().includes(`href="#${page}"`));
    assert(moduleSwitch('strength').includes(`href="#${page}"`));
  }
  assert.equal(moduleSwitch('overview'), '');
  assert.equal(moduleSwitch('detail'), '');
});
