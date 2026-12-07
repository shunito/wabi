/*!
 * Minimal theme & texture switcher for Wabi CSS
 */
(() => {
  const THEME_STORAGE_KEY = 'wabiPreferredColorScheme';
  const TEXTURE_STORAGE_KEY = 'wabiPreferredTexture';

  const THEME_LABELS = {
    auto: 'Theme',
    light: 'Theme: Light',
    dark: 'Theme: Dark',
  };

  const TEXTURE_LABELS = {
    none: 'Texture',
    paper: 'Texture: Paper',
    washi: 'Texture: Washi',
  };

  const syncMenuUI = (selector, attr, activeValue, labels) => {
    const menu = document.querySelector(selector);
    if (!menu) return;
    const summary = menu.querySelector('summary');
    if (summary && labels[activeValue]) {
      summary.textContent = labels[activeValue];
    }
    menu.querySelectorAll(`[${attr}]`).forEach((el) => {
      if (el.getAttribute(attr) === activeValue) {
        el.setAttribute('aria-current', 'true');
      } else {
        el.removeAttribute('aria-current');
      }
    });
  };

  const applyTheme = (scheme, persist = true) => {
    const normalized = scheme === 'light' || scheme === 'dark' ? scheme : 'auto';
    if (normalized === 'light' || normalized === 'dark') {
      document.documentElement.setAttribute('data-theme', normalized);
      if (persist) {
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
        } catch {
          // Ignore storage errors
        }
      }
    } else {
      document.documentElement.removeAttribute('data-theme');
      if (persist) {
        try {
          window.localStorage.removeItem(THEME_STORAGE_KEY);
        } catch {
          // Ignore storage errors
        }
      }
    }
    syncMenuUI('#theme-switcher', 'data-theme-switcher', normalized, THEME_LABELS);
  };

  const applyTexture = (texture, persist = true) => {
    const normalized =
      texture === 'paper' || texture === 'washi' ? texture : 'none';
    if (document.body) {
      document.body.classList.remove('bg-paper', 'bg-washi');
      if (normalized === 'paper') {
        document.body.classList.add('bg-paper');
      } else if (normalized === 'washi') {
        document.body.classList.add('bg-washi');
      }
    }

    if (persist) {
      try {
        if (normalized === 'none') {
          window.localStorage.removeItem(TEXTURE_STORAGE_KEY);
        } else {
          window.localStorage.setItem(TEXTURE_STORAGE_KEY, normalized);
        }
      } catch {
        // Ignore storage errors
      }
    }
    syncMenuUI(
      '#texture-switcher',
      'data-texture-switcher',
      normalized,
      TEXTURE_LABELS
    );
  };

  const restorePreferences = () => {
    let savedTheme = 'auto';
    try {
      const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (storedTheme === 'light' || storedTheme === 'dark') {
        savedTheme = storedTheme;
      }
    } catch {
      // Ignore storage errors
    }
    applyTheme(savedTheme, false);

    let savedTexture = 'none';
    try {
      const storedTexture = window.localStorage.getItem(TEXTURE_STORAGE_KEY);
      if (storedTexture === 'paper' || storedTexture === 'washi') {
        savedTexture = storedTexture;
      }
    } catch {
      // Ignore storage errors
    }
    applyTexture(savedTexture, false);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', restorePreferences);
  } else {
    restorePreferences();
  }

  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const themeBtn = target.closest('[data-theme-switcher]');
    if (themeBtn) {
      event.preventDefault();
      applyTheme(themeBtn.getAttribute('data-theme-switcher') || 'auto');
      const menu = themeBtn.closest('#theme-switcher');
      if (menu) {
        menu.removeAttribute('open');
        menu.querySelector('summary')?.focus();
      }
      return;
    }

    const textureBtn = target.closest('[data-texture-switcher]');
    if (textureBtn) {
      event.preventDefault();
      applyTexture(textureBtn.getAttribute('data-texture-switcher') || 'none');
      const menu = textureBtn.closest('#texture-switcher');
      if (menu) {
        menu.removeAttribute('open');
        menu.querySelector('summary')?.focus();
      }
    }
  });
})();
