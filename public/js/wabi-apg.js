/*!
 * Wabi CSS — Lightweight Reference APG Helper (Zero-dependency Vanilla JS)
 * Patterns:
 *   Tooltip (Popover), Tabs, Menu Button, Toggle Button, Switch (button),
 *   Mixed Checkbox, Combobox, Listbox, Toolbar, Tree View
 */
(() => {
  'use strict';

  let idCounter = 0;

  const nextId = (prefix) => {
    idCounter += 1;
    return `${prefix}-${idCounter}`;
  };

  const isDisabled = (el) =>
    el.getAttribute('aria-disabled') === 'true' || Boolean(el.disabled);

  const ensureId = (el, prefix) => {
    if (!el.id) {
      el.id = nextId(prefix);
    }
    return el.id;
  };

  // 1. Tooltip (APG + WCAG 1.4.13 Hoverable / Dismissible)
  const initTooltips = (root) => {
    const doc = root.ownerDocument || document;
    root.querySelectorAll('[data-tooltip-target]').forEach((trigger) => {
      if (trigger.dataset.wabiApgInit === 'true') return;
      const tipId = trigger.getAttribute('data-tooltip-target');
      const tooltip = tipId ? doc.getElementById(tipId) : null;
      if (!tooltip || typeof tooltip.showPopover !== 'function') return;

      trigger.dataset.wabiApgInit = 'true';

      if (!trigger.style.anchorName) {
        const anchor = nextId('--wabi-tip-anchor');
        trigger.style.anchorName = anchor;
        tooltip.style.positionAnchor = anchor;
      }

      let closeTimer = null;
      let dismissedByEsc = false;

      const cancelClose = () => {
        if (closeTimer !== null) {
          clearTimeout(closeTimer);
          closeTimer = null;
        }
      };

      const openTip = () => {
        cancelClose();
        if (dismissedByEsc) return;
        if (!tooltip.matches(':popover-open')) {
          tooltip.showPopover();
        }
      };

      const scheduleClose = () => {
        cancelClose();
        closeTimer = setTimeout(() => {
          if (tooltip.matches(':popover-open')) {
            tooltip.hidePopover();
          }
        }, 120);
      };

      trigger.addEventListener('mouseenter', () => {
        dismissedByEsc = false;
        openTip();
      });
      trigger.addEventListener('mouseleave', scheduleClose);
      trigger.addEventListener('focusin', () => {
        dismissedByEsc = false;
        openTip();
      });
      trigger.addEventListener('focusout', scheduleClose);

      tooltip.addEventListener('mouseenter', cancelClose);
      tooltip.addEventListener('mouseleave', scheduleClose);

      trigger.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && tooltip.matches(':popover-open')) {
          e.stopPropagation();
          dismissedByEsc = true;
          cancelClose();
          tooltip.hidePopover();
        }
      });
    });
  };

  // 2. Tabs (Roving Tabindex, ArrowLeft/Right or Up/Down, Home/End, Auto/Manual)
  const initTabs = (root) => {
    root
      .querySelectorAll('[data-apg-tabs], .tabs:has(> [role="tablist"])')
      .forEach((container) => {
        if (container.dataset.wabiApgInit === 'true') return;
        const tablist = container.querySelector(':scope > [role="tablist"]');
        if (!tablist) return;

        container.dataset.wabiApgInit = 'true';

        const isVertical = tablist.getAttribute('aria-orientation') === 'vertical';
        const isManual = container.getAttribute('data-activation') === 'manual';
        const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
        const enabledTabs = tabs.filter((tab) => !isDisabled(tab));
        const panels = Array.from(container.querySelectorAll('[role="tabpanel"]'));

        const activateTab = (tab) => {
          if (!tab || isDisabled(tab)) return;
          tabs.forEach((t) => {
            const selected = t === tab;
            t.setAttribute('aria-selected', String(selected));
            t.setAttribute('tabindex', selected ? '0' : '-1');
          });
          const targetId = tab.getAttribute('aria-controls');
          panels.forEach((panel) => {
            panel.hidden = panel.id !== targetId;
          });
        };

        const focusTab = (tab) => {
          if (!tab) return;
          tabs.forEach((t) => t.setAttribute('tabindex', t === tab ? '0' : '-1'));
          tab.focus();
          if (!isManual) {
            activateTab(tab);
          }
        };

        tabs.forEach((tab) => {
          tab.addEventListener('click', () => {
            if (isDisabled(tab)) return;
            activateTab(tab);
            tab.focus();
          });

          tab.addEventListener('keydown', (e) => {
            const idx = enabledTabs.indexOf(tab);
            if (idx === -1) return;
            const prevKey = isVertical ? 'ArrowUp' : 'ArrowLeft';
            const nextKey = isVertical ? 'ArrowDown' : 'ArrowRight';

            if (e.key === prevKey) {
              e.preventDefault();
              focusTab(
                enabledTabs[(idx - 1 + enabledTabs.length) % enabledTabs.length]
              );
            } else if (e.key === nextKey) {
              e.preventDefault();
              focusTab(enabledTabs[(idx + 1) % enabledTabs.length]);
            } else if (e.key === 'Home') {
              e.preventDefault();
              focusTab(enabledTabs[0]);
            } else if (e.key === 'End') {
              e.preventDefault();
              focusTab(enabledTabs[enabledTabs.length - 1]);
            } else if (isManual && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              activateTab(tab);
            }
          });
        });
      });
  };

  // 3. Menu Button (Popover + Anchor Positioning + Keyboard Navigation)
  const initMenuButtons = (root) => {
    const doc = root.ownerDocument || document;
    root
      .querySelectorAll('[aria-haspopup="menu"][aria-controls]')
      .forEach((btn) => {
        if (btn.dataset.wabiApgInit === 'true') return;
        const menuId = btn.getAttribute('aria-controls');
        const menu = menuId ? doc.getElementById(menuId) : null;
        if (!menu || typeof menu.showPopover !== 'function') return;

        btn.dataset.wabiApgInit = 'true';

        if (!btn.style.anchorName) {
          const anchor = nextId('--wabi-menu-anchor');
          btn.style.anchorName = anchor;
          menu.style.positionAnchor = anchor;
        }

        const items = Array.from(
          menu.querySelectorAll(
            '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]'
          )
        );
        const enabledItems = items.filter((item) => !isDisabled(item));

        const isOpen = () => btn.getAttribute('aria-expanded') === 'true';

        const openMenu = (focusTarget) => {
          if (!menu.matches(':popover-open')) {
            menu.showPopover();
          }
          btn.setAttribute('aria-expanded', 'true');
          const target =
            focusTarget === 'last'
              ? enabledItems[enabledItems.length - 1]
              : enabledItems[0];
          if (target) target.focus();
        };

        const closeMenu = (restoreFocus) => {
          if (menu.matches(':popover-open')) {
            menu.hidePopover();
          }
          btn.setAttribute('aria-expanded', 'false');
          if (restoreFocus) btn.focus();
        };

        btn.addEventListener('click', () => {
          if (isOpen()) {
            closeMenu(false);
          } else {
            openMenu('first');
          }
        });

        btn.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openMenu('first');
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            openMenu('last');
          }
        });

        menu.addEventListener('keydown', (e) => {
          const active = doc.activeElement;
          const idx = enabledItems.indexOf(active);

          if (e.key === 'ArrowDown') {
            e.preventDefault();
            const next = enabledItems[(idx + 1) % enabledItems.length];
            if (next) next.focus();
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            const prev =
              enabledItems[(idx - 1 + enabledItems.length) % enabledItems.length];
            if (prev) prev.focus();
          } else if (e.key === 'Home') {
            e.preventDefault();
            if (enabledItems[0]) enabledItems[0].focus();
          } else if (e.key === 'End') {
            e.preventDefault();
            if (enabledItems[enabledItems.length - 1]) {
              enabledItems[enabledItems.length - 1].focus();
            }
          } else if (e.key === 'Escape') {
            e.preventDefault();
            closeMenu(true);
          } else if (e.key === 'Tab') {
            closeMenu(false);
          } else if (
            e.key.length === 1 &&
            !e.ctrlKey &&
            !e.metaKey &&
            !e.altKey
          ) {
            const ch = e.key.toLowerCase();
            const start = idx >= 0 ? idx + 1 : 0;
            for (let i = 0; i < enabledItems.length; i += 1) {
              const candidate = enabledItems[(start + i) % enabledItems.length];
              const label = (candidate.textContent || '').trim().toLowerCase();
              if (label.startsWith(ch)) {
                candidate.focus();
                break;
              }
            }
          }
        });

        items.forEach((item) => {
          item.addEventListener('click', () => {
            if (isDisabled(item)) return;
            closeMenu(true);
          });
        });

        doc.addEventListener('pointerdown', (e) => {
          if (!isOpen()) return;
          if (!menu.contains(e.target) && !btn.contains(e.target)) {
            closeMenu(false);
          }
        });
      });
  };

  // 4. Toggle Buttons ([aria-pressed]) & button[role="switch"] ([aria-checked])
  const initToggleButtons = (root) => {
    root
      .querySelectorAll(
        '[data-apg-toggle][aria-pressed], button[role="switch"][aria-checked]'
      )
      .forEach((el) => {
        if (el.dataset.wabiApgInit === 'true') return;
        el.dataset.wabiApgInit = 'true';

        const attr =
          el.getAttribute('role') === 'switch' ? 'aria-checked' : 'aria-pressed';

        el.addEventListener('click', () => {
          if (isDisabled(el)) return;
          const next = el.getAttribute(attr) !== 'true';
          el.setAttribute(attr, String(next));
        });
      });
  };

  // 5. Tri-state (Mixed) Checkboxes ([data-apg-mixed-group])
  const initMixedCheckboxes = (root) => {
    root.querySelectorAll('[data-apg-mixed-group]').forEach((group) => {
      if (group.dataset.wabiApgInit === 'true') return;
      const parent = group.querySelector('[data-apg-mixed-parent]');
      const children = Array.from(
        group.querySelectorAll(
          'input[type="checkbox"]:not([data-apg-mixed-parent])'
        )
      );
      if (!parent || !children.length) return;

      group.dataset.wabiApgInit = 'true';
      // A native checkbox already exposes its mixed state through `indeterminate`;
      // ARIA in HTML says authors should not add aria-checked to it, since it can contradict the native state.
      parent.removeAttribute('aria-checked');

      const syncParent = () => {
        const checkedCount = children.filter((c) => c.checked).length;
        if (checkedCount === 0) {
          parent.checked = false;
          parent.indeterminate = false;
        } else if (checkedCount === children.length) {
          parent.checked = true;
          parent.indeterminate = false;
        } else {
          parent.checked = false;
          parent.indeterminate = true;
        }
      };

      syncParent();

      parent.addEventListener('change', () => {
        const targetState = parent.checked;
        children.forEach((c) => {
          c.checked = targetState;
        });
        parent.indeterminate = false;
      });

      children.forEach((child) => {
        child.addEventListener('change', syncParent);
      });
    });
  };

  // 6. Combobox (.combobox with aria-autocomplete="list" & aria-activedescendant)
  const initComboboxes = (root) => {
    const doc = root.ownerDocument || document;
    root.querySelectorAll('.combobox').forEach((box) => {
      if (box.dataset.wabiApgInit === 'true') return;
      const input = box.querySelector('input[role="combobox"]');
      const toggle = box.querySelector('.combobox-toggle');
      const listboxId = input?.getAttribute('aria-controls');
      const listbox = listboxId ? doc.getElementById(listboxId) : null;
      if (!input || !listbox) return;

      box.dataset.wabiApgInit = 'true';

      const options = Array.from(listbox.querySelectorAll('[role="option"]'));
      options.forEach((opt) => ensureId(opt, 'wabi-combo-opt'));
      const emptyEl = listbox.querySelector('.combobox-empty');

      const setActive = (opt) => {
        options.forEach((o) => o.removeAttribute('data-active'));
        if (opt) {
          opt.setAttribute('data-active', 'true');
          input.setAttribute('aria-activedescendant', opt.id);
          const optTop = opt.offsetTop;
          const optBottom = optTop + opt.offsetHeight;
          if (optTop < listbox.scrollTop) {
            listbox.scrollTop = optTop;
          } else if (optBottom > listbox.scrollTop + listbox.clientHeight) {
            listbox.scrollTop = optBottom - listbox.clientHeight;
          }
        } else {
          input.removeAttribute('aria-activedescendant');
        }
      };

      const filterOptions = (query) => {
        const q = query.trim().toLowerCase();
        let visibleCount = 0;
        options.forEach((opt) => {
          const text = (opt.textContent || '').trim().toLowerCase();
          const matched = !q || text.includes(q);
          opt.hidden = !matched;
          if (matched) visibleCount += 1;
        });
        if (emptyEl) {
          emptyEl.hidden = visibleCount > 0;
        }
      };

      const getVisibleEnabled = () =>
        options.filter((opt) => !opt.hidden && !isDisabled(opt));

      const isOpen = () => input.getAttribute('aria-expanded') === 'true';

      const updateListboxPlacement = () => {
        const win = doc.defaultView || window;
        const rect = box.getBoundingClientRect();
        const spaceBelow = Math.floor(win.innerHeight - rect.bottom - 12);
        const spaceAbove = Math.floor(rect.top - 12);
        if (spaceBelow < 180 && spaceAbove > spaceBelow) {
          listbox.classList.add('is-above');
          listbox.style.maxBlockSize = `${Math.max(96, Math.min(240, spaceAbove))}px`;
        } else {
          listbox.classList.remove('is-above');
          if (spaceBelow < 240) {
            listbox.style.maxBlockSize = `${Math.max(96, spaceBelow)}px`;
          } else {
            listbox.style.removeProperty('max-block-size');
          }
        }
      };

      const setToggleLabel = (text) => {
        if (!toggle) return;
        const sr = toggle.querySelector('.sr-only, .visually-hidden');
        if (sr) {
          sr.textContent = text;
        } else {
          toggle.setAttribute('aria-label', text);
        }
      };

      const open = (showAll) => {
        filterOptions(showAll ? '' : input.value);
        updateListboxPlacement();
        listbox.hidden = false;
        input.setAttribute('aria-expanded', 'true');
        setToggleLabel('候補リストを閉じる');
      };

      const close = () => {
        listbox.hidden = true;
        listbox.classList.remove('is-above');
        listbox.style.removeProperty('max-block-size');
        input.setAttribute('aria-expanded', 'false');
        setActive(null);
        setToggleLabel('候補リストを開く');
      };

      const selectOption = (opt) => {
        if (!opt || isDisabled(opt)) return;
        options.forEach((o) => o.setAttribute('aria-selected', String(o === opt)));
        input.value = (opt.textContent || '').trim();
        close();
      };

      input.addEventListener('input', () => {
        open(false);
        setActive(null);
      });

      input.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (!isOpen()) open(false);
          const list = getVisibleEnabled();
          if (!list.length) return;
          const active = list.find((o) => o.getAttribute('data-active') === 'true');
          const idx = active ? list.indexOf(active) : -1;
          setActive(list[(idx + 1) % list.length]);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (!isOpen()) open(false);
          const list = getVisibleEnabled();
          if (!list.length) return;
          const active = list.find((o) => o.getAttribute('data-active') === 'true');
          const idx = active ? list.indexOf(active) : 0;
          setActive(list[(idx - 1 + list.length) % list.length]);
        } else if (e.key === 'Enter' && isOpen()) {
          const active = options.find((o) => o.getAttribute('data-active') === 'true');
          if (active && !isDisabled(active)) {
            e.preventDefault();
            selectOption(active);
          }
        } else if (e.key === 'Escape' && isOpen()) {
          e.preventDefault();
          close();
        }
      });

      if (toggle) {
        toggle.addEventListener('click', () => {
          if (isOpen()) {
            close();
          } else {
            open(true);
            input.focus();
          }
        });
      }

      options.forEach((opt) => {
        opt.addEventListener('click', () => {
          if (isDisabled(opt)) return;
          selectOption(opt);
          input.focus();
        });
      });

      doc.addEventListener('pointerdown', (e) => {
        if (isOpen() && !box.contains(e.target)) {
          close();
        }
      });
    });
  };

  // 7. Standalone Listbox ([role="listbox"][data-apg-listbox])
  const initListboxes = (root) => {
    root
      .querySelectorAll('[role="listbox"][data-apg-listbox]')
      .forEach((listbox) => {
        if (listbox.dataset.wabiApgInit === 'true') return;
        listbox.dataset.wabiApgInit = 'true';

        if (!listbox.hasAttribute('tabindex')) {
          listbox.setAttribute('tabindex', '0');
        }

        const isMulti = listbox.getAttribute('aria-multiselectable') === 'true';
        const options = Array.from(listbox.querySelectorAll('[role="option"]'));
        options.forEach((opt) => ensureId(opt, 'wabi-lb-opt'));
        const enabled = options.filter((opt) => !isDisabled(opt));

        const getActive = () =>
          enabled.find((o) => o.getAttribute('data-active') === 'true') ||
          enabled.find((o) => o.getAttribute('aria-selected') === 'true') ||
          enabled[0] ||
          null;

        const setActive = (opt, { scroll = true } = {}) => {
          options.forEach((o) => o.removeAttribute('data-active'));
          if (!opt) return;
          opt.setAttribute('data-active', 'true');
          listbox.setAttribute('aria-activedescendant', opt.id);
          if (scroll && listbox.scrollHeight > listbox.clientHeight) {
            const cRect = listbox.getBoundingClientRect();
            const oRect = opt.getBoundingClientRect();
            if (oRect.top < cRect.top) {
              listbox.scrollTop -= cRect.top - oRect.top;
            } else if (oRect.bottom > cRect.bottom) {
              listbox.scrollTop += oRect.bottom - cRect.bottom;
            }
          }
        };

        const selectSingle = (opt) => {
          if (!opt || isDisabled(opt)) return;
          options.forEach((o) =>
            o.setAttribute('aria-selected', String(o === opt))
          );
        };

        const toggleMulti = (opt) => {
          if (!opt || isDisabled(opt)) return;
          const next = opt.getAttribute('aria-selected') !== 'true';
          opt.setAttribute('aria-selected', String(next));
        };

        const initial = getActive();
        if (initial) setActive(initial, { scroll: false });

        options.forEach((opt) => {
          opt.addEventListener('click', () => {
            if (isDisabled(opt)) return;
            setActive(opt);
            if (isMulti) {
              toggleMulti(opt);
            } else {
              selectSingle(opt);
            }
            listbox.focus();
          });
        });

        listbox.addEventListener('keydown', (e) => {
          if (!enabled.length) return;
          const current = getActive();
          const idx = current ? enabled.indexOf(current) : 0;

          if (e.key === 'ArrowDown') {
            e.preventDefault();
            const next = enabled[(idx + 1) % enabled.length];
            setActive(next);
            if (!isMulti) selectSingle(next);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            const prev = enabled[(idx - 1 + enabled.length) % enabled.length];
            setActive(prev);
            if (!isMulti) selectSingle(prev);
          } else if (e.key === 'Home') {
            e.preventDefault();
            setActive(enabled[0]);
            if (!isMulti) selectSingle(enabled[0]);
          } else if (e.key === 'End') {
            e.preventDefault();
            const last = enabled[enabled.length - 1];
            setActive(last);
            if (!isMulti) selectSingle(last);
          } else if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            if (!current) return;
            if (isMulti) {
              toggleMulti(current);
            } else {
              selectSingle(current);
            }
          } else if (
            isMulti &&
            (e.ctrlKey || e.metaKey) &&
            e.key.toLowerCase() === 'a'
          ) {
            e.preventDefault();
            const allSelected = enabled.every(
              (o) => o.getAttribute('aria-selected') === 'true'
            );
            enabled.forEach((o) =>
              o.setAttribute('aria-selected', String(!allSelected))
            );
          }
        });
      });
  };

  // 8. Toolbar ([role="toolbar"] Roving Tabindex & ArrowLeft/Right)
  const initToolbars = (root) => {
    root.querySelectorAll('[role="toolbar"]').forEach((toolbar) => {
      if (toolbar.dataset.wabiApgInit === 'true') return;
      const items = Array.from(
        // A button-styled dropdown <summary> carries a class, not role="button".
        toolbar.querySelectorAll('button, a[href], [role="button"], summary.dropdown-button')
      ).filter((el) => !isDisabled(el));
      if (!items.length) return;

      toolbar.dataset.wabiApgInit = 'true';

      const currentZero =
        items.find((el) => el.getAttribute('tabindex') === '0') || items[0];
      items.forEach((el) =>
        el.setAttribute('tabindex', el === currentZero ? '0' : '-1')
      );

      const moveFocus = (target) => {
        if (!target) return;
        items.forEach((el) =>
          el.setAttribute('tabindex', el === target ? '0' : '-1')
        );
        target.focus();
      };

      toolbar.addEventListener('keydown', (e) => {
        const idx = items.indexOf(e.target);
        if (idx === -1) return;

        if (e.key === 'ArrowRight') {
          e.preventDefault();
          moveFocus(items[(idx + 1) % items.length]);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          moveFocus(items[(idx - 1 + items.length) % items.length]);
        } else if (e.key === 'Home') {
          e.preventDefault();
          moveFocus(items[0]);
        } else if (e.key === 'End') {
          e.preventDefault();
          moveFocus(items[items.length - 1]);
        }
      });
    });
  };

  // 9. Tree View ([role="tree"] / [role="treeitem"])
  const initTreeViews = (root) => {
    root.querySelectorAll('[role="tree"]').forEach((tree) => {
      if (tree.dataset.wabiApgInit === 'true') return;
      const allItems = Array.from(tree.querySelectorAll('[role="treeitem"]'));
      if (!allItems.length) return;

      tree.dataset.wabiApgInit = 'true';

      const initialFocus =
        allItems.find((item) => item.getAttribute('tabindex') === '0') ||
        allItems[0];
      allItems.forEach((item) =>
        item.setAttribute('tabindex', item === initialFocus ? '0' : '-1')
      );

      const getVisibleItems = () =>
        Array.from(tree.querySelectorAll('[role="treeitem"]')).filter((item) => {
          let p = item.parentElement;
          while (p && p !== tree) {
            if (p.matches('[role="group"][hidden]')) return false;
            p = p.parentElement;
          }
          return true;
        });

      const focusItem = (item) => {
        if (!item) return;
        allItems.forEach((el) =>
          el.setAttribute('tabindex', el === item ? '0' : '-1')
        );
        item.focus();
      };

      const selectItem = (item) => {
        if (!item) return;
        allItems.forEach((el) =>
          el.setAttribute('aria-selected', String(el === item))
        );
      };

      const setExpanded = (item, expanded) => {
        if (!item.hasAttribute('aria-expanded')) return;
        item.setAttribute('aria-expanded', String(expanded));
        const childGroup = item.querySelector(':scope > [role="group"]');
        if (childGroup) {
          childGroup.hidden = !expanded;
        }
      };

      allItems.forEach((item) => {
        const label = item.querySelector(':scope > .tree-label');
        const clickTarget = label || item;
        clickTarget.addEventListener('click', (e) => {
          e.stopPropagation();
          focusItem(item);
          selectItem(item);
          if (item.hasAttribute('aria-expanded')) {
            setExpanded(item, item.getAttribute('aria-expanded') !== 'true');
          }
        });
      });

      tree.addEventListener('keydown', (e) => {
        const item = e.target.closest('[role="treeitem"]');
        if (!item || !tree.contains(item)) return;

        const visible = getVisibleItems();
        const idx = visible.indexOf(item);
        if (idx === -1) return;

        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (idx + 1 < visible.length) focusItem(visible[idx + 1]);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (idx - 1 >= 0) focusItem(visible[idx - 1]);
        } else if (e.key === 'Home') {
          e.preventDefault();
          focusItem(visible[0]);
        } else if (e.key === 'End') {
          e.preventDefault();
          focusItem(visible[visible.length - 1]);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          if (item.getAttribute('aria-expanded') === 'false') {
            setExpanded(item, true);
          } else if (item.getAttribute('aria-expanded') === 'true') {
            const firstChild = item.querySelector(
              ':scope > [role="group"] > [role="treeitem"]'
            );
            if (firstChild) focusItem(firstChild);
          }
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          if (item.getAttribute('aria-expanded') === 'true') {
            setExpanded(item, false);
          } else {
            const parentItem = item.parentElement?.closest('[role="treeitem"]');
            if (parentItem && tree.contains(parentItem)) focusItem(parentItem);
          }
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectItem(item);
          if (item.hasAttribute('aria-expanded')) {
            setExpanded(item, item.getAttribute('aria-expanded') !== 'true');
          }
        }
      });
    });
  };

  // 10. Fallbacks for browsers without Invoker Commands or <dialog closedby>
  // Modals and drawers are opened with commandfor/command and closed with closedby, which are
  // newer than the rest of the framework's baseline. Without them the buttons do nothing, so the
  // helper reproduces just the dialog commands and light-dismiss rules. Both parts are skipped
  // when the browser implements the feature natively.
  const supportsInvokerCommands = 'commandForElement' in HTMLButtonElement.prototype;
  const supportsClosedBy = 'closedBy' in HTMLDialogElement.prototype;

  const initDialogFallbacks = () => {
    if (document.documentElement.dataset.wabiDialogFallback === 'true') return;
    document.documentElement.dataset.wabiDialogFallback = 'true';

    if (!supportsInvokerCommands) {
      document.addEventListener('click', (event) => {
        const invoker = event.target.closest?.('button[commandfor]');
        if (!invoker || isDisabled(invoker)) return;
        const target = document.getElementById(invoker.getAttribute('commandfor'));
        if (!(target instanceof HTMLDialogElement)) return;
        const command = invoker.getAttribute('command');
        if (command === 'show-modal' && !target.open) target.showModal();
        else if (command === 'close' && target.open) target.close(invoker.value);
        else if (command === 'request-close' && target.open) {
          if (typeof target.requestClose === 'function') target.requestClose(invoker.value);
          else target.close(invoker.value);
        }
      });
    }

    if (!supportsClosedBy) {
      // closedby="none" must not close on Esc; the cancel event is how Esc reaches a dialog.
      document.addEventListener(
        'cancel',
        (event) => {
          const dialog = event.target;
          if (dialog instanceof HTMLDialogElement && dialog.getAttribute('closedby') === 'none') {
            event.preventDefault();
          }
        },
        true
      );
      // closedby="any" also closes on a click outside. A click on the backdrop is dispatched to
      // the dialog element itself, so compare the pointer position with the dialog's box.
      document.addEventListener('click', (event) => {
        const dialog = event.target;
        if (!(dialog instanceof HTMLDialogElement) || !dialog.open) return;
        if (dialog.getAttribute('closedby') !== 'any') return;
        const box = dialog.getBoundingClientRect();
        const inside =
          event.clientX >= box.left &&
          event.clientX <= box.right &&
          event.clientY >= box.top &&
          event.clientY <= box.bottom;
        if (!inside) dialog.close();
      });
    }
  };

  const init = (root = document) => {
    initDialogFallbacks();
    initTooltips(root);
    initTabs(root);
    initMenuButtons(root);
    initToggleButtons(root);
    initMixedCheckboxes(root);
    initComboboxes(root);
    initListboxes(root);
    initToolbars(root);
    initTreeViews(root);
  };

  window.WabiAPG = { init };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => init(document), {
      once: true,
    });
  } else {
    init(document);
  }
})();
