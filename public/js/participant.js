import { api, currentUser } from './api.js';
import { el, box, link, button, icon, art, meta, badge, status, day, hours, empty, notify,
  confirmAction, busy, alertBox } from './ui.js';

async function myRegistrations() {
  return (await api('/registrations/me')).registrations;
}

export async function details(id, refresh) {
  const user = currentUser();
  const [{ event }, registrations] = await Promise.all([
    api('/events/' + id), user?.role === 'participant' ? myRegistrations() : [],
  ]);
  const existing = registrations.find(row => row.event_id === event.id);
  const state = status(event);
  const errors = alertBox();
  let action;
  if (user?.role === 'admin') {
    action = link('admin/' + id + '/participants', 'primary', 'View participants', icon('arrow'));
  } else if (existing?.status === 'active') {
    action = link('registrations', 'primary', icon('check'), 'Registered · Manage');
  } else if (state !== 'Open') {
    action = el('button', { class: 'outline', disabled: true }, 'Registration closed');
  } else if (!user) {
    action = link('login?event=' + id, 'primary', 'Log in to register', icon('arrow'));
  } else {
    action = button('primary', () => busy(action, async () => {
      try {
        await api('/events/' + id + '/register', 'POST');
        notify('Registration confirmed. Your seat is reserved.');
        refresh();
      } catch (error) {
        if (error.status !== 409) throw error;
        notify(error.message);
        refresh();
      }
    }, errors), icon('ticket'), existing ? 'Register again' : 'Register');
  }
  return box('page', link('explore', 'back', icon('back'), 'Explore events'),
    box('details panel', box('detail-image', art(event.category)),
      box('detail-copy', box('spread', el('span', { class: 'tag' }, event.category), badge(state)),
        el('h1', {}, event.title), meta('calendar', day(event.starts_at) + ' · ' + hours(event)),
        meta('pin', event.venue), el('p', { class: 'description' }, event.description),
        box('booking', meta('people', (['Ended', 'Cancelled'].includes(state) ? '0' : event.remaining_seats)
          + ' available / ' + event.capacity + (event.capacity === 1 ? ' seat' : ' seats')),
          existing?.status === 'cancelled' && el('small', {}, 'Your previous registration was cancelled.'),
          errors, action))));
}

export async function mine(refresh) {
  const registrations = await myRegistrations();
  function row(item) {
    const active = item.status === 'active';
    const cancel = button('outline red', async () => {
      if (!await confirmAction('Cancel registration?', 'Your seat for “' + item.title + '” will be released.', 'Cancel registration')) return;
      busy(cancel, async () => {
        await api('/registrations/' + item.id, 'DELETE');
        notify('Registration cancelled. Your seat has been released.');
        refresh();
      });
    }, 'Cancel registration');
    return el('article', { class: 'panel registration' },
      box('record', badge(active ? 'Active' : 'Cancelled'), el('h2', {}, item.title),
        meta('calendar', day(item.starts_at) + ' · ' + hours(item)), meta('pin', item.venue),
        item.event_status === 'cancelled' && el('small', {}, 'Event cancelled by the organizer.')),
      box('actions', link('events/' + item.event_id, 'outline', 'View details'), active && cancel));
  }
  return box('page', el('h1', {}, 'My registrations'),
    registrations.length ? box('stack', registrations.map(row))
      : empty('No registrations yet', 'Find an event and reserve a seat.', link('explore', 'primary', 'Explore events')));
}
