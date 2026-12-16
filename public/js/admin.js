import { api } from './api.js';
import { el, box, link, button, icon, field, input, day, time, status, badge, empty, notify,
  confirmAction, busy, alertBox } from './ui.js';
import { catalog } from './catalog.js';

const back = () => link('admin', 'back', icon('back'), 'Dashboard');

function table(headers, rows) {
  return box('table-wrap panel', el('table', {},
    el('thead', {}, el('tr', {}, headers.map(title => el('th', { scope: 'col' }, title)))),
    el('tbody', {}, rows.map(cells => el('tr', {},
      cells.map((value, i) => el('td', { 'data-label': headers[i] }, value)))))));
}

function managementRow(event, refresh) {
  const prefix = 'admin/' + event.id;
  const cancelled = event.status === 'cancelled';
  const cancel = button('text-link red', async () => {
    if (!await confirmAction('Cancel event?', 'This will cancel all active registrations for “' +
      event.title + '”. This action is permanent.', 'Cancel event')) return;
    busy(cancel, async () => {
      await api('/admin/events/' + event.id + '/cancel', 'PATCH');
      notify('Event cancelled. Registration history has been retained.');
      refresh();
    });
  }, 'Cancel event');
  return [
    box('record', link('events/' + event.id, 'event-name', event.title), el('small', {}, event.category)),
    day(event.starts_at) + ' · ' + time(event.starts_at),
    badge(status(event)),
    event.active_registrations + ' / ' + event.capacity,
    cancelled || status(event) === 'Ended' ? 'Closed' : event.remaining_seats,
    box('actions', link(prefix + '/participants', 'text-link', 'Participants'),
      !cancelled && link(prefix + '/edit', 'text-link', 'Edit'), !cancelled && cancel),
  ];
}

export async function dashboard(refresh) {
  const { stats, inventory } = await api('/admin/stats');
  const summary = [
    ['Total events', stats.total_events], ['Active events', inventory.active_events],
    ['Cancelled events', stats.cancelled_events], ['Active registrations', stats.active_registrations],
    ['Cancelled registrations', stats.cancelled_registrations],
    ['Available / capacity', inventory.available + ' / ' + inventory.capacity],
  ];
  return box('page', box('spread', el('h1', {}, 'Admin dashboard'),
    link('admin/new', 'primary', icon('plus'), 'Create event')),
    box('metrics', summary.map(([label, count]) => box('panel metric', el('small', {}, label), el('strong', {}, count)))),
    el('h2', {}, 'Manage events'), catalog(events => table(
      ['Event', 'Starts', 'Status', 'Booked / total', 'Available', 'Actions'],
      events.map(event => managementRow(event, refresh)))));
}

export async function participants(id) {
  const [{ event }, { registrations }] = await Promise.all([
    api('/events/' + id), api('/admin/events/' + id + '/registrations'),
  ]);
  return box('page', back(), el('h1', {}, 'Event participants'), el('h2', {}, event.title),
    metaSummary(event),
    registrations.length ? table(['Name', 'Email', 'Registration', 'Registered', 'Cancelled'],
      registrations.map(row => [row.name, row.email, badge(row.status === 'active' ? 'Active' : 'Cancelled'),
        day(row.registered_at) + ' · ' + time(row.registered_at),
        row.cancelled_at ? day(row.cancelled_at) + ' · ' + time(row.cancelled_at) : '—']))
      : empty('No registrations', 'Participants will appear here when they register.'));
}

function metaSummary(event) {
  return box('actions', badge(status(event)),
    event.active_registrations + ' active registrations · ' + event.capacity + ' total seats');
}

// A datetime-local value describes wall time in the browser's own time zone.
function localValue(value) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function utcValue(value, original) {
  // Keep seconds, milliseconds and the original offset choice on unchanged edits.
  if (original && value === localValue(original)) return original;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || localValue(date) !== value) {
    throw new Error('Choose a valid local date and time.');
  }
  return date.toISOString();
}

export async function eventEditor(id) {
  const event = id ? (await api('/events/' + id)).event : {};
  if (event.status === 'cancelled') return empty('Event cancelled', 'This event cannot be edited.', back());
  const errors = alertBox();
  const submit = el('button', { class: 'primary' }, id ? 'Save changes' : 'Create event');
  const minimum = Math.max(1, event.active_registrations || 0);
  const textInput = (name, maxlength) => input(name, { maxlength, value: event[name] || '' });
  const dateInput = name => input(name, { type: 'datetime-local', value: localValue(event[name]) });
  const form = el('form', { class: 'panel editor stack' },
    field('Title', textInput('title', 160)),
    field('Description', el('textarea', { id: 'description', name: 'description', required: true,
      rows: 4, maxlength: 4000 }, event.description || '')),
    box('pair', field('Category', textInput('category', 60)), field('Venue', textInput('venue', 200))),
    box('pair', field('Start date and time', dateInput('starts_at')), field('End date and time', dateInput('ends_at'))),
    el('small', {}, 'Local time zone · ' + Intl.DateTimeFormat().resolvedOptions().timeZone),
    field('Capacity', input('capacity', { type: 'number', value: event.capacity, min: minimum, step: 1 }),
      id && 'Current active registrations: ' + event.active_registrations),
    errors, box('actions', submit, link('admin', 'outline', 'Discard changes')));
  form.addEventListener('submit', e => {
    e.preventDefault();
    busy(submit, async () => {
      const body = Object.fromEntries(new FormData(form));
      body.capacity = Number(body.capacity);
      if (!Number.isSafeInteger(body.capacity) || body.capacity < minimum) throw new Error('Invalid capacity.');
      body.starts_at = utcValue(body.starts_at, event.starts_at);
      body.ends_at = utcValue(body.ends_at, event.ends_at);
      if (body.ends_at <= body.starts_at) throw new Error('The end time must be after the start time.');
      if (id) {
        for (const key of Object.keys(body)) if (body[key] === event[key]) delete body[key];
        if (!Object.keys(body).length) throw new Error('Make a change before saving.');
      }
      await api('/admin/events' + (id ? '/' + id : ''), id ? 'PATCH' : 'POST', body);
      notify(id ? 'Event updated.' : 'Event created.');
      location.hash = 'admin';
    }, errors);
  });
  return box('page narrow', back(), el('h1', {}, id ? 'Edit event' : 'Create event'), form);
}
