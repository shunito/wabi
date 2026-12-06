/*!
 * Minimal theme switcher for Wabi CSS
 */
(() => {
  const STORAGE_KEY = 'wabiPreferredColorScheme';
  const menu = document.querySelector('#theme-switcher');
  const buttons = document.querySelectorAll('[data-theme-switcher]');

  const applyTheme = (scheme) => {
    if (scheme === 'light' || scheme === 'dark') {
      document.documentElement.setAttribute('data-theme', scheme);
      try {
        window.localStorage.setItem(STORAGE_KEY, scheme);
      } catch {
        // Ignore storage errors
      }
      return;
    }

    document.documentElement.removeAttribute('data-theme');
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.setAttribute('data-theme', saved);
    }
  } catch {
    // Ignore storage errors
  }

  buttons.forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      applyTheme(button.getAttribute('data-theme-switcher') || 'auto');
      if (menu) {
        menu.removeAttribute('open');
        menu.querySelector('summary')?.focus();
      }
    });
  });
})();
