// Set the theme before the first paint. Storage is optional in private windows.
try {
  if (localStorage.getItem('theme') === 'dark') document.documentElement.dataset.theme = 'dark';
} catch { /* Use the default light theme. */ }
