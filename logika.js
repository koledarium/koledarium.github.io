// Czysta logika: indeks adresów, podpowiedzi, dopasowanie do planów kolędy i stan terminu.

const PREFIKSY = /^(ul|ulica|al|aleja|os|osiedle|pl|plac|gen|generala|ks|ksiedza|sw|swietego)\.?\s+/;
const NUMER = /^\d+[a-z]{0,2}$/;

export function normalizuj(tekst) {
  return tekst
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[.\-–"„”]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function bezPrefiksow(tekst) {
  let t = tekst, poprzedni;
  do { poprzedni = t; t = t.replace(PREFIKSY, ''); } while (t !== poprzedni);
  return t;
}

// „ul. Tokarzewskiego 23 a/4, Branice” → { ulica: 'tokarzewskiego', numer: '23a', miejscowosc: 'branice' }
export function parsujAdres(wpis) {
  const czesci = wpis.split(',').map((c) => c.trim()).filter(Boolean);
  const wzor = /^(.*?[^\d\s].*?)\s+(\d+)\s*([a-zA-Z]{0,2})(?:\s*(?:\/|m\.?|lok\.?)\s*\d+)?$/;
  const i = czesci.findIndex((c) => wzor.test(c));
  const pozostale = czesci.filter((_, j) => j !== Math.max(i, 0)).map(normalizuj);
  const miejscowosc = pozostale.find((c) => c && c !== 'krakow') ?? null;
  if (i >= 0) {
    const m = czesci[i].match(wzor);
    return { ulica: bezPrefiksow(normalizuj(m[1])), numer: `${m[2]}${m[3]}`.toLowerCase(), miejscowosc };
  }
  return { ulica: bezPrefiksow(normalizuj(czesci[0] ?? '')), numer: null, miejscowosc };
}

// Nazwa z danych (np. „Edwarda Szymańskiego”) pasuje do wpisanej („szymanskiego”) w całości
// albo końcówką od granicy słowa.
function pasujeNazwa(nazwaNorm, wpis) {
  return !!wpis && (nazwaNorm === wpis || nazwaNorm.endsWith(` ${wpis}`) || wpis.endsWith(` ${nazwaNorm}`));
}

export function zbudujIndeks(krakow) {
  return krakow.ulice.map(([nazwa, miejscowosc, wgParafii]) => {
    const numery = Object.entries(wgParafii).flatMap(([p, nry]) =>
      nry.map((nr) => ({ nr, parafie: p ? p.split(',') : [] })));
    numery.sort((a, b) => parseInt(a.nr, 10) - parseInt(b.nr, 10) || a.nr.localeCompare(b.nr));
    return { nazwa, miejscowosc, norm: bezPrefiksow(normalizuj(nazwa)), pelna: normalizuj(nazwa), miejscowoscNorm: normalizuj(miejscowosc), numery };
  });
}

export function etykieta(ulica, nr) {
  return `${ulica.nazwa}${nr ? ` ${nr}` : ''}${ulica.miejscowosc ? `, ${ulica.miejscowosc}` : ''}`;
}

// Podpowiedzi do pola adresu: „krak” → wszystkie adresy z ulic zaczynających się na „krak”,
// „krakowska 1” → numery zaczynające się na „1”.
export function podpowiedzi(indeks, wpis, limit = 200) {
  const [glowna, ...reszta] = wpis.split(',');
  const miejscowosc = normalizuj(reszta.join(' '));
  const slowa = bezPrefiksow(normalizuj(glowna)).split(' ').filter(Boolean);
  if (!slowa.length) return { pozycje: [], wiecej: false };
  let numer = '';
  if (slowa.length > 1 && NUMER.test(slowa.at(-1))) numer = slowa.pop();
  else if (slowa.length > 2 && /^\d+$/.test(slowa.at(-2)) && /^[a-z]{1,2}$/.test(slowa.at(-1))) numer = slowa.splice(-2).join('');
  const q = slowa.join(' ');
  if (q.length < 2 && !/\d/.test(q)) return { pozycje: [], wiecej: false };

  const trafione = [];
  for (const u of indeks) {
    let wynik = -1;
    if (u.norm.startsWith(q) || u.pelna.startsWith(q)) wynik = 0;
    else if (u.pelna.includes(` ${q}`)) wynik = 1;
    if (wynik < 0 || (miejscowosc && !u.miejscowoscNorm.startsWith(miejscowosc))) continue;
    trafione.push({ u, wynik });
  }
  trafione.sort((a, b) => a.wynik - b.wynik || a.u.nazwa.localeCompare(b.u.nazwa, 'pl') || a.u.miejscowosc.localeCompare(b.u.miejscowosc, 'pl'));

  const pozycje = [];
  for (const { u } of trafione) {
    for (const n of u.numery) {
      if (numer && !n.nr.toLowerCase().startsWith(numer)) continue;
      if (pozycje.length === limit) return { pozycje, wiecej: true };
      pozycje.push({ etykieta: etykieta(u, n.nr), ulica: u, nr: n.nr, parafie: n.parafie });
    }
  }
  return { pozycje, wiecej: false };
}

function obejmujeNumer(termin, numer) {
  if (termin.cala) return true;
  if (!numer) return false;
  if (termin.numery?.some((n) => n.toLowerCase() === numer)) return true;
  if (termin.od == null) return false;
  if ((termin.oprocz ?? []).some((n) => n.toLowerCase() === numer)) return false;
  const baza = parseInt(numer, 10);
  if (baza < termin.od || baza > termin.do) return false;
  if (termin.parzystosc === 'parzyste') return baza % 2 === 0;
  if (termin.parzystosc === 'nieparzyste') return baza % 2 === 1;
  return true;
}

// Daty z opublikowanych planów. Plan ma pierwszeństwo przed granicą parafii z OSM.
function* terminyWPlanach(plany, ulicaNorm, miejscowoscNorm, numer) {
  for (const plan of plany) {
    for (const u of plan.ulice) {
      if (miejscowoscNorm && normalizuj(u.miejscowosc) !== miejscowoscNorm) continue;
      const nazwy = [u.nazwa, ...(u.aliasy ?? [])].map((n) => bezPrefiksow(normalizuj(n)));
      if (!nazwy.some((n) => pasujeNazwa(n, ulicaNorm))) continue;
      const daty = [...new Set(u.terminy.filter((t) => obejmujeNumer(t, numer)).map((t) => t.data))].sort();
      if (daty.length) yield { plan, daty };
    }
  }
}

function terminyZPlanow(plany, ulicaNorm, miejscowoscNorm, numer) {
  return terminyWPlanach(plany, ulicaNorm, miejscowoscNorm, numer).next().value ?? null;
}

const STAN_PARAFII = {
  brak_strony: 'brak_strony',
  brak_danych_koledy: 'brak_danych_koledy',
  jest_zakladka_bez_planu: 'brak_planu',
  jest_plan: 'brak_planu',
};

function ocenAdres(adres, parafie, plany) {
  // Najpierw plan parafii adresu z OSM, potem plany sąsiednich parafii.
  const wlasne = (p) => (adres.parafie.includes(p.id) ? 0 : 1);
  const z = terminyZPlanow([...plany].sort((a, b) => wlasne(a) - wlasne(b)), adres.ulica.norm, adres.ulica.miejscowoscNorm, adres.nr.toLowerCase());
  if (z) return { rodzaj: 'terminy', adres, daty: z.daty, parafia: { nazwa: z.plan.parafia, zrodlo: z.plan.zrodlo } };
  const id = adres.parafie.find((p) => parafie[p]) ?? null;
  if (!id) return { rodzaj: 'brak', adres };
  const p = parafie[id];
  // Plan opublikowany, ale jeszcze nieprzepisany do danych: odsyłamy na stronę parafii.
  const rodzaj = p.status === 'jest_plan' && !p.plan ? 'plan_na_stronie' : STAN_PARAFII[p.status] ?? 'brak';
  return { rodzaj, adres, parafia: { nazwa: p.nazwa, zrodlo: p.koleda_url ?? p.strona } };
}

const klucz = (w) => [w.rodzaj, ...(w.daty ?? []), w.parafia?.nazwa ?? ''].join('|');

// Wynik: { rodzaj: 'terminy' | 'brak_planu' | 'plan_na_stronie' | 'brak_danych_koledy' | 'brak_strony' | 'brak'
//          | 'podaj-numer' | 'niejednoznaczny', adres?, daty?, parafia? }
export function sprawdz(indeks, parafie, plany, wpis) {
  const { ulica, numer, miejscowosc } = parsujAdres(wpis);
  if (!ulica) return { rodzaj: 'brak' };
  let ulice = indeks.filter((u) => pasujeNazwa(u.norm, ulica) || pasujeNazwa(u.pelna, ulica));
  if (miejscowosc && ulice.some((u) => u.miejscowoscNorm === miejscowosc)) ulice = ulice.filter((u) => u.miejscowoscNorm === miejscowosc);

  if (!numer) return { rodzaj: ulice.length ? 'podaj-numer' : 'brak' };

  if (miejscowosc && !ulice.some((u) => u.miejscowoscNorm === miejscowosc)) {
    // Ulica bez adresów OSM w podanej miejscowości (np. Bankowa w Dojazdowie), ale obecna w planie.
    const z = terminyZPlanow(plany, ulica, miejscowosc, numer);
    if (z) return { rodzaj: 'terminy', daty: z.daty, parafia: { nazwa: z.plan.parafia, zrodlo: z.plan.zrodlo } };
  }

  const adresy = ulice.flatMap((u) => u.numery.filter((n) => n.nr.toLowerCase() === numer).map((n) => ({ ulica: u, ...n })));
  if (!adresy.length) {
    // Numer spoza OSM: szukamy wprost w planach, ale tylko w miejscowościach, w których ta ulica leży.
    const wMiejscowosci = miejscowosc ? ulice.filter((u) => u.miejscowoscNorm === miejscowosc) : ulice;
    const miejsca = wMiejscowosci.length ? [...new Set(wMiejscowosci.map((u) => u.miejscowoscNorm))] : [miejscowosc];
    const z = miejsca
      .flatMap((m) => [...terminyWPlanach(plany, ulica, m, numer)])
      .map(({ plan, daty }) => ({ rodzaj: 'terminy', daty, parafia: { nazwa: plan.parafia, zrodlo: plan.zrodlo } }));
    if (new Set(z.map(klucz)).size > 1) return { rodzaj: 'niejednoznaczny' };
    return z[0] ?? { rodzaj: 'brak' };
  }
  const wyniki = adresy.map((a) => ocenAdres(a, parafie, plany));
  if (new Set(wyniki.map(klucz)).size > 1) return { rodzaj: 'niejednoznaczny' };
  return wyniki[0];
}

export function stanDaty(data, dzis) {
  return data < dzis ? 'odbyla' : data === dzis ? 'dzis' : 'odbedzie';
}

export function formatujDate(iso) {
  const [r, m, d] = iso.split('-');
  return `${d}.${m}.${r}`;
}

export function dzisIso(teraz = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${teraz.getFullYear()}-${p(teraz.getMonth() + 1)}-${p(teraz.getDate())}`;
}
