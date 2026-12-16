import { api } from './api.js';
import { el, box, button, icon, art, meta, hours, badge, status, loading, empty, errorPanel, categoryKey } from './ui.js';

function card(event) {
  const date = new Date(event.starts_at);
  const month = date.toLocaleString('en-US', { month: 'short' });
  const state = status(event);
  const seats = ['Cancelled', 'Ended'].includes(state) ? 'Closed'
    : event.remaining_seats + (event.remaining_seats === 1 ? ' seat left' : ' seats left');
  const href = 'events/' + event.id;
  return el('article', { class: 'card' },
    box('cover', art(event.category),
      el('time', { class: 'stamp', datetime: event.starts_at, title: date.toDateString() },
        el('span', {}, month), el('b', {}, date.getDate()))),
    box('card-body',
      box('spread', el('span', { class: 'tag ' + categoryKey(event.category) }, event.category), badge(state)),
      el('h2', {}, event.title), meta('clock', hours(event)), meta('pin', event.venue),
      box('card-bottom', meta('people', seats),
        el('a', { class: 'details-link', href: '#' + href, 'aria-label': 'View details for ' + event.title },
          'View details', icon('arrow')))));
}

function pager({ page, limit, total }, go) {
  const pages = Math.ceil(total / limit);
  if (pages <= 1) return null;
  const prev = button('outline', () => go(page - 1), icon('back'), 'Previous');
  const next = button('outline', () => go(page + 1), 'Next', icon('arrow'));
  prev.disabled = page === 1;
  next.disabled = page >= pages;
  return el('nav', { class: 'pager', 'aria-label': 'Event pages' }, prev, 'Page ' + page + ' of ' + pages, next);
}

// The dashboard and the public catalogue use the same server-side filters.
export function catalog(table) {
  const hash = table ? '#admin' : '#explore';
  const params = new URLSearchParams(location.hash.split('?')[1]);
  let category = (params.get('category') || '').slice(0, 60);
  let page = Number(params.get('page'));
  if (!Number.isInteger(page) || page < 1 || page > 1000000) page = 1;
  const search = el('input', { type: 'search', maxlength: 120, 'aria-label': 'Search events',
    placeholder: 'Search events', value: (params.get('search') || '').slice(0, 120) });
  const wide = matchMedia('(min-width: 1180px)');
  if (wide.matches) search.placeholder = 'Search events, topics, or venues';
  const form = el('form', { class: 'search', role: 'search' }, icon('search'), search,
    el('button', { class: 'primary' }, 'Search'));
  const banner = table ? form : el('section', { class: 'hero' },
    box('intro', el('h1', {}, 'Explore campus ', el('span', {}, 'events')),
      el('p', {}, 'Discover. Register. Connect.'), form));
  const chips = box('chips');
  const filter = el('select', { 'aria-label': 'Filter by event status' },
    ['All statuses', 'Open', 'Full', 'Ended', 'Cancelled'].map((label, i) =>
      el('option', { value: i ? label.toLowerCase() : '' }, label)));
  filter.value = params.get('status') || '';
  const results = el('section', { 'aria-label': 'Event results', 'aria-live': 'polite' });
  const shell = box(table ? 'catalog management' : 'catalog', banner,
    box('filters', chips, box('select', icon('filters'), filter, icon('down'))), results);

  let version = 0;
  let timer;
  function drawChips(categories) {
    const options = ['', ...categories];
    if (category && !options.includes(category)) options.push(category);
    const focused = chips.contains(document.activeElement);
    chips.replaceChildren(...options.map(value => {
      const chip = button('chip', () => {
        category = value;
        load(1);
      }, icon(value ? categoryKey(value) : 'all'), value || 'All events');
      chip.setAttribute('aria-pressed', String(category === value));
      return chip;
    }));
    if (focused) chips.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
  }

  async function load(target) {
    clearTimeout(timer);
    const ticket = ++version;
    page = target;
    const query = new URLSearchParams();
    if (search.value.trim()) query.set('search', search.value.trim());
    if (category) query.set('category', category);
    if (filter.value) query.set('status', filter.value);
    if (page > 1) query.set('page', page);
    if (shell.isConnected) history.replaceState(null, '', hash + (query.size ? '?' + query : ''));
    query.set('limit', table ? 10 : 8);
    results.replaceChildren(loading());
    try {
      const { events, pagination, categories } = await api('/events?' + query);
      if (ticket !== version || !shell.isConnected) return;
      drawChips(categories);
      if (!events.length) {
        const filtered = search.value.trim() || category || filter.value || page > 1;
        const reset = button('outline', () => {
          search.value = category = filter.value = '';
          load(1);
        }, 'Clear filters');
        results.replaceChildren(filtered
          ? empty('No matching events', 'Try another search or clear the filters.', reset)
          : empty('No events yet', 'New campus events will appear here when they’re published.'));
        return;
      }
      results.replaceChildren(table ? table(events) : box('grid', events.map(card)));
      const navigation = pager(pagination, number => {
        load(number);
        shell.querySelector('.filters').scrollIntoView({ block: 'start' });
      });
      if (navigation) results.append(navigation);
    } catch (error) {
      if (ticket === version) results.replaceChildren(errorPanel(error, () => load(page)));
    }
  }
  form.addEventListener('submit', e => { e.preventDefault(); load(1); });
  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (shell.isConnected) load(1); }, 350);
  });
  filter.addEventListener('change', () => load(1));
  load(page);
  return shell;
}
