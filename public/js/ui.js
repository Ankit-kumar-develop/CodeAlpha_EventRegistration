// Dynamic text goes through DOM text nodes. Markup always comes from this app.
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (typeof value === 'function') node.addEventListener(key, value);
    else if (value !== false && value != null) node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter(child => child != null && child !== false));
  return node;
}

export const box = (name, ...children) => el('div', { class: name }, ...children);
export const link = (href, name, ...children) => el('a', { href: '#' + href, class: name }, ...children);
export const button = (name, click, ...children) => el('button', { type: 'button', class: name, click }, ...children);
export const input = (name, attrs) => el('input', { name, id: name, required: true, ...attrs });
export const field = (label, control, hint) => box('field', el('label', { for: control.id }, label),
  control, hint && el('small', {}, hint));

const paths = {
  compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 8l-3 5-5 3 3-5z',
  moon: 'M21 14A9 9 0 0 1 10 3a9.5 9.5 0 1 0 11 11Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
  all: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  hackathon: 'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
  seminar: 'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5 10v1a7 7 0 0 0 14 0v-1M12 18v4M9 22h6',
  workshop: 'M14 6l4 4M4 16L17 3l4 4L8 20l-6 2zM3 4l5 5M14 15l6 6 2-2-6-6M2 3l2-2 6 6',
  cultural: 'M9 18V5l12-3v13M9 18a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0M21 15a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0',
  filters: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  down: 'M6 9l6 6 6-6', arrow: 'M4 12h16m-6-6 6 6-6 6', back: 'M20 12H4m6-6-6 6 6 6',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18M7 14h2m3 0h4',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  pin: 'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  people: 'M15 21v-2q0-4-4-4H6q-4 0-4 4v2M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4a3.5 3.5 0 0 1 0 7m2 4q4 0 4 4v2',
  ticket: 'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM15 6v2m0 3v2m0 3v2',
  eye: 'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  hide: 'M3 3l18 18M9 5q7-2 13 7l-3 4M5 8l-3 4q5 9 14 6',
  plus: 'M12 4v16M4 12h16', check: 'M4 12l5 5L20 6',
  logout: 'M10 4H4v16h6M9 12h13m-5-5 5 5-5 5',
};

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', paths[name] || paths.calendar);
  svg.append(path);
  return svg;
}

let timer;
export function notify(message) {
  const region = document.querySelector('#notice');
  region.textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => { region.textContent = ''; }, 5000);
}

export const loading = () => el('p', { class: 'loading', role: 'status' }, 'Loading…');
export const empty = (title, copy, action) => box('empty', icon('calendar'), el('h2', {}, title), el('p', {}, copy), action);
export const errorPanel = (error, retry) => empty('Something went wrong', error.message, button('outline', retry, 'Try again'));
export const alertBox = () => el('p', { role: 'alert', class: 'error' });

export async function busy(control, work, errors) {
  if (control.disabled) return;
  control.disabled = true;
  control.setAttribute('aria-busy', 'true');
  if (errors) errors.textContent = '';
  try {
    await work();
  } catch (error) {
    if (errors && errors.isConnected) errors.textContent = error.message;
    else if (control.isConnected) notify(error.message);
  } finally {
    control.disabled = false;
    control.removeAttribute('aria-busy');
  }
}

export function confirmAction(title, body, action) {
  return new Promise(resolve => {
    const dialog = el('dialog', { 'aria-labelledby': 'prompt', 'aria-describedby': 'question' },
      el('h2', { id: 'prompt' }, title), el('p', { id: 'question' }, body),
      box('actions', button('outline', () => dialog.close(), 'Go back'),
        button('danger', () => dialog.close('yes'), action)));
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

export const day = value => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const time = value => new Date(value).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export function hours(event) {
  const same = day(event.starts_at) === day(event.ends_at);
  return time(event.starts_at) + ' – ' + (same ? '' : day(event.ends_at) + ', ') + time(event.ends_at);
}
export function status(event) {
  if (event.status === 'cancelled') return 'Cancelled';
  if (Date.parse(event.ends_at) <= Date.now()) return 'Ended';
  return event.remaining_seats ? 'Open' : 'Full';
}
export const badge = label => el('span', { class: 'badge ' + label.toLowerCase() }, label);
export const meta = (symbol, value) => box('meta', icon(symbol), el('span', {}, value));
export const categoryKey = value => ['hackathon', 'seminar', 'workshop', 'cultural'].includes(value.toLowerCase())
  ? value.toLowerCase() : 'campus';
export const art = category => el('img', {
  src: '/assets/' + categoryKey(category) + '.svg', alt: '', class: 'art',
  error(e) { if (!e.target.src.endsWith('campus.svg')) e.target.src = '/assets/campus.svg'; },
});
