import { znajdzWizyte, stanDaty, formatujDate, dzisIso } from './logika.js';

const PLIKI_PARAFII = ['dane/ruszcza.json'];

const parafie = Promise.all(PLIKI_PARAFII.map((p) => fetch(p).then((r) => r.json())));
// ?data=RRRR-MM-DD pozwala sprawdzić stronę „w innym dniu”
const dzis = new URLSearchParams(location.search).get('data') ?? dzisIso();

const okienko = document.getElementById('okienko');
const komunikat = document.getElementById('komunikat');
const adresWyniku = document.getElementById('adres-wyniku');
const zrodlo = document.getElementById('zrodlo');

const TEKSTY = {
  odbyla: (d) => `Twoja wizyta duszpasterska już odbyła się w dniu ${d}`,
  dzis: (d) => `Wizyta duszpasterska odbywa się dzisiaj (${d})`,
  odbedzie: (d) => `Twoja wizyta duszpasterska odbędzie się w dniu ${d}`,
};

function akapit(tekst, klasa) {
  const p = document.createElement('p');
  p.textContent = tekst;
  if (klasa) p.className = klasa;
  return p;
}

function pokaz(wynik) {
  komunikat.replaceChildren();
  adresWyniku.textContent = '';
  zrodlo.replaceChildren();

  if (wynik.rodzaj === 'brak') {
    komunikat.append(akapit('Brak danych dla podanego adresu'));
  } else if (wynik.rodzaj === 'podaj-numer') {
    komunikat.append(akapit('Podaj numer domu, aby sprawdzić termin'));
  } else {
    const { parafia, ulica, numer, daty } = wynik.trafienia[0];
    adresWyniku.textContent = `ul. ${ulica.nazwa}${numer ? ` ${numer.toUpperCase()}` : ''}, ${ulica.miejscowosc}`;
    for (const d of daty) {
      const stan = stanDaty(d, dzis);
      komunikat.append(akapit(TEKSTY[stan](formatujDate(d)), stan));
    }
    if (daty.length > 1) komunikat.append(akapit('Plan parafii nie rozstrzyga, który z tych dni dotyczy tego domu.', 'uwaga'));
    const a = document.createElement('a');
    a.href = parafia.zrodlo;
    a.textContent = parafia.parafia;
    a.target = '_blank';
    a.rel = 'noopener';
    zrodlo.append('Źródło: ', a);
  }
  okienko.showModal();
}

document.getElementById('formularz').addEventListener('submit', async (e) => {
  e.preventDefault();
  const wpis = document.getElementById('adres').value;
  pokaz(znajdzWizyte(await parafie, wpis));
});
