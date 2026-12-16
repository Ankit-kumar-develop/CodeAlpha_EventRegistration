import { api } from './api.js';
import { el, box, link, input, field, icon, button, alertBox, busy, notify } from './ui.js';

function passwordField(name, label, signup) {
  const control = input(name, { type: 'password', minlength: 12, maxlength: 128,
    autocomplete: signup ? 'new-password' : 'current-password' });
  const toggle = button('icon reveal', () => {
    control.type = control.type === 'password' ? 'text' : 'password';
    update();
  });
  function update() {
    const visible = control.type === 'text';
    toggle.setAttribute('aria-label', (visible ? 'Hide ' : 'Show ') + label.toLowerCase());
    toggle.replaceChildren(icon(visible ? 'hide' : 'eye'));
  }
  update();
  return box('field', el('label', { for: name }, label), box('password', control, toggle),
    signup && name === 'password' && el('small', {}, 'Use 12–128 characters.'));
}

export function authForm(signup, eventId) {
  const suffix = eventId ? '?event=' + eventId : '';
  const submit = el('button', { class: 'primary' }, signup ? 'Create account' : 'Log in', icon('arrow'));
  const errors = alertBox();
  const form = el('form', { class: 'stack' },
    signup && field('Full name', input('name', { autocomplete: 'name', maxlength: 100 })),
    field('Email address', input('email', { type: 'email', autocomplete: 'username', maxlength: 254 })),
    passwordField('password', 'Password', signup),
    signup && passwordField('confirm', 'Confirm password', true),
    errors, submit);
  form.addEventListener('submit', e => {
    e.preventDefault();
    busy(submit, async () => {
      const { name, email, password, confirm } = Object.fromEntries(new FormData(form));
      if (signup && password !== confirm) throw new Error('Passwords do not match.');
      if (signup) await api('/auth/register', 'POST', { name, email, password });
      let user;
      try {
        ({ user } = await api('/auth/login', 'POST', { email, password }));
      } catch (error) {
        if (!signup) throw error;
        notify('Account created. Please log in to continue.');
        location.replace('#login' + suffix);
        return;
      }
      form.reset();
      notify(signup ? 'Account created. Welcome to EventFlow!' : 'You’re logged in.');
      location.replace('#' + (eventId ? 'events/' + eventId : user.role === 'admin' ? 'admin' : 'explore'));
    }, errors);
  });
  return box('auth panel', box('auth-art'), box('auth-copy',
    el('h1', {}, signup ? 'Create your account' : 'Welcome back'),
    el('p', {}, signup ? 'Sign up to register for campus events.' : 'Log in to your EventFlow account.'),
    form, el('p', { class: 'switch' }, signup ? 'Already have an account? ' : 'New to EventFlow? ',
      link((signup ? 'login' : 'signup') + suffix, 'text-link', signup ? 'Log in' : 'Sign up'))));
}
