import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseAddress, buildIndex, addNumbers, filesFor, suggest, check, dateState } from '../logic.js';

const load = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url)));
const index = buildIndex(load('krakow.json'));
const { parishes } = load('parishes.json');
const plans = Object.values(parishes).filter((p) => p.plan).map((p) => load(p.plan));
const result = (input) => check(index, parishes, plans, input);
const dates = (input) => { const r = result(input); return r.kind === 'dates' ? r.dates : r.kind; };

test('address parsing: prefixes, letters, flat number, places', () => {
  assert.deepEqual(parseAddress('ul. Tokarzewskiego 23 a/4, Branice'), { street: 'tokarzewskiego', number: '23a', places: ['branice'] });
  assert.deepEqual(parseAddress('Na Błonia 5, Kraków'), { street: 'na blonia', number: '5', places: ['krakow'] });
});

test('suggestions: the start of a street name lists all its addresses', () => {
  const { items } = suggest(index, 'krak', 5000);
  assert.ok(items.filter((i) => i.label.endsWith(', Dojazdów')).length > 50);
  assert.ok(items.every((i) => i.street.norm.startsWith('krak') || i.street.full.includes(' krak')));
  assert.equal(items.find((i) => i.street.locality === 'Dojazdów').label, 'Krakowska 1, Dojazdów');
});

test('suggestions: labels end with the city, without repeating names', () => {
  assert.equal(suggest(index, 'tokarzewskiego 37h').items[0].label, 'Generała Michała Karaszewicza-Tokarzewskiego 37H, Branice, Kraków');
  assert.equal(suggest(index, 'czulice 12').items[0].label, 'Czulice 12');
  assert.ok(suggest(index, 'myslenicka', 500).items.some((i) => i.label.endsWith(', Pod Górą, Gaj')));
  // A full label typed back narrows the list by district and city.
  const { items } = suggest(index, 'tokarzewskiego 3, branice, krak');
  assert.ok(items.length && items.every((i) => i.label.endsWith(', Branice, Kraków')));
});

test('suggestions: the number narrows the list, a word inside the name matches too', () => {
  const { items } = suggest(index, 'tokarzewskiego 37h');
  assert.ok(items.length > 5 && items.every((i) => i.nr.toLowerCase().startsWith('37h')));
  assert.equal(suggest(index, 'k').items.length, 0);
  assert.equal(suggest(index, 'krakowska', 10).more, true);
});

test('an address picked from the list gets the date from the Ruszcza plan', () => {
  assert.deepEqual(dates('Krakowska 54, Dojazdów'), ['2026-12-28']);
  assert.deepEqual(dates('Krakowska 100, Dojazdów'), ['2026-12-28', '2026-12-30']);
  assert.deepEqual(dates('Generała Michała Karaszewicza-Tokarzewskiego 37HA, Branice, Kraków'), ['2026-12-29']);
  assert.deepEqual(dates('Tokarzewskiego 8, Branice'), ['2026-12-28']);
  assert.deepEqual(dates('Edwarda Szymańskiego 4A, Branice, Kraków'), ['2026-12-30']);
  assert.deepEqual(dates('Rzepakowa 13A, Branice, Kraków'), ['2026-12-28']);
});

test('a parish plan takes precedence over the OSM boundary', () => {
  // OSM puts Krzyżanowskiego in parish 01218, but the Divine Providence plan covers it.
  assert.deepEqual(dates('Adama Krzyżanowskiego 1, Swoszowice, Kraków'), ['2027-01-11']);
  // OSM puts Węgrzynowicka in another parish, but the Ruszcza plan covers it.
  assert.deepEqual(dates('Węgrzynowicka 10, Węgrzynowice, Kraków'), ['2026-12-31']);
});

test('an address in a parish with a plan, but outside the published days', () => {
  assert.deepEqual(dates('Rzepakowa 16, Branice, Kraków'), ['2027-01-04']);
  assert.equal(dates('Edwarda Szymańskiego 3C, Branice'), 'no_plan');
  assert.equal(result('Rzepakowa 16, Branice').parish.source, 'http://www.ruszcza.parafia.info.pl/?p=main&what=129');
});

test('statuses of parishes without a plan and addresses outside the data', () => {
  assert.equal(dates('Adama Bochenka 6, Piaski Wielkie, Kraków'), 'no_website');
  assert.equal(dates('Adolfa Aleksandrowicza 2, Wróblowice, Kraków'), 'no_plan'); // visit window announced, no address plan
  assert.equal(dates('Adama Chmiela 1, Łobzów, Kraków'), 'no_plan');
  assert.equal(dates('Adama Prażmowskiego 3, Olszyny, Kraków'), 'no_visit_info'); // kolęda Masses, visits on invitation
  assert.equal(dates('Papierni Prądnickich 48B'), 'no_plan'); // the Gotyk plan does not list this street yet
  assert.equal(dates('Krakowska 1000, Dojazdów'), 'none');
  assert.deepEqual(dates('Bankowa 3, Dojazdów'), ['2026-12-30']); // not in OSM, the only Bankowa 3 is in Zielonki
  assert.equal(dates('Krakowska 1000'), 'ambiguous'); // several plans cover the whole Krakowska
  assert.equal(dates('Nieistniejąca 5'), 'none');
  assert.equal(dates('Krakowska'), 'need_number');
  assert.equal(dates('Krakowska 54'), 'ambiguous'); // Dojazdów has a date, Osiedle Dębowe does not
  assert.deepEqual(dates('ul. Rzepakowa 5'), ['2026-12-28']); // the only Rzepakowa in the data
});

// The archdiocese outside krakow.json: house numbers come from per-locality files.
const region = buildIndex(load('krakow.json'), load('places.json'));
const prepare = (input, purpose) => {
  for (const file of filesFor(region, input, purpose)) addNumbers(region, file, load(`places/${file}.json`));
};
const regionCheck = (input) => { prepare(input, 'check'); return check(region, parishes, plans, input); };

test('region: locality files are loaded only for the matching streets', () => {
  assert.equal(suggest(region, 'brzezie 10').items.length, 0); // not loaded yet
  assert.ok(filesFor(region, 'brzezie 10').includes('brzezie-gm-klaj'));
  prepare('brzezie 10', 'suggest');
  assert.equal(suggest(region, 'brzezie 10').items[0].label, 'Brzezie 10, Brzezie (gm. Kłaj)');
});

test('region: localities of the same name in different gminas', () => {
  assert.equal(regionCheck('Brzezie 100, Brzezie (gm. Kłaj)').parish.name, 'Parafia Przemienienia Pańskiego w Brzeziu');
  assert.equal(regionCheck('Brzezie 100, Brzezie (gm. Zabierzów)').kind, 'none');
  assert.equal(regionCheck('Kasztanowa 1, Brzezie (gm. Zabierzów)').parish.name, 'Parafia Najświętszej Maryi Panny Matki Kościoła w Brzeziu');
});

test('region: plan entries are bound to their village', () => {
  const plan = { id: '01260', parish: 'Brzezie', source: 'x', streets: [
    { name: 'Brzezie', locality: '', city: 'Brzezie (gm. Kłaj)', visits: [{ date: '2027-01-05', from: 1, to: 200 }] },
    { name: '', locality: '', city: 'Brzezie (gm. Zabierzów)', visits: [{ date: '2027-01-07', whole: true }] },
  ] };
  const withPlan = [plan, ...plans];
  prepare('Brzezie 100, Brzezie (gm. Kłaj)', 'check');
  assert.deepEqual(check(region, parishes, withPlan, 'Brzezie 100, Brzezie (gm. Kłaj)').dates, ['2027-01-05']);
  assert.notDeepEqual(check(region, parishes, withPlan, 'Brzezie 300, Brzezie (gm. Kłaj)').dates, ['2027-01-07']);
});

test('region: Podkarpacie addresses get dates from parish plans', () => {
  const r = regionCheck('Przyjemna 4, Rzeszów');
  assert.equal(r.kind, 'dates');
  assert.deepEqual(r.dates, ['2026-12-28']);
});

test('region: Małopolska addresses of the Kielce diocese get dates from parish plans', () => {
  const r = regionCheck('Ojcowska 5, Skała (gm. Skała)');
  assert.equal(r.kind, 'dates');
  assert.deepEqual(r.dates, ['2026-12-29']);
});

test('region: an address shared by several parishes without a plan lists them all', () => {
  const r = regionCheck('Architektów 3, Bielsko-Biała');
  assert.equal(r.kind, 'several_parishes');
  assert.deepEqual(r.parishes.map((p) => p.name).sort(), [
    'Parafia Matki Bożej Fatimskiej (Bielsko-Biała)', 'Parafia Nawiedzenia Najświętszej Maryi Panny (Bielsko-Biała)']);
});

test('visit date state relative to today', () => {
  assert.equal(dateState('2026-12-28', '2026-12-29'), 'past');
  assert.equal(dateState('2026-12-29', '2026-12-29'), 'today');
  assert.equal(dateState('2026-12-30', '2026-12-29'), 'upcoming');
});

test('data/plans.json bundles every plan listed in parishes.json', () => {
  const bundled = load('plans.json').plans;
  assert.deepEqual(bundled.map((p) => p.id).sort(), plans.map((p) => p.id).sort());
});
