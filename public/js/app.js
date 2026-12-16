import { currentUser, restore, api } from './api.js';
import { el, button, link, icon, notify, loading, empty, errorPanel, busy } from './ui.js';
import { catalog } from './catalog.js';
import { authForm } from './auth.js';
import { details, mine } from './participant.js';
import { dashboard, participants, eventEditor } from './admin.js';

const main = document.querySelector('main');
let revision = 0;
let ready = false;

function route() {
  return location.hash.slice(1).split('?')[0] || 'explore';
}

function returnEvent() {
  const id = route().match(/^events\/(\d+)$/)?.[1] ||
    new URLSearchParams(location.hash.split('?')[1]).get('event');
  return /^[1-9]\d*$/.test(id) ? id : null;
}

function themeControl() {
  const root = document.documentElement;
  const toggle = button('icon theme', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch { /* In-memory preference only. */ }
    update();
  });
  function update() {
    const dark = root.dataset.theme === 'dark';
    toggle.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
    toggle.setAttribute('aria-label', toggle.title);
    toggle.replaceChildren(icon(dark ? 'sun' : 'moon'));
  }
  update();
  return toggle;
}

function header() {
  const user = currentUser();
  const nav = document.querySelector('#nav');
  const account = document.querySelector('#account');
  nav.replaceChildren(link('explore', '', icon('compass'), 'Explore'));
  if (user?.role === 'admin') nav.append(link('admin', '', icon('all'), 'Dashboard'));
  if (user?.role === 'participant') nav.append(link('registrations', '', icon('ticket'), 'My registrations'));
  for (const item of nav.children) {
    if (location.hash.startsWith(item.hash) || (!location.hash && item.hash === '#explore')) {
      item.setAttribute('aria-current', 'page');
    }
  }
  account.replaceChildren(themeControl());
  if (!user) {
    const suffix = returnEvent() ? '?event=' + returnEvent() : '';
    account.append(link('login' + suffix, 'login', 'Log in'), link('signup' + suffix, 'primary', 'Sign up'));
    return;
  }
  const logout = button('outline', () => busy(logout, async () => {
    await api('/auth/logout', 'POST');
    notify('Logged out.');
    if (location.hash === '#explore') render();
    else location.replace('#explore');
  }), icon('logout'), 'Log out');
  account.append(el('span', { class: 'username' }, user.name), logout);
}

async function screen(path, refresh) {
  const user = currentUser();
  if (path === 'login' || path === 'signup') {
    if (!user) return authForm(path === 'signup', returnEvent());
    location.replace(user.role === 'admin' ? '#admin' : '#explore');
    return loading();
  }
  if (path === 'explore') return catalog();
  const detail = path.match(/^events\/([1-9]\d*)$/);
  if (detail) return details(detail[1], refresh);
  if (!user) return authForm(false);
  if (path === 'registrations' && user.role === 'participant') return mine(refresh);
  if (user.role === 'admin') {
    if (path === 'admin') return dashboard(refresh);
    if (path === 'admin/new') return eventEditor();
    const match = path.match(/^admin\/([1-9]\d*)\/(edit|participants)$/);
    if (match) return match[2] === 'edit' ? eventEditor(match[1]) : participants(match[1]);
  }
  return empty('Page unavailable', 'This page is unavailable for your account.', link('explore', 'primary', 'Explore events'));
}

async function render() {
  const version = ++revision;
  document.querySelector('dialog')?.close();
  main.replaceChildren(loading());
  try {
    if (!ready) {
      await Promise.all([api('/health'), restore()]);
      ready = true;
    }
    if (version !== revision) return;
    header();
    const view = await screen(route(), () => { if (version === revision) render(); });
    if (version !== revision) return;
    main.replaceChildren(view);
    document.title = (main.querySelector('h1')?.textContent || 'Events') + ' | EventFlow';
  } catch (error) {
    if (version === revision) main.replaceChildren(errorPanel(error, render));
  }
  if (version === revision) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}

document.querySelector('.skip').addEventListener('click', e => {
  e.preventDefault();
  main.focus();
});
window.addEventListener('session-ended', () => {
  const id = returnEvent();
  notify('Your session expired or changed. Log in again to continue.');
  location.replace('#login' + (id ? '?event=' + id : ''));
});
window.addEventListener('hashchange', render);
window.addEventListener('pageshow', e => {
  if (e.persisted) { ready = false; render(); }
});
render();
