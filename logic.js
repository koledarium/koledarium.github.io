// Pure logic: address index, suggestions, matching against visit plans and visit date state.

const PREFIXES = /^(ul|ulica|al|aleja|os|osiedle|pl|plac|gen|generala|ks|ksiedza|sw|swietego)\.?\s+/;
const NUMBER = /^\d+[a-z]{0,2}$/;

export function normalize(text) {
  return text
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[.\-–"„”]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripPrefixes(text) {
  let t = text, previous;
  do { previous = t; t = t.replace(PREFIXES, ''); } while (t !== previous);
  return t;
}

// "ul. Tokarzewskiego 23 a/4, Branice, Kraków" → { street: 'tokarzewskiego', number: '23a', places: ['branice', 'krakow'] }
// places: the remaining comma-separated parts (district, hamlet, village or city).
export function parseAddress(input) {
  const parts = input.split(',').map((c) => c.trim()).filter(Boolean);
  const pattern = /^(.*?[^\d\s].*?)\s+(\d+)\s*([a-zA-Z]{0,2})(?:\s*(?:\/|m\.?|lok\.?)\s*\d+)?$/;
  const i = parts.findIndex((c) => pattern.test(c));
  const places = parts.filter((_, j) => j !== Math.max(i, 0)).map(normalize).filter(Boolean);
  if (i >= 0) {
    const m = parts[i].match(pattern);
    return { street: stripPrefixes(normalize(m[1])), number: `${m[2]}${m[3]}`.toLowerCase(), places };
  }
  return { street: stripPrefixes(normalize(parts[0] ?? '')), number: null, places };
}

// A name from the data (e.g. "Edwarda Szymańskiego") matches the typed one ("szymanskiego") as a whole
// or by its ending from a word boundary.
function nameMatches(nameNorm, input) {
  return !!input && (nameNorm === input || nameNorm.endsWith(` ${input}`) || input.endsWith(` ${nameNorm}`));
}

export function buildIndex(krakow) {
  return krakow.streets.map(([name, locality, byParish, cityIndex]) => {
    const numbers = Object.entries(byParish).flatMap(([p, nrs]) =>
      nrs.map((nr) => ({ nr, parishes: p ? p.split(',') : [] })));
    numbers.sort((a, b) => parseInt(a.nr, 10) - parseInt(b.nr, 10) || a.nr.localeCompare(b.nr));
    const city = krakow.cities[cityIndex];
    return {
      name, locality, city, numbers,
      norm: stripPrefixes(normalize(name)), full: normalize(name),
      localityNorm: normalize(locality), cityNorm: normalize(city),
    };
  });
}

// "Street 1, District, City"; the city is skipped when it repeats the locality or the name
// (e.g. "Krakowska 1, Dojazdów", "Czulice 12").
export function label(street, nr) {
  const parts = [`${street.name}${nr ? ` ${nr}` : ''}`];
  if (street.locality) parts.push(street.locality);
  if (street.city !== street.locality && street.city !== street.name) parts.push(street.city);
  return parts.join(', ');
}

// Streets in the typed place: the locality (district, hamlet) first, then the city or village.
function inPlace(streets, place) {
  const byLocality = streets.filter((s) => s.localityNorm === place);
  return byLocality.length ? byLocality : streets.filter((s) => s.cityNorm === place);
}

// Streets narrowed by the typed places, skipping places that match none of them
// (e.g. "Kraków" for a street with no locality).
function narrow(streets, places) {
  let result = streets;
  for (const place of places) {
    const found = inPlace(result, place);
    if (found.length) result = found;
  }
  return result;
}

// Suggestions for the address field: "krak" → all addresses on streets starting with "krak",
// "krakowska 1" → house numbers starting with "1".
export function suggest(index, input, limit = 200) {
  const [main, ...rest] = input.split(',');
  const places = rest.map(normalize).filter(Boolean);
  const words = stripPrefixes(normalize(main)).split(' ').filter(Boolean);
  if (!words.length) return { items: [], more: false };
  let number = '';
  if (words.length > 1 && NUMBER.test(words.at(-1))) number = words.pop();
  else if (words.length > 2 && /^\d+$/.test(words.at(-2)) && /^[a-z]{1,2}$/.test(words.at(-1))) number = words.splice(-2).join('');
  const q = words.join(' ');
  if (q.length < 2 && !/\d/.test(q)) return { items: [], more: false };

  const hits = [];
  for (const s of index) {
    let score = -1;
    if (s.norm.startsWith(q) || s.full.startsWith(q)) score = 0;
    else if (s.full.includes(` ${q}`)) score = 1;
    if (score < 0) continue;
    if (!places.every((p) => s.localityNorm.startsWith(p) || s.cityNorm.startsWith(p))) continue;
    hits.push({ s, score });
  }
  hits.sort((a, b) => a.score - b.score || a.s.name.localeCompare(b.s.name, 'pl')
    || a.s.city.localeCompare(b.s.city, 'pl') || a.s.locality.localeCompare(b.s.locality, 'pl'));

  const items = [];
  for (const { s } of hits) {
    for (const n of s.numbers) {
      if (number && !n.nr.toLowerCase().startsWith(number)) continue;
      if (items.length === limit) return { items, more: true };
      items.push({ label: label(s, n.nr), street: s, nr: n.nr, parishes: n.parishes });
    }
  }
  return { items, more: false };
}

function coversNumber(visit, number) {
  if (visit.whole) return true;
  if (!number) return false;
  if (visit.numbers?.some((n) => n.toLowerCase() === number)) return true;
  if (visit.from == null) return false;
  if ((visit.except ?? []).some((n) => n.toLowerCase() === number)) return false;
  const base = parseInt(number, 10);
  if (base < visit.from || base > visit.to) return false;
  if (visit.parity === 'even') return base % 2 === 0;
  if (visit.parity === 'odd') return base % 2 === 1;
  return true;
}

// Dates from published plans. A plan takes precedence over the parish boundary from OSM.
function* datesInPlans(plans, streetNorm, localityNorm, number) {
  for (const plan of plans) {
    for (const s of plan.streets) {
      if (localityNorm && normalize(s.locality) !== localityNorm) continue;
      const names = [s.name, ...(s.aliases ?? [])].map((n) => stripPrefixes(normalize(n)));
      if (!names.some((n) => nameMatches(n, streetNorm))) continue;
      const dates = [...new Set(s.visits.filter((v) => coversNumber(v, number)).map((v) => v.date))].sort();
      if (dates.length) yield { plan, dates };
    }
  }
}

function firstPlanDates(plans, streetNorm, localityNorm, number) {
  return datesInPlans(plans, streetNorm, localityNorm, number).next().value ?? null;
}

const fromPlan = ({ plan, dates }) => ({ kind: 'dates', dates, parish: { name: plan.parish, source: plan.source } });

const PARISH_STATUS = {
  no_website: 'no_website',
  no_visit_info: 'no_visit_info',
  page_without_plan: 'no_plan',
  plan_published: 'no_plan',
};

function assessAddress(address, parishes, plans) {
  // The plan of the address's own OSM parish first, then plans of neighbouring parishes.
  const own = (p) => (address.parishes.includes(p.id) ? 0 : 1);
  const hit = firstPlanDates([...plans].sort((a, b) => own(a) - own(b)), address.street.norm, address.street.localityNorm, address.nr.toLowerCase());
  if (hit) return { ...fromPlan(hit), address };
  const id = address.parishes.find((p) => parishes[p]) ?? null;
  if (!id) return { kind: 'none', address };
  const p = parishes[id];
  // Plan published but not transcribed into the data yet: point to the parish website.
  const kind = p.status === 'plan_published' && !p.plan ? 'plan_on_website' : PARISH_STATUS[p.status] ?? 'none';
  return { kind, address, parish: { name: p.name, source: p.visit_url ?? p.website } };
}

const resultKey = (r) => [r.kind, ...(r.dates ?? []), r.parish?.name ?? ''].join('|');

// Result: { kind: 'dates' | 'no_plan' | 'plan_on_website' | 'no_visit_info' | 'no_website' | 'none'
//           | 'need_number' | 'ambiguous', address?, dates?, parish? }
export function check(index, parishes, plans, input) {
  const { street, number, places } = parseAddress(input);
  if (!street) return { kind: 'none' };
  const named = index.filter((s) => nameMatches(s.norm, street) || nameMatches(s.full, street));
  const streets = narrow(named, places);

  if (!number) return { kind: streets.length ? 'need_number' : 'none' };

  // A typed locality where the street has no OSM addresses (e.g. Bankowa in Dojazdów),
  // but which a plan covers.
  const unknownPlace = places.find((p) => p !== 'krakow' && !inPlace(named, p).length);
  if (unknownPlace) {
    const hit = firstPlanDates(plans, street, unknownPlace, number);
    if (hit) return fromPlan(hit);
  }

  const addresses = streets.flatMap((s) => s.numbers.filter((n) => n.nr.toLowerCase() === number).map((n) => ({ street: s, ...n })));
  if (!addresses.length) {
    // A number unknown to OSM: look it up in plans, but only in localities where this street lies.
    const localities = unknownPlace || !streets.length ? [unknownPlace ?? ''] : [...new Set(streets.map((s) => s.localityNorm))];
    const results = localities.flatMap((l) => [...datesInPlans(plans, street, l, number)]).map(fromPlan);
    if (new Set(results.map(resultKey)).size > 1) return { kind: 'ambiguous' };
    return results[0] ?? { kind: 'none' };
  }
  const results = addresses.map((a) => assessAddress(a, parishes, plans));
  if (new Set(results.map(resultKey)).size > 1) return { kind: 'ambiguous' };
  return results[0];
}

export function dateState(date, today) {
  return date < today ? 'past' : date === today ? 'today' : 'upcoming';
}

export function formatDate(iso) {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

export function todayIso(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
