/*!
 * Minimal theme & texture switcher for Wabi CSS
 * Derived from the minimal theme switcher example of Pico CSS (https://picocss.com)
 * MIT License - Copyright 2019-2023 Pico
 */
(() => {
  const THEME_STORAGE_KEY = 'wabiPreferredColorScheme';
  const TEXTURE_STORAGE_KEY = 'wabiPreferredTexture';

  // Japanese to match the site; the trigger shows the current choice so it
  // is visible without opening the menu.
  const THEME_LABELS = {
    auto: 'テーマ：自動',
    light: 'テーマ：ライト',
    dark: 'テーマ：ダーク',
  };

  const TEXTURE_LABELS = {
    none: '質感：なし',
    paper: '質感：紙（墨）',
    washi: '質感：和紙',
  };

  // Supports both the menu-button markup (trigger with aria-controls, items
  // with role="menuitemradio") and the older details.dropdown markup.
  const syncMenuUI = (selector, attr, activeValue, labels) => {
    const menu = document.querySelector(selector);
    if (!menu) return;
    const trigger =
      (menu.id &&
        document.querySelector(`[aria-controls="${menu.id}"]`)) ||
      menu.querySelector('summary');
    const labelTarget =
      trigger?.querySelector('[data-switcher-label]') || trigger;
    if (labelTarget && labels[activeValue]) {
      labelTarget.textContent = labels[activeValue];
    }
    menu.querySelectorAll(`[${attr}]`).forEach((el) => {
      const isActive = el.getAttribute(attr) === activeValue;
      if (el.getAttribute('role') === 'menuitemradio') {
        el.setAttribute('aria-checked', isActive ? 'true' : 'false');
      } else if (isActive) {
        el.setAttribute('aria-current', 'true');
      } else {
        el.removeAttribute('aria-current');
      }
    });
  };

  // details.dropdown needs closing by hand; the menu button closes itself
  // (wabi-apg.js) and returns focus to its trigger.
  const closeDetailsMenu = (item, selector) => {
    const menu = item.closest(selector);
    if (menu instanceof HTMLDetailsElement) {
      menu.removeAttribute('open');
      menu.querySelector('summary')?.focus();
    }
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
      closeDetailsMenu(themeBtn, '#theme-switcher');
      return;
    }

    const textureBtn = target.closest('[data-texture-switcher]');
    if (textureBtn) {
      event.preventDefault();
      applyTexture(textureBtn.getAttribute('data-texture-switcher') || 'none');
      closeDetailsMenu(textureBtn, '#texture-switcher');
    }
  });
})();
