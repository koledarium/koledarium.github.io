import { zbudujIndeks, podpowiedzi, sprawdz, stanDaty, formatujDate, dzisIso } from './logika.js';

const pobierz = (plik) => fetch(`dane/${plik}`).then((r) => r.json());

const dane = (async () => {
  const [krakow, { parafie }] = await Promise.all([pobierz('krakow.json'), pobierz('parafie.json')]);
  const plany = await Promise.all(Object.values(parafie).filter((p) => p.plan).map((p) => pobierz(p.plan)));
  return { indeks: zbudujIndeks(krakow), parafie, plany };
})();

// ?data=RRRR-MM-DD pozwala sprawdzić stronę „w innym dniu”
const dzis = new URLSearchParams(location.search).get('data') ?? dzisIso();

const formularz = document.getElementById('formularz');
const pole = document.getElementById('adres');
const lista = document.getElementById('podpowiedzi');
const okienko = document.getElementById('okienko');
const komunikat = document.getElementById('komunikat');
const adresWyniku = document.getElementById('adres-wyniku');
const zrodlo = document.getElementById('zrodlo');

// --- podpowiedzi ---

let pozycje = [];
let aktywna = -1;
let opoznienie;

function zamknijListe() {
  clearTimeout(opoznienie);
  lista.hidden = true;
  lista.replaceChildren();
  pole.setAttribute('aria-expanded', 'false');
  pole.removeAttribute('aria-activedescendant');
  pozycje = [];
  aktywna = -1;
}

function ustawAktywna(i) {
  lista.children[aktywna]?.classList.remove('aktywna');
  aktywna = i;
  const li = lista.children[i];
  if (!li) return pole.removeAttribute('aria-activedescendant');
  li.classList.add('aktywna');
  li.scrollIntoView({ block: 'nearest' });
  pole.setAttribute('aria-activedescendant', li.id);
}

function wybierz(i) {
  pole.value = pozycje[i].etykieta;
  zamknijListe();
  pole.focus();
}

async function pokazPodpowiedzi() {
  const { indeks } = await dane;
  if (document.activeElement !== pole) return;
  const wynik = podpowiedzi(indeks, pole.value);
  zamknijListe();
  if (!wynik.pozycje.length) return;
  pozycje = wynik.pozycje;
  lista.append(...pozycje.map((p, i) => {
    const li = document.createElement('li');
    li.id = `podp-${i}`;
    li.setAttribute('role', 'option');
    li.textContent = p.etykieta;
    li.addEventListener('mousedown', (e) => { e.preventDefault(); wybierz(i); });
    return li;
  }));
  if (wynik.wiecej) {
    const li = document.createElement('li');
    li.className = 'wiecej';
    li.setAttribute('aria-disabled', 'true');
    li.textContent = 'Wpisz więcej, aby zawęzić listę…';
    lista.append(li);
  }
  lista.hidden = false;
  pole.setAttribute('aria-expanded', 'true');
}

pole.addEventListener('input', () => { clearTimeout(opoznienie); opoznienie = setTimeout(pokazPodpowiedzi, 60); });
pole.addEventListener('blur', zamknijListe);
pole.addEventListener('keydown', (e) => {
  if (lista.hidden) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); ustawAktywna(Math.min(aktywna + 1, pozycje.length - 1)); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); ustawAktywna(Math.max(aktywna - 1, 0)); }
  else if (e.key === 'Enter' && aktywna >= 0) { e.preventDefault(); wybierz(aktywna); }
  else if (e.key === 'Escape') zamknijListe();
});

// --- okienko wyniku ---

const TEKSTY = {
  odbyla: 'Twoja wizyta duszpasterska już odbyła się w dniu',
  dzis: 'Wizyta duszpasterska odbywa się dzisiaj',
  odbedzie: 'Twoja wizyta duszpasterska odbędzie się w dniu',
};

const KOMUNIKATY = {
  brak: 'Brak danych dla podanego adresu',
  brak_strony: 'Nie znaleziono strony internetowej Twojej parafii',
  brak_danych_koledy: 'Na stronie internetowej Twojej parafii nie znaleziono danych o wizycie duszpasterskiej',
  brak_planu: 'Na stronie internetowej Twojej parafii nie opublikowano jeszcze planu wizyty duszpasterskiej dla Twojego adresu',
  plan_na_stronie: 'Twoja parafia opublikowała plan wizyty duszpasterskiej – sprawdź termin na stronie parafii',
  'podaj-numer': 'Podaj numer domu, aby sprawdzić termin',
  niejednoznaczny: 'Ten adres występuje w kilku miejscach Krakowa – wybierz go z listy podpowiedzi',
};

function element(tag, tekst, klasa) {
  const e = document.createElement(tag);
  e.textContent = tekst;
  if (klasa) e.className = klasa;
  return e;
}

function pokaz(wynik) {
  komunikat.replaceChildren();
  zrodlo.replaceChildren();
  const a = wynik.adres;
  adresWyniku.textContent = a ? `${a.ulica.nazwa} ${a.nr}${a.ulica.miejscowosc ? `, ${a.ulica.miejscowosc}` : ''}` : '';

  if (wynik.rodzaj === 'terminy') {
    for (const d of wynik.daty) {
      const stan = stanDaty(d, dzis);
      const blok = element('div', '', `termin ${stan}`);
      blok.append(element('p', TEKSTY[stan], 'tekst'), element('p', formatujDate(d), 'data'));
      komunikat.append(blok);
    }
    if (wynik.daty.length > 1) komunikat.append(element('p', 'Plan parafii nie rozstrzyga, który z tych dni dotyczy tego domu.', 'uwaga'));
  } else {
    komunikat.append(element('p', KOMUNIKATY[wynik.rodzaj], 'tekst'));
  }

  if (wynik.parafia) {
    if (wynik.parafia.zrodlo) {
      const link = element('a', wynik.parafia.nazwa);
      link.href = wynik.parafia.zrodlo;
      link.target = '_blank';
      link.rel = 'noopener';
      zrodlo.append('Źródło: ', link);
    } else {
      zrodlo.append(wynik.parafia.nazwa);
    }
  }
  okienko.showModal();
}

formularz.addEventListener('submit', async (e) => {
  e.preventDefault();
  zamknijListe();
  const { indeks, parafie, plany } = await dane;
  pokaz(sprawdz(indeks, parafie, plany, pole.value));
});
