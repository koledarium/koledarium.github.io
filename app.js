import { buildIndex, addNumbers, filesFor, suggest, check, label, dateState, formatDate, todayIso } from './logic.js';

const load = (file) => fetch(`data/${file}`).then((r) => r.json());

const data = (async () => {
  const [krakow, places, { parishes }, { plans }] = await Promise.all(
    ['krakow.json', 'places.json', 'parishes.json', 'plans.json'].map(load));
  return { index: buildIndex(krakow, places), parishes, plans };
})();

// House numbers outside Krakow come in one file per locality, loaded when the input needs them.
const loaded = new Map();
async function loadFiles(index, input, purpose) {
  await Promise.all(filesFor(index, input, purpose).map((file) => {
    if (!loaded.has(file)) loaded.set(file, load(`places/${file}.json`).then((d) => addNumbers(index, file, d)));
    return loaded.get(file);
  }));
}

// ?date=YYYY-MM-DD shows the page as if today were that day
const today = new URLSearchParams(location.search).get('date') ?? todayIso();

const form = document.getElementById('address-form');
const field = document.getElementById('address');
const list = document.getElementById('suggestions');
const dialog = document.getElementById('result');
const message = document.getElementById('message');
const resultAddress = document.getElementById('result-address');
const source = document.getElementById('source');

// --- suggestions ---

let items = [];
let active = -1;
let delay;

function closeList() {
  clearTimeout(delay);
  list.hidden = true;
  list.replaceChildren();
  field.setAttribute('aria-expanded', 'false');
  field.removeAttribute('aria-activedescendant');
  items = [];
  active = -1;
}

function setActive(i) {
  list.children[active]?.classList.remove('active');
  active = i;
  const li = list.children[i];
  if (!li) return field.removeAttribute('aria-activedescendant');
  li.classList.add('active');
  li.scrollIntoView({ block: 'nearest' });
  field.setAttribute('aria-activedescendant', li.id);
}

function choose(i) {
  field.value = items[i].label;
  closeList();
  field.focus();
}

async function showSuggestions() {
  const { index } = await data;
  const input = field.value;
  await loadFiles(index, input, 'suggest');
  if (document.activeElement !== field || field.value !== input) return;
  const result = suggest(index, input);
  closeList();
  if (!result.items.length) return;
  items = result.items;
  list.append(...items.map((item, i) => {
    const li = document.createElement('li');
    li.id = `suggestion-${i}`;
    li.setAttribute('role', 'option');
    li.textContent = item.label;
    li.addEventListener('mousedown', (e) => { e.preventDefault(); choose(i); });
    return li;
  }));
  if (result.more) {
    const li = document.createElement('li');
    li.className = 'more';
    li.setAttribute('aria-disabled', 'true');
    li.textContent = 'Wpisz więcej, aby zawęzić listę…';
    list.append(li);
  }
  list.hidden = false;
  field.setAttribute('aria-expanded', 'true');
}

field.addEventListener('input', () => { clearTimeout(delay); delay = setTimeout(showSuggestions, 60); });
field.addEventListener('blur', closeList);
field.addEventListener('keydown', (e) => {
  if (list.hidden) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); setActive(Math.min(active + 1, items.length - 1)); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(Math.max(active - 1, 0)); }
  else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); choose(active); }
  else if (e.key === 'Escape') closeList();
});

// --- result dialog ---

const MAX_LISTED_DATES = 3;
const RANGE_TEXTS = {
  past: 'Kolęda w Twojej okolicy już się odbyła, w dniach',
  upcoming: 'Kolęda w Twojej okolicy odbędzie się w dniach',
};
const DATE_TEXTS = {
  past: 'Twoja wizyta duszpasterska już odbyła się w dniu',
  today: 'Wizyta duszpasterska odbywa się dzisiaj',
  upcoming: 'Twoja wizyta duszpasterska odbędzie się w dniu',
};

const MESSAGES = {
  none: 'Brak danych dla podanego adresu. Baza obejmuje parafie województw małopolskiego i podkarpackiego (Archidiecezja Krakowska, diecezje tarnowska, bielsko-żywiecka, rzeszowska, przemyska, kielecka, sosnowiecka i inne).',
  no_website: 'Nie znaleziono strony internetowej Twojej parafii',
  no_visit_info: 'Na stronie internetowej Twojej parafii nie znaleziono danych o wizycie duszpasterskiej',
  no_plan: 'Na stronie internetowej Twojej parafii nie opublikowano jeszcze planu wizyty duszpasterskiej dla Twojego adresu',
  plan_on_website: 'Twoja parafia opublikowała plan wizyty duszpasterskiej – sprawdź termin na stronie parafii',
  need_number: 'Podaj numer domu, aby sprawdzić termin',
  several_parishes: 'Ten adres może należeć do jednej z kilku parafii – sprawdź na ich stronach, która obejmuje Twoją ulicę:',
  ambiguous: 'Ten adres występuje w kilku miejscach – wybierz go z listy podpowiedzi',
};

function element(tag, text, className) {
  const e = document.createElement(tag);
  e.textContent = text;
  if (className) e.className = className;
  return e;
}

function show(result) {
  message.replaceChildren();
  source.replaceChildren();
  resultAddress.textContent = result.address ? label(result.address.street, result.address.nr) : '';

  if (result.kind === 'dates' && result.dates.length > MAX_LISTED_DATES) {
    const first = result.dates[0], last = result.dates.at(-1);
    const state = last < today ? 'past' : 'upcoming';
    const block = element('div', '', `visit ${state}`);
    block.append(element('p', RANGE_TEXTS[state], 'text'), element('p', `${formatDate(first)} – ${formatDate(last)}`, 'date'));
    message.append(block, element('p', `Plan parafii podaje dla tej okolicy ${result.dates.length} dni bez podziału na numery domów. Dokładny dzień znajdziesz w planie parafii.`, 'note'));
  } else if (result.kind === 'dates') {
    for (const d of result.dates) {
      const state = dateState(d, today);
      const block = element('div', '', `visit ${state}`);
      block.append(element('p', DATE_TEXTS[state], 'text'), element('p', formatDate(d), 'date'));
      message.append(block);
    }
    if (result.dates.length > 1) message.append(element('p', 'Plan parafii nie rozstrzyga, który z tych dni dotyczy tego domu.', 'note'));
  } else {
    message.append(element('p', MESSAGES[result.kind], 'text'));
  }

  if (result.parishes) {
    const list = element('ul', '', 'parishes');
    for (const p of result.parishes) {
      const item = element('li', p.source ? '' : p.name);
      if (p.source) {
        const link = element('a', p.name);
        link.href = p.source;
        link.target = '_blank';
        link.rel = 'noopener';
        item.append(link);
      }
      list.append(item);
    }
    message.append(list);
  }

  if (result.parish) {
    if (result.parish.source) {
      const link = element('a', result.parish.name);
      link.href = result.parish.source;
      link.target = '_blank';
      link.rel = 'noopener';
      source.append('Źródło: ', link);
    } else {
      source.append(result.parish.name);
    }
  }
  dialog.showModal();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  closeList();
  const { index, parishes, plans } = await data;
  const input = field.value;
  await loadFiles(index, input, 'check');
  show(check(index, parishes, plans, input));
});
