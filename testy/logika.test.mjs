import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsujAdres, zbudujIndeks, podpowiedzi, sprawdz, stanDaty } from '../logika.js';

const wczytaj = (plik) => JSON.parse(readFileSync(new URL(`../dane/${plik}`, import.meta.url)));
const indeks = zbudujIndeks(wczytaj('krakow.json'));
const parafie = wczytaj('parafie.json').parafie;
const plany = Object.values(parafie).filter((p) => p.plan).map((p) => wczytaj(p.plan));
const wynik = (wpis) => sprawdz(indeks, parafie, plany, wpis);
const daty = (wpis) => { const w = wynik(wpis); return w.rodzaj === 'terminy' ? w.daty : w.rodzaj; };

test('parsowanie adresu: prefiksy, litery, mieszkanie, dzielnica', () => {
  assert.deepEqual(parsujAdres('ul. Tokarzewskiego 23 a/4, Branice'), { ulica: 'tokarzewskiego', numer: '23a', miejscowosc: 'branice' });
  assert.deepEqual(parsujAdres('Na Błonia 5, Kraków'), { ulica: 'na blonia', numer: '5', miejscowosc: null });
});

test('podpowiedzi: początek nazwy ulicy pokazuje wszystkie jej adresy', () => {
  const { pozycje } = podpowiedzi(indeks, 'krak', 5000);
  const dojazdow = pozycje.filter((p) => p.etykieta.endsWith(', Dojazdów'));
  assert.ok(dojazdow.length > 50);
  assert.ok(pozycje.every((p) => p.ulica.norm.startsWith('krak') || p.ulica.pelna.includes(' krak')));
  assert.equal(pozycje.find((p) => p.ulica.miejscowosc === 'Dojazdów').etykieta, 'Krakowska 1, Dojazdów');
});

test('podpowiedzi: numer zawęża listę, słowo w środku nazwy też pasuje', () => {
  const { pozycje } = podpowiedzi(indeks, 'tokarzewskiego 37h');
  assert.equal(pozycje[0].etykieta, 'Generała Michała Karaszewicza-Tokarzewskiego 37H, Branice');
  assert.ok(pozycje.length > 5 && pozycje.every((p) => p.nr.toLowerCase().startsWith('37h')));
  assert.equal(podpowiedzi(indeks, 'k').pozycje.length, 0);
  assert.equal(podpowiedzi(indeks, 'krakowska', 10).wiecej, true);
});

test('wybrany z listy adres daje termin z planu Ruszczy', () => {
  assert.deepEqual(daty('Krakowska 54, Dojazdów'), ['2026-12-28']);
  assert.deepEqual(daty('Krakowska 100, Dojazdów'), ['2026-12-28', '2026-12-30']);
  assert.deepEqual(daty('gen. Michała Karaszewicza-Tokarzewskiego 37HA, Branice'), ['2026-12-29']);
  assert.deepEqual(daty('Tokarzewskiego 8, Branice'), ['2026-12-28']);
  assert.deepEqual(daty('Edwarda Szymańskiego 4A, Branice'), ['2026-12-30']);
  assert.deepEqual(daty('Rzepakowa 13A, Branice'), ['2026-12-28']);
});

test('plan parafii ma pierwszeństwo przed granicą z OSM', () => {
  // Krzyżanowskiego leży w OSM w parafii 01218, ale jest w planie Opatrzności Bożej.
  assert.deepEqual(daty('Adama Krzyżanowskiego 1, Swoszowice'), ['2027-01-11']);
  // Węgrzynowicka leży w OSM w innej parafii, ale plan Ruszczy ją obejmuje.
  assert.deepEqual(daty('Węgrzynowicka 10, Węgrzynowice'), ['2026-12-31']);
});

test('adres w parafii z planem, ale poza opublikowanymi dniami', () => {
  assert.equal(daty('Rzepakowa 16, Branice'), 'brak_planu');
  assert.equal(daty('Edwarda Szymańskiego 3C, Branice'), 'brak_planu');
  assert.equal(wynik('Rzepakowa 16, Branice').parafia.zrodlo, 'http://www.ruszcza.parafia.info.pl/?p=main&what=129');
});

test('statusy parafii bez planu i adresy spoza danych', () => {
  assert.equal(daty('Adama Bochenka 6, Piaski Wielkie'), 'brak_strony');
  assert.equal(daty('Adolfa Aleksandrowicza 2, Wróblowice'), 'brak_danych_koledy');
  assert.equal(daty('Adama Chmiela 1, Łobzów'), 'brak_planu');
  assert.equal(daty('Adama Prażmowskiego 3, Olszyny'), 'plan_na_stronie'); // plan nieprzepisany
  assert.equal(daty('Papierni Prądnickich 48B'), 'brak_planu'); // plan Gotyku jeszcze bez tej ulicy
  assert.equal(daty('Krakowska 1000, Dojazdów'), 'brak');
  assert.deepEqual(daty('Bankowa 3, Dojazdów'), ['2026-12-30']); // brak w OSM, Bankowa 3 jest tylko w Zielonkach
  assert.equal(daty('Krakowska 1000'), 'niejednoznaczny'); // kilka planów obejmuje całą Krakowską
  assert.equal(daty('Nieistniejąca 5'), 'brak');
  assert.equal(daty('Krakowska'), 'podaj-numer');
  assert.equal(daty('Krakowska 54'), 'niejednoznaczny'); // Dojazdów ma termin, Osiedle Dębowe nie
  assert.deepEqual(daty('ul. Rzepakowa 5'), ['2026-12-28']); // jedyna Rzepakowa w danych
});

test('stan terminu względem dzisiejszej daty', () => {
  assert.equal(stanDaty('2026-12-28', '2026-12-29'), 'odbyla');
  assert.equal(stanDaty('2026-12-29', '2026-12-29'), 'dzis');
  assert.equal(stanDaty('2026-12-30', '2026-12-29'), 'odbedzie');
});
