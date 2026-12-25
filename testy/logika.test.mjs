import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsujAdres, znajdzWizyte, stanDaty } from '../logika.js';

const ruszcza = JSON.parse(readFileSync(new URL('../dane/ruszcza.json', import.meta.url)));
const daty = (wpis) => {
  const w = znajdzWizyte([ruszcza], wpis);
  return w.rodzaj === 'terminy' ? w.trafienia[0].daty : w.rodzaj;
};

test('parsowanie adresu: prefiksy, litery, mieszkanie, miasto', () => {
  assert.deepEqual(parsujAdres('ul. Tokarzewskiego 23 a/4, Kraków'), { ulica: 'tokarzewskiego', numer: '23a' });
  assert.deepEqual(parsujAdres('Na Błonia 5'), { ulica: 'na blonia', numer: '5' });
  assert.deepEqual(parsujAdres('Żonkilowa'), { ulica: 'zonkilowa', numer: null });
});

test('Tokarzewskiego: cz. I (28.12) i cz. II (29.12) rozdzielone Klubem Herkules', () => {
  assert.deepEqual(daty('Tokarzewskiego 8'), ['2026-12-28']);
  assert.deepEqual(daty('Tokarzewskiego 23k'), ['2026-12-28']);
  assert.deepEqual(daty('Tokarzewskiego 37HA'), ['2026-12-29']);
  assert.deepEqual(daty('Tokarzewskiego 42'), ['2026-12-29']);
  assert.equal(daty('Tokarzewskiego 48'), 'brak');
  assert.deepEqual(daty('gen. Michała Karaszewicza-Tokarzewskiego 31'), ['2026-12-29']);
});

test('Rzepakowa: tylko domy przed torami', () => {
  assert.deepEqual(daty('Rzepakowa 13a'), ['2026-12-28']);
  assert.equal(daty('Rzepakowa 16'), 'brak');
  assert.equal(daty('Rzepakowa 31'), 'brak');
});

test('Krakowska: trzy dni, a dom przy figurce w dwóch', () => {
  assert.deepEqual(daty('Krakowska 54'), ['2026-12-28']);
  assert.deepEqual(daty('Krakowska 124'), ['2026-12-29']);
  assert.deepEqual(daty('Krakowska 97'), ['2026-12-30']);
  assert.deepEqual(daty('Krakowska 100'), ['2026-12-28', '2026-12-30']);
  assert.equal(daty('Krakowska 107'), 'brak');
});

test('Szymańskiego bez nowych bloków 3b i 3c; Plastusia od 1g', () => {
  assert.deepEqual(daty('Szymańskiego 4A'), ['2026-12-30']);
  assert.equal(daty('Szymańskiego 3c'), 'brak');
  assert.deepEqual(daty('Szymanskiego 75'), ['2026-12-30']);
  assert.deepEqual(daty('Plastusia 1g'), ['2026-12-30']);
  assert.equal(daty('Plastusia 1b'), 'brak');
});

test('cała ulica, brak numeru i ulica spoza planu', () => {
  assert.deepEqual(daty('Spławy 2'), ['2026-12-31']);
  assert.deepEqual(daty('Żonkilowa'), ['2026-12-28']);
  assert.equal(daty('Krakowska'), 'podaj-numer');
  assert.equal(daty('Papierni Prądnickich 48B'), 'brak');
  assert.equal(daty(''), 'brak');
});

test('stan terminu względem dzisiejszej daty', () => {
  assert.equal(stanDaty('2026-12-28', '2026-12-29'), 'odbyla');
  assert.equal(stanDaty('2026-12-29', '2026-12-29'), 'dzis');
  assert.equal(stanDaty('2026-12-30', '2026-12-29'), 'odbedzie');
});
