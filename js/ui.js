// ui.js — UI utilities, modals, toast, confirm, navigation

const UI = (() => {
  // ---------- TOAST ----------
  function toast(message, type = 'info', duration = 3500) {
    const container = document.getElementById('toast-container');
    const icons = { success: '✓', error: '✕', warning: '!', info: 'i' };
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span aria-hidden="true">${icons[type] || ''}</span><span>${message}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.style.animation = 'fadeOut 0.3s ease forwards';
      setTimeout(() => el.remove(), 300);
    }, duration);
  }

  // ---------- CONFIRM DIALOG ----------
  function confirm(title, message, { confirmLabel = 'Eliminar', confirmVariant = 'danger' } = {}) {
    return new Promise(resolve => {
      const overlay = document.getElementById('confirm-overlay');
      document.getElementById('confirm-title').textContent = title;
      document.getElementById('confirm-message').textContent = message;
      const yesBtn = document.getElementById('confirm-yes');
      const noBtn = document.getElementById('confirm-no');
      yesBtn.textContent = confirmLabel;
      yesBtn.className = `btn btn-${confirmVariant}`;
      const returnFocus = document.activeElement;
      overlay.classList.add('active');
      noBtn.focus();
      function cleanup() {
        overlay.classList.remove('active');
        yesBtn.removeEventListener('click', onYes);
        noBtn.removeEventListener('click', onNo);
        if (returnFocus?.isConnected) returnFocus.focus();
      }
      function onYes() { cleanup(); resolve(true); }
      function onNo() { cleanup(); resolve(false); }
      yesBtn.addEventListener('click', onYes);
      noBtn.addEventListener('click', onNo);
    });
  }

  // ---------- MODAL ----------
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const _returnFocus = new Map();

  function _focusable(container) {
    return [...container.querySelectorAll(FOCUSABLE)].filter(el => el.offsetParent !== null);
  }

  function openModal(id) {
    const overlay = document.getElementById(id);
    if (!overlay) return;
    _returnFocus.set(id, document.activeElement);
    overlay.classList.add('active');
    const fields = _focusable(overlay).filter(el => !el.classList.contains('modal-close'));
    (fields[0] || overlay.querySelector('.modal-close'))?.focus();
  }

  function closeModal(id) {
    const overlay = document.getElementById(id);
    if (!overlay) return;
    overlay.classList.remove('active');
    const previous = _returnFocus.get(id);
    _returnFocus.delete(id);
    if (previous?.isConnected) previous.focus();
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-overlay.active').forEach(m => closeModal(m.id));
  }

  // Escape cierra el diálogo superior; Tab queda atrapado dentro de él.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' && e.key !== 'Tab') return;
    const confirmOverlay = document.getElementById('confirm-overlay');
    const topmost = confirmOverlay?.classList.contains('active')
      ? confirmOverlay
      : [...document.querySelectorAll('.modal-overlay.active')].pop();
    if (!topmost) return;

    if (e.key === 'Escape') {
      if (e.defaultPrevented) return;
      e.preventDefault();
      if (topmost === confirmOverlay) document.getElementById('confirm-no').click();
      else closeModal(topmost.id);
      return;
    }

    const items = _focusable(topmost);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (!topmost.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  // ---------- THEME ----------
  // Sin elección guardada el tema sigue la preferencia del sistema; al alternarlo
  // se guarda 'light' o 'dark'. index.html aplica la elección antes del primer pintado.
  const THEME_KEY = 'finper_theme';

  function getTheme() {
    const forced = document.documentElement.dataset.theme;
    if (forced === 'light' || forced === 'dark') return forced;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function setTheme(mode) {
    document.documentElement.dataset.theme = mode;
    try {
      localStorage.setItem(THEME_KEY, mode);
    } catch (err) {
      console.warn('[Tema] no se pudo guardar la preferencia:', err);
    }
  }

  function toggleTheme() {
    const next = getTheme() === 'dark' ? 'light' : 'dark';
    setTheme(next);
    return next;
  }

  // ---------- LABELS ----------
  // Asocia cada <label class="form-label"> con el control de su .form-group para
  // que el clic en la etiqueta y los lectores de pantalla funcionen. Los formularios
  // se generan con innerHTML, así que se observa el DOM en lugar de editar cada plantilla.
  let _labelSeq = 0;

  function linkLabels(root) {
    root.querySelectorAll('.form-group > label.form-label:not([for])').forEach(label => {
      const control = label.parentElement.querySelector('input, select, textarea');
      if (!control) return;
      if (!control.id) control.id = `field-${++_labelSeq}`;
      label.htmlFor = control.id;
    });
  }

  new MutationObserver(records => {
    records.forEach(r => r.addedNodes.forEach(node => {
      if (node.nodeType === Node.ELEMENT_NODE) linkLabels(node);
    }));
  }).observe(document.body, { childList: true, subtree: true });

  // ---------- MENUS ----------
  // Menús desplegables por clic: [data-menu] > [data-menu-trigger] + .menu-panel.
  // Cierran con Escape, clic fuera, Tab o al elegir una opción; admiten flechas.
  function bindMenus() {
    const menus = [...document.querySelectorAll('[data-menu]')];
    const items = menu => [...menu.querySelectorAll('[role^="menuitem"]')].filter(item => !item.closest('[hidden]:not(.menu-panel)'));
    const isOpen = menu => !menu.querySelector('.menu-panel').hidden;

    function setOpen(menu, open) {
      menu.querySelector('.menu-panel').hidden = !open;
      menu.querySelector('[data-menu-trigger]').setAttribute('aria-expanded', String(open));
    }

    function closeAll(except) {
      menus.forEach(m => { if (m !== except) setOpen(m, false); });
    }

    menus.forEach(menu => {
      const trigger = menu.querySelector('[data-menu-trigger]');
      const panel = menu.querySelector('.menu-panel');

      trigger.addEventListener('click', () => {
        const willOpen = !isOpen(menu);
        closeAll(menu);
        setOpen(menu, willOpen);
        if (willOpen) items(menu)[0]?.focus();
      });

      trigger.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown') return;
        e.preventDefault();
        closeAll(menu);
        setOpen(menu, true);
        items(menu)[0]?.focus();
      });

      // En captura: el menú se cierra y devuelve el foco al botón antes de que la
      // opción abra su diálogo, así el diálogo recuerda un elemento visible al cerrarse.
      panel.addEventListener('click', (e) => {
        if (!e.target.closest('[role^="menuitem"]')) return;
        setOpen(menu, false);
        trigger.focus();
      }, true);

      panel.addEventListener('keydown', (e) => {
        const list = items(menu);
        const index = list.indexOf(document.activeElement);
        const focusAt = i => { e.preventDefault(); list[(i + list.length) % list.length].focus(); };
        if (e.key === 'ArrowDown') focusAt(index + 1);
        else if (e.key === 'ArrowUp') focusAt(index - 1);
        else if (e.key === 'Home') focusAt(0);
        else if (e.key === 'End') focusAt(list.length - 1);
        else if (e.key === 'Escape') { e.preventDefault(); setOpen(menu, false); trigger.focus(); }
        else if (e.key === 'Tab') setOpen(menu, false);
      });
    });

    document.addEventListener('click', (e) => {
      menus.forEach(m => { if (!m.contains(e.target)) setOpen(m, false); });
    });
  }

  // ---------- ESCAPE ----------
  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    ));
  }

  // ---------- FORMAT ----------
  // Case- and accent-insensitive key for comparing user text ("Alimentación" ~ "alimentacion").
  function normalize(str) {
    return String(str ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  function formatCLP(amount) {
    const num = typeof amount === 'number'
      ? Math.round(amount)
      : parseInt(String(amount).replace(/[^0-9-]/g, '')) || 0;
    return '$' + num.toLocaleString('es-CL');
  }

  // Acepta el año con 2 o 4 dígitos y lo deja siempre en el formato configurado
  // (dd-mm-yy / mm-yy): "01-01-2027" → "01-01-27".
  function normalizeDateDMY(value) {
    if (typeof value !== 'string') return value;
    const match = value.trim().match(/^(\d{1,2})-(\d{1,2})-(\d{2}|\d{4})$/);
    if (!match) return value;
    const [, dd, mm, yyyy] = match;
    return `${dd.padStart(2, '0')}-${mm.padStart(2, '0')}-${yyyy.slice(-2)}`;
  }

  function normalizeDateMY(value) {
    if (typeof value !== 'string') return value;
    const match = value.trim().match(/^(\d{1,2})-(\d{2}|\d{4})$/);
    if (!match) return value;
    const [, mm, yyyy] = match;
    return `${mm.padStart(2, '0')}-${yyyy.slice(-2)}`;
  }

  function formatDateDMY(date) {
    if (!date) return '';
    if (typeof date === 'string') {
      const normalized = normalizeDateDMY(date);
      if (/^\d{2}-\d{2}-\d{2}$/.test(normalized)) return normalized;
    }
    const d = new Date(date);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yy = String(d.getFullYear()).slice(-2);
    return `${dd}-${mm}-${yy}`;
  }

  function formatDateMY(date) {
    if (!date) return '';
    if (typeof date === 'string') {
      const normalized = normalizeDateMY(date);
      if (/^\d{2}-\d{2}$/.test(normalized)) return normalized;
    }
    const d = new Date(date);
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yy = String(d.getFullYear()).slice(-2);
    return `${mm}-${yy}`;
  }

  // Accepts a 2-digit ("26") or 4-digit ("2026") year segment.
  function _fullYear(y) {
    return y.length === 4 ? parseInt(y) : 2000 + parseInt(y);
  }

  function parseDateDMY(str) {
    if (!str) return null;
    const parts = str.split('-');
    if (parts.length === 3) {
      return new Date(_fullYear(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
    }
    return null;
  }

  function parseDateMY(str) {
    if (!str) return null;
    const parts = str.split('-');
    if (parts.length === 2) {
      return new Date(_fullYear(parts[1]), parseInt(parts[0]) - 1, 1);
    }
    return null;
  }

  // ---------- MONTH NAVIGATION ----------
  const MONTH_NAMES = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];

  function getMonthLabel(month, year) {
    return `${MONTH_NAMES[month - 1]} ${year}`;
  }

  // ---------- AUTOCOMPLETE ----------
  function setupAutocomplete(inputEl, getItems, onSelect) {
    const wrapper = inputEl.parentElement;
    wrapper.classList.add('autocomplete-wrapper');

    let listEl = wrapper.querySelector('.autocomplete-list');
    if (!listEl) {
      listEl = document.createElement('div');
      listEl.className = 'autocomplete-list';
      wrapper.appendChild(listEl);
    }

    let highlighted = -1;

    const matching = () => {
      const val = normalize(inputEl.value);
      return getItems().filter(i => normalize(i).includes(val));
    };

    inputEl.addEventListener('input', () => renderList(matching()));

    inputEl.addEventListener('focus', () => {
      const items = matching();
      if (items.length) renderList(items);
    });

    inputEl.addEventListener('keydown', (e) => {
      const items = listEl.querySelectorAll('.autocomplete-item');
      if (!items.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        highlighted = Math.min(highlighted + 1, items.length - 1);
        updateHighlight(items);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        highlighted = Math.max(highlighted - 1, 0);
        updateHighlight(items);
      } else if (e.key === 'Enter' && highlighted >= 0) {
        e.preventDefault();
        items[highlighted].click();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        listEl.classList.remove('show');
      }
    });

    document.addEventListener('click', (e) => {
      if (!wrapper.contains(e.target)) listEl.classList.remove('show');
    });

    function renderList(items) {
      highlighted = -1;
      if (!items.length) { listEl.classList.remove('show'); return; }
      // ponytail: cap the list — thousands of comments would render thousands of nodes.
      listEl.innerHTML = items.slice(0, 50).map(i =>
        `<div class="autocomplete-item">${i}</div>`
      ).join('');
      listEl.classList.add('show');
      listEl.querySelectorAll('.autocomplete-item').forEach(el => {
        el.addEventListener('click', () => {
          inputEl.value = el.textContent;
          if (onSelect) onSelect(el.textContent);
          inputEl.dispatchEvent(new Event('input', { bubbles: true }));
          listEl.classList.remove('show');
        });
      });
    }

    function updateHighlight(items) {
      items.forEach((el, i) => el.classList.toggle('highlighted', i === highlighted));
    }
  }

  // ---------- FORMULA INPUT (Excel-style arithmetic) ----------
  // Typing "=1500+2300" and leaving the field evaluates it to "3800".
  function enableFormulaInput(inputEl) {
    if (!inputEl) return;
    inputEl.addEventListener('keydown', e => {
      if (e.key === 'Enter' && inputEl.value.trim().startsWith('=')) {
        e.preventDefault();
        _evaluateFormula(inputEl);
      }
    });
    inputEl.addEventListener('blur', () => _evaluateFormula(inputEl));
  }

  function _evaluateFormula(inputEl) {
    const raw = inputEl.value.trim();
    if (!raw.startsWith('=')) return;
    const expr = raw.slice(1);
    if (!expr || !/^[0-9+\-*/(). ]+$/.test(expr)) {
      toast('Fórmula inválida', 'warning');
      return;
    }
    let result;
    try {
      result = Function(`"use strict"; return (${expr});`)();
    } catch {
      toast('Fórmula inválida', 'warning');
      return;
    }
    if (typeof result !== 'number' || !isFinite(result)) {
      toast('Fórmula inválida', 'warning');
      return;
    }
    inputEl.value = String(Math.round(result));
  }

  // ---------- RENDER SELECT OPTIONS ----------
  function renderSelectOptions(selectEl, options, placeholder = 'Seleccionar...') {
    selectEl.innerHTML = `<option value="" disabled selected>${placeholder}</option>`;
    options.forEach(opt => {
      selectEl.innerHTML += `<option value="${opt}">${opt}</option>`;
    });
  }

  return {
    toast, confirm, openModal, closeModal, closeAllModals, bindMenus, getTheme, toggleTheme, escapeHTML,
    normalize, formatCLP, normalizeDateDMY, normalizeDateMY, formatDateDMY, formatDateMY, parseDateDMY, parseDateMY,
    MONTH_NAMES, getMonthLabel,
    setupAutocomplete, renderSelectOptions, enableFormulaInput,
  };
})();
