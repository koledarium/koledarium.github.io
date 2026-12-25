// Czysta logika: parsowanie adresu, dopasowanie do danych parafii, stan terminu.

const PREFIKSY = /^(ul|ulica|al|aleja|os|osiedle|pl|plac|gen|generala|ks|ksiedza|sw|swietego)\.?\s+/;

export function normalizuj(tekst) {
  return tekst
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[.\-–]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function bezPrefiksow(tekst) {
  let t = tekst, poprzedni;
  do { poprzedni = t; t = t.replace(PREFIKSY, ''); } while (t !== poprzedni);
  return t;
}

// „ul. Tokarzewskiego 23 a/4, Kraków” → { ulica: 'tokarzewskiego', numer: '23a' }
export function parsujAdres(wpis) {
  const czesci = wpis.split(',').map((c) => c.trim()).filter(Boolean);
  const wzor = /^(.*?[^\d\s].*?)\s+(\d+)\s*([a-zA-Z]{0,2})(?:\s*(?:\/|m\.?|lok\.?)\s*\d+)?$/;
  for (const c of czesci) {
    const m = c.match(wzor);
    if (m) return { ulica: bezPrefiksow(normalizuj(m[1])), numer: `${m[2]}${m[3]}`.toLowerCase() };
  }
  return { ulica: bezPrefiksow(normalizuj(czesci[0] ?? '')), numer: null };
}

function pasujeUlica(ulica, wpisUlicy) {
  if (!wpisUlicy) return false;
  return [ulica.nazwa, ...(ulica.aliasy ?? [])].some((n) => {
    const a = bezPrefiksow(normalizuj(n));
    return a === wpisUlicy || a.endsWith(` ${wpisUlicy}`) || wpisUlicy.endsWith(` ${a}`);
  });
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

// Wynik: { rodzaj: 'brak' | 'podaj-numer' | 'terminy', ... }
export function znajdzWizyte(parafie, wpis) {
  const { ulica: wpisUlicy, numer } = parsujAdres(wpis);
  const ulice = parafie.flatMap((p) => p.ulice.filter((u) => pasujeUlica(u, wpisUlicy)).map((u) => ({ parafia: p, ulica: u })));
  if (ulice.length === 0) return { rodzaj: 'brak' };

  const trafienia = [];
  for (const { parafia, ulica } of ulice) {
    const daty = [...new Set(ulica.terminy.filter((t) => obejmujeNumer(t, numer)).map((t) => t.data))].sort();
    if (daty.length) trafienia.push({ parafia, ulica, numer, daty });
  }
  if (trafienia.length) return { rodzaj: 'terminy', trafienia };
  if (!numer && ulice.some(({ ulica }) => !ulica.terminy.every((t) => t.cala))) return { rodzaj: 'podaj-numer' };
  return { rodzaj: 'brak' };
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
