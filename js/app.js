// app.js — Main orchestrator

const App = (() => {
  let state = {
    dataType: 'expenses',
    viewMode: 'table',
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear(),
    drillFilter: null,
    rangeMonths: null,
    dateMode: 'fecha',
  };

  let _initialized = false;

  const _SHORT_MONTHS = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];

  function getActiveMonths() {
    return state.rangeMonths || [{ month: state.month, year: state.year }];
  }

  function _buildMonthRange(fromMonth, fromYear, toMonth, toYear) {
    const result = [];
    let m = fromMonth, y = fromYear;
    while ((y < toYear || (y === toYear && m <= toMonth)) && result.length < 120) {
      result.push({ month: m, year: y });
      if (++m > 12) { m = 1; y++; }
    }
    return result;
  }

  const _PAGE_TITLES = {
    resumen: 'Resumen',
    expenses: 'Gastos',
    incomes: 'Ingresos',
    accounts: 'Cuentas',
    savings: 'Ahorros',
    presupuesto: 'Presupuesto',
  };

  async function init() {
    if (_initialized) return;
    _initialized = true;
    UI.bindMenus();
    bindNavbar();
    bindAccount();
    bindToolbar();
    bindRangePicker();
    bindCloseModals();
    Search.init();
    // Los gráficos leen sus colores del tema: se vuelven a dibujar al cambiar de claro a oscuro.
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      _syncThemeButton();
      refresh();
    });
    await Store.init();
    Recurring.generateDue();
    refresh();
  }

  // El botón muestra el tema al que se cambiará: luna en claro, sol en oscuro.
  function _syncThemeButton() {
    const isDark = UI.getTheme() === 'dark';
    const label = isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
    const button = document.getElementById('btn-theme');
    button.setAttribute('aria-label', label);
    button.title = label;
    document.getElementById('theme-icon').setAttribute('href', isDark ? '#i-sun' : '#i-moon');
  }

  // Refleja state.dataType / state.viewMode en la navegación y el título de página.
  function _syncNav() {
    document.querySelectorAll('#data-type-toggle [data-type]').forEach(btn => {
      const isActive = btn.dataset.type === state.dataType;
      btn.classList.toggle('active', isActive);
      if (isActive) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    document.querySelectorAll('#view-mode-toggle [data-view]').forEach(btn => {
      const isActive = btn.dataset.view === state.viewMode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
    const title = _PAGE_TITLES[state.dataType] || '';
    document.getElementById('page-title').textContent = title;
    document.title = `${title} — Finper`;
  }

  function refresh() {
    Search.close();
    updateMonthDisplay();

    // "Resumen" and "Presupuesto" are dashboard-only overviews — no table/pivot representation.
    const isOverviewOnly = state.dataType === 'resumen' || state.dataType === 'presupuesto';
    document.getElementById('view-mode-toggle').classList.toggle('hidden', isOverviewOnly);
    if (isOverviewOnly) state.viewMode = 'dashboard';

    // El buscador es global, pero vive solo en "Resumen" para no saturar la toolbar.
    document.getElementById('search-wrap').classList.toggle('hidden', state.dataType !== 'resumen');

    _syncNav();

    const { dataType, viewMode } = state;
    const months = getActiveMonths();

    document.getElementById('view-dashboard').classList.toggle('hidden', viewMode !== 'dashboard');
    document.getElementById('view-table').classList.toggle('hidden', viewMode !== 'table');
    document.getElementById('view-pivot').classList.toggle('hidden', viewMode !== 'pivot');

    Store.setDateMode(state.dateMode);
    if (viewMode === 'dashboard') Dashboard.render(dataType, months);
    else if (viewMode === 'table') TableView.render(dataType, months, state.drillFilter);
    else if (viewMode === 'pivot') TableView.renderPivot(dataType, months);
  }

  // ---------- NAVBAR ----------
  function bindNavbar() {
    // Dropdown "Añadir" options
    document.getElementById('dropdown-add-income').addEventListener('click', (e) => {
      e.preventDefault();
      renderAddForm('incomes');
      UI.openModal('modal-add');
    });
    document.getElementById('dropdown-add-expense').addEventListener('click', (e) => {
      e.preventDefault();
      renderAddForm('expenses');
      UI.openModal('modal-add');
    });
    document.getElementById('dropdown-add-account').addEventListener('click', (e) => {
      e.preventDefault();
      renderAddForm('accounts');
      UI.openModal('modal-add');
    });
    document.getElementById('dropdown-add-savings').addEventListener('click', (e) => {
      e.preventDefault();
      renderAddForm('savings');
      UI.openModal('modal-add');
    });

    // Dropdown "Edición" options
    document.getElementById('dropdown-edit-income').addEventListener('click', (e) => {
      e.preventDefault();
      Editor.open('incomes');
    });
    document.getElementById('dropdown-edit-expense').addEventListener('click', (e) => {
      e.preventDefault();
      Editor.open('expenses');
    });
    document.getElementById('dropdown-edit-account').addEventListener('click', (e) => {
      e.preventDefault();
      Editor.open('accounts');
    });
    document.getElementById('dropdown-edit-savings').addEventListener('click', (e) => {
      e.preventDefault();
      Editor.open('savings');
    });

    document.getElementById('dropdown-recurring').addEventListener('click', (e) => {
      e.preventDefault();
      Recurring.open();
    });

    document.getElementById('dropdown-archivo-importar').addEventListener('click', (e) => {
      e.preventDefault();
      Archivo.openImport();
    });
    document.getElementById('dropdown-archivo-descargar').addEventListener('click', (e) => {
      e.preventDefault();
      Archivo.openDownload();
    });
    document.getElementById('dropdown-archivo-facturacion').addEventListener('click', (e) => {
      e.preventDefault();
      Archivo.openBilling();
    });
  }

  // ---------- CUENTA ----------
  function bindAccount() {
    const user = Auth.getCurrentUser();
    const email = user?.email || '';
    const name = user?.user_metadata?.name || '';
    const label = name || email || 'Mi cuenta';

    document.getElementById('account-name').textContent = label;
    document.getElementById('account-email').textContent = name ? email : '';
    document.getElementById('account-initial').textContent = label.trim().charAt(0).toUpperCase();
    document.getElementById('btn-account').setAttribute('aria-label', email ? `Cuenta de ${email}` : 'Cuenta');

    document.getElementById('dropdown-logout').addEventListener('click', async () => {
      const confirmed = await UI.confirm(
        'Cerrar sesión',
        'Tus datos quedan guardados y se sincronizan al volver a entrar.',
        { confirmLabel: 'Aceptar', confirmVariant: 'primary' }
      );
      if (!confirmed) return;
      const { error } = await Auth.signOut();
      if (error) {
        UI.toast('No se pudo cerrar la sesión', 'error');
        return;
      }
      location.reload();
    });
  }

  // ---------- TOOLBAR ----------
  function bindToolbar() {
    // Data type navigation
    document.querySelectorAll('#data-type-toggle [data-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.dataType = btn.dataset.type;
        state.drillFilter = null;
        refresh();
      });
    });

    // View mode toggles
    document.querySelectorAll('#view-mode-toggle [data-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.viewMode = btn.dataset.view;
        state.drillFilter = null;
        refresh();
      });
    });

    // Theme
    document.getElementById('btn-theme').addEventListener('click', () => {
      UI.toggleTheme();
      _syncThemeButton();
      refresh();
    });
    _syncThemeButton();

    // Date mode
    const dateModeOptions = document.querySelectorAll('#menu-date-mode [data-mode]');
    const syncDateMode = () => {
      dateModeOptions.forEach(option => {
        const isSelected = option.dataset.mode === state.dateMode;
        option.setAttribute('aria-checked', String(isSelected));
        if (isSelected) document.getElementById('date-mode-label').textContent = option.textContent;
      });
    };
    syncDateMode();
    dateModeOptions.forEach(option => {
      option.addEventListener('click', () => {
        state.dateMode = option.dataset.mode;
        state.drillFilter = null;
        syncDateMode();
        refresh();
      });
    });

    // Month navigation
    document.getElementById('month-prev').addEventListener('click', () => {
      state.month--;
      if (state.month < 1) { state.month = 12; state.year--; }
      state.drillFilter = null;
      refresh();
    });
    document.getElementById('month-next').addEventListener('click', () => {
      state.month++;
      if (state.month > 12) { state.month = 1; state.year++; }
      state.drillFilter = null;
      refresh();
    });
  }

  function updateMonthDisplay() {
    if (state.rangeMonths && state.rangeMonths.length > 0) {
      const first = state.rangeMonths[0];
      const last = state.rangeMonths[state.rangeMonths.length - 1];
      document.getElementById('month-display').textContent =
        `${UI.getMonthLabel(first.month, first.year)} – ${UI.getMonthLabel(last.month, last.year)}`;
    } else {
      document.getElementById('month-display').textContent = UI.getMonthLabel(state.month, state.year);
    }
  }

  // ---------- ADD MODAL ----------
  function renderAddStep1() {
    const content = document.getElementById('add-content');
    content.innerHTML = `
      <p class="form-label mb-4">¿Qué deseas registrar?</p>
      <div class="type-selector">
        <button type="button" class="type-card" data-add-type="incomes"><span class="type-card-label">Ingreso</span></button>
        <button type="button" class="type-card" data-add-type="expenses"><span class="type-card-label">Gasto</span></button>
        <button type="button" class="type-card" data-add-type="accounts"><span class="type-card-label">Cuenta</span></button>
        <button type="button" class="type-card" data-add-type="savings"><span class="type-card-label">Ahorro / Inversión</span></button>
      </div>
    `;
    content.querySelectorAll('.type-card').forEach(card => {
      card.addEventListener('click', () => renderAddForm(card.dataset.addType));
    });
  }

  function flashSaved(btn) {
    const original = btn.textContent;
    btn.classList.add('btn-save-flash');
    btn.textContent = '✓';
    setTimeout(() => {
      btn.classList.remove('btn-save-flash');
      btn.textContent = original;
    }, 600);
  }

  function renderAddForm(type) {
    const content = document.getElementById('add-content');
    const title = document.getElementById('add-modal-title');

    if (type === 'incomes') {
      title.textContent = 'Registrar Ingreso';
      content.innerHTML = `
        <div class="form-group">
          <label class="form-label">Fecha (mm-yy)</label>
          <input class="form-input" id="add-fecha" placeholder="05-26" value="${UI.formatDateMY(new Date())}" />
        </div>
        <div class="form-group">
          <label class="form-label">Monto (CLP)</label>
          <input class="form-input" id="add-monto" type="text" placeholder="0 o =1500+2300" />
        </div>
        <div class="form-group autocomplete-wrapper">
          <label class="form-label">Fuente</label>
          <input class="form-input" id="add-fuente" placeholder="Trabajo, Freelance..." />
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" id="add-back">← Volver</button>
          <button class="btn btn-outline btn-icon" id="add-save-continue" title="Guardar y agregar otro" aria-label="Guardar y agregar otro">+</button>
          <button class="btn btn-primary" id="add-save">Guardar</button>
        </div>
      `;

      UI.enableFormulaInput(document.getElementById('add-monto'));
      UI.setupAutocomplete(
        document.getElementById('add-fuente'),
        () => Store.getSuggestions('incomes', 'fuente'),
        null
      );

      const saveIncome = () => {
        const fecha = document.getElementById('add-fecha').value.trim();
        const monto = document.getElementById('add-monto').value.trim();
        const fuente = document.getElementById('add-fuente').value.trim();
        if (!fecha || !monto) { UI.toast('Completa los campos obligatorios', 'warning'); return false; }
        Store.add('incomes', { fecha, monto: parseInt(monto), fuente });
        Store.addIncomeSource(fuente);
        refresh();
        return true;
      };

      document.getElementById('add-back').addEventListener('click', renderAddStep1);
      document.getElementById('add-save').addEventListener('click', () => {
        if (saveIncome()) UI.closeModal('modal-add');
      });
      document.getElementById('add-save-continue').addEventListener('click', (e) => {
        if (saveIncome()) flashSaved(e.currentTarget);
      });

    } else if (type === 'expenses') {
      title.textContent = 'Registrar Gasto';
      content.innerHTML = `
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Fecha (dd-mm-yy)</label>
            <input class="form-input" id="add-fecha" placeholder="09-05-26" value="${UI.formatDateDMY(new Date())}" />
          </div>
          <div class="form-group">
            <label class="form-label">Mes Pago (mm-yy)</label>
            <input class="form-input" id="add-mesPago" placeholder="05-26" value="${UI.formatDateMY(new Date())}" />
            <span class="form-hint hidden" id="mesPago-hint"></span>
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Categoría</label>
          <select class="form-select" id="add-categoria"></select>
        </div>
        <div class="form-group">
          <label class="form-label">Gasto (CLP)</label>
          <input class="form-input" id="add-gasto" type="text" placeholder="0 o =1500+2300" />
        </div>
        <div class="form-group autocomplete-wrapper">
          <label class="form-label">Comentario</label>
          <input class="form-input" id="add-comentario" placeholder="Detalle del gasto..." />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Tipo</label>
            <select class="form-select" id="add-tipo"></select>
          </div>
          <div class="form-group">
            <label class="form-label">Medio de pago</label>
            <select class="form-select" id="add-medioPago"></select>
          </div>
        </div>
        <div class="form-group hidden" id="cuotas-group">
          <label class="form-label">Número de cuotas</label>
          <input class="form-input" id="add-cuotas" type="number" min="2" placeholder="3" />
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" id="add-back">← Volver</button>
          <button class="btn btn-outline btn-icon" id="add-save-continue" title="Guardar y agregar otro" aria-label="Guardar y agregar otro">+</button>
          <button class="btn btn-primary" id="add-save">Guardar</button>
        </div>
      `;

      UI.renderSelectOptions(document.getElementById('add-categoria'), Store.getCategories(), 'Seleccionar categoría...');
      UI.renderSelectOptions(document.getElementById('add-tipo'), Store.getExpenseTypes(), 'Seleccionar tipo...');
      UI.renderSelectOptions(document.getElementById('add-medioPago'), Store.getPaymentMethods(), 'Seleccionar medio...');
      UI.enableFormulaInput(document.getElementById('add-gasto'));

      // Cuotas field + mes de pago automático para tarjetas de crédito
      const fechaInput = document.getElementById('add-fecha');
      const mesPagoInput = document.getElementById('add-mesPago');
      const medioPagoSelect = document.getElementById('add-medioPago');
      const mesPagoHint = document.getElementById('mesPago-hint');
      // Último valor escrito por nosotros: si el usuario lo edita, se respeta.
      let autoMesPago = mesPagoInput.value.trim();

      // Gasto sin facturación (cuenta corriente): la transacción y el pago
      // caen en el mismo mes.
      function mesPagoFromFecha(fechaStr) {
        const date = UI.parseDateDMY(fechaStr);
        return date ? UI.formatDateMY(date) : '';
      }

      function syncMesPago() {
        const cuotasGroup = document.getElementById('cuotas-group');
        const isCuotas = medioPagoSelect.value === 'Tarjeta de crédito en cuotas';
        cuotasGroup.classList.toggle('hidden', !isCuotas);

        mesPagoHint.classList.add('hidden');
        if (!Store.isCardPayment(medioPagoSelect.value)) {
          const sameMonth = mesPagoFromFecha(fechaInput.value.trim());
          if (sameMonth) {
            mesPagoInput.value = sameMonth;
            autoMesPago = sameMonth;
          }
          return;
        }

        if (!Store.getBillingDate()) {
          mesPagoHint.textContent = 'Configura Archivo → Fecha Facturación para calcularlo automáticamente.';
          mesPagoHint.classList.remove('hidden');
          return;
        }

        const computed = Store.calcCardMesPago(fechaInput.value.trim(), 0);
        if (!computed) return;

        const manual = mesPagoInput.value.trim() && mesPagoInput.value.trim() !== autoMesPago;
        if (!manual) {
          mesPagoInput.value = computed;
          autoMesPago = computed;
        }

        const pay = UI.parseDateMY(computed);
        const label = UI.getMonthLabel(pay.getMonth() + 1, pay.getFullYear());
        mesPagoHint.textContent = isCuotas
          ? `${manual ? 'Sugerencia' : 'Calculado'} por facturación: cuota 1 en ${label}, cada cuota avanza un mes.`
          : `${manual ? 'Sugerencia' : 'Calculado'} por facturación: pago en ${label}.`;
        mesPagoHint.classList.remove('hidden');
      }

      medioPagoSelect.addEventListener('change', syncMesPago);
      fechaInput.addEventListener('change', syncMesPago);

      // Autocomplete for comment with category prediction
      UI.setupAutocomplete(
        document.getElementById('add-comentario'),
        () => Store.getSuggestions('expenses', 'comentario'),
        (selected) => {
          const predicted = Store.predictCategory(selected);
          if (predicted) {
            const catSelect = document.getElementById('add-categoria');
            catSelect.value = predicted;
          }
        }
      );

      // Also predict as user types
      document.getElementById('add-comentario').addEventListener('input', (e) => {
        const predicted = Store.predictCategory(e.target.value);
        if (predicted) {
          const catSelect = document.getElementById('add-categoria');
          if (!catSelect.value || catSelect.value === '') {
            catSelect.value = predicted;
          }
        }
      });

      // Validate category is in list
      document.getElementById('add-categoria').addEventListener('change', (e) => {
        const val = e.target.value;
        if (val && !Store.getCategories().includes(val)) {
          UI.toast('Categoría no válida. Ve a Edición para agregar nuevas categorías.', 'warning');
          e.target.value = '';
        }
      });

      const saveExpense = () => {
        const fecha = document.getElementById('add-fecha').value.trim();
        let mesPago = document.getElementById('add-mesPago').value.trim();
        const categoria = document.getElementById('add-categoria').value;
        const gasto = parseInt(document.getElementById('add-gasto').value) || 0;
        const comentario = document.getElementById('add-comentario').value.trim();
        const tipo = document.getElementById('add-tipo').value;
        const medioPago = document.getElementById('add-medioPago').value;
        const cuotas = parseInt(document.getElementById('add-cuotas')?.value) || 0;

        if (!fecha || !gasto || !categoria || !tipo || !medioPago) {
          UI.toast('Completa los campos obligatorios', 'warning');
          return false;
        }

        // Cuenta corriente no factura: el mes de pago siempre es el de la
        // transacción, aunque el campo se haya editado a mano.
        if (medioPago === 'Cuenta corriente') {
          const sameMonth = mesPagoFromFecha(fecha);
          if (sameMonth) {
            mesPago = sameMonth;
            mesPagoInput.value = sameMonth;
            autoMesPago = sameMonth;
          }
        }

        if (medioPago === 'Tarjeta de crédito en cuotas' && cuotas >= 2) {
          // Split into installments
          const montoCuota = Math.round(gasto / cuotas);
          const parsedFecha = UI.parseDateDMY(fecha);

          for (let i = 0; i < cuotas; i++) {
            const installDate = new Date(parsedFecha);
            installDate.setMonth(installDate.getMonth() + i);
            const dd = String(installDate.getDate()).padStart(2, '0');
            const mm = String(installDate.getMonth() + 1).padStart(2, '0');
            const yy = String(installDate.getFullYear()).slice(-2);

            Store.add('expenses', {
              fecha: `${dd}-${mm}-${yy}`,
              // Cada cuota cae en la factura siguiente; sin facturación
              // configurada se mantiene el mes de la fecha de la cuota.
              mesPago: Store.calcCardMesPago(fecha, i) || `${mm}-${yy}`,
              categoria,
              gasto: montoCuota,
              comentario: `${comentario} (Cuota ${i + 1}/${cuotas})`,
              tipo,
              medioPago,
            });
          }
        } else {
          Store.add('expenses', { fecha, mesPago, categoria, gasto, comentario, tipo, medioPago });
        }

        refresh();
        return true;
      };

      document.getElementById('add-back').addEventListener('click', renderAddStep1);
      document.getElementById('add-save').addEventListener('click', () => {
        if (saveExpense()) UI.closeModal('modal-add');
      });
      document.getElementById('add-save-continue').addEventListener('click', (e) => {
        if (saveExpense()) flashSaved(e.currentTarget);
      });

    } else if (type === 'accounts') {
      title.textContent = 'Registrar Cuenta';
      content.innerHTML = `
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Fecha (dd-mm-yy)</label>
            <input class="form-input" id="add-fecha" placeholder="09-05-26" value="${UI.formatDateDMY(new Date())}" />
          </div>
          <div class="form-group">
            <label class="form-label">Fecha pago (mm-yy)</label>
            <input class="form-input" id="add-fechaPago" placeholder="05-26" value="${UI.formatDateMY(new Date())}" />
          </div>
        </div>
        <div class="form-group autocomplete-wrapper">
          <label class="form-label">Persona</label>
          <input class="form-input" id="add-persona" placeholder="Nombre de la persona..." />
        </div>
        <div class="form-group">
          <label class="form-label">Descripción</label>
          <textarea class="form-textarea" id="add-descripcion" placeholder="Detalle de la cuenta..."></textarea>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Tipo</label>
            <select class="form-select" id="add-tipo"></select>
          </div>
          <div class="form-group">
            <label class="form-label">Monto (CLP)</label>
            <input class="form-input" id="add-monto" type="text" placeholder="0 o =1500+2300" />
          </div>
        </div>
        <div class="checkbox-group">
          <label class="checkbox-label">
            <input type="checkbox" id="add-en-cuotas" />
            <span>Se paga en cuotas</span>
          </label>
        </div>
        <div class="form-group hidden" id="cuotas-group">
          <label class="form-label">Número de cuotas</label>
          <input class="form-input" id="add-cuotas" type="number" min="2" max="120" step="1" placeholder="3" />
          <span class="form-hint" id="cuotas-preview"></span>
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" id="add-back">← Volver</button>
          <button class="btn btn-outline btn-icon" id="add-save-continue" title="Guardar y agregar otro" aria-label="Guardar y agregar otro">+</button>
          <button class="btn btn-primary" id="add-save">Guardar</button>
        </div>
      `;

      UI.renderSelectOptions(document.getElementById('add-tipo'), Store.getAccountTypes(), 'Seleccionar tipo...');
      UI.enableFormulaInput(document.getElementById('add-monto'));
      UI.setupAutocomplete(
        document.getElementById('add-persona'),
        () => Store.getSuggestions('accounts', 'persona'),
        null
      );

      const cuotasToggle = document.getElementById('add-en-cuotas');
      const cuotasGroup  = document.getElementById('cuotas-group');
      const cuotasInput  = document.getElementById('add-cuotas');
      const montoInput   = document.getElementById('add-monto');

      // Aviso en vivo de cuánto cae en cada mes, incluyendo el residuo del redondeo.
      const updateCuotasPreview = () => {
        const preview = document.getElementById('cuotas-preview');
        if (montoInput.value.trim().startsWith('=')) { preview.textContent = ''; return; }
        const total = Store.parseCurrency(montoInput.value);
        const n = parseInt(cuotasInput.value) || 0;
        if (!total || n < 2) { preview.textContent = ''; return; }
        const shares = Store.splitInstallments(total, n);
        const first = shares[0];
        const last = shares[shares.length - 1];
        preview.textContent = first === last
          ? `${n} cuotas de ${UI.formatCLP(first)}`
          : `${n} cuotas: ${UI.formatCLP(first)} la primera y ${UI.formatCLP(last)} la última`;
      };

      cuotasToggle.addEventListener('change', () => {
        cuotasGroup.classList.toggle('hidden', !cuotasToggle.checked);
        if (cuotasToggle.checked) cuotasInput.focus();
        updateCuotasPreview();
      });
      ['input', 'blur'].forEach(ev => {
        cuotasInput.addEventListener(ev, updateCuotasPreview);
        montoInput.addEventListener(ev, updateCuotasPreview);
      });

      const saveAccount = () => {
        const fecha = document.getElementById('add-fecha').value.trim();
        const fechaPago = document.getElementById('add-fechaPago').value.trim() || UI.formatDateMY(new Date());
        const persona = document.getElementById('add-persona').value.trim();
        const descripcion = document.getElementById('add-descripcion').value.trim();
        const tipo = document.getElementById('add-tipo').value;
        const monto = parseInt(document.getElementById('add-monto').value) || 0;
        const enCuotas = cuotasToggle.checked;
        const cuotas = parseInt(cuotasInput.value) || 0;

        if (!fecha || !persona || !monto) { UI.toast('Completa los campos obligatorios', 'warning'); return false; }
        if (enCuotas && (cuotas < 2 || cuotas > 120)) {
          UI.toast('Indica un número de cuotas entre 2 y 120', 'warning');
          return false;
        }

        const record = { fecha, fechaPago, persona, descripcion, tipo, monto };
        if (enCuotas) {
          // bulkAdd ya escribió en localStorage; el push a Supabase corre en
          // segundo plano para no bloquear el refresco ni el cierre del modal.
          Store.addInstallmentAccounts(record, cuotas)
            .catch(err => console.error('[Cuentas] sincronización fallida:', err));
          UI.toast(`Cuenta registrada en ${cuotas} cuotas`, 'success');
        } else {
          Store.add('accounts', record);
        }
        refresh();
        return true;
      };

      document.getElementById('add-back').addEventListener('click', renderAddStep1);
      document.getElementById('add-save').addEventListener('click', () => {
        if (saveAccount()) UI.closeModal('modal-add');
      });
      document.getElementById('add-save-continue').addEventListener('click', (e) => {
        if (saveAccount()) flashSaved(e.currentTarget);
      });

    } else if (type === 'savings') {
      title.textContent = 'Registrar Ahorro / Inversión';
      content.innerHTML = `
        <div class="form-row">
          <div class="form-group">
            <label class="form-label">Fecha (dd-mm-yy)</label>
            <input class="form-input" id="add-fecha" placeholder="09-05-26" value="${UI.formatDateDMY(new Date())}" />
          </div>
          <div class="form-group">
            <label class="form-label">Mes (mm-yy)</label>
            <input class="form-input" id="add-mesPago" placeholder="05-26" value="${UI.formatDateMY(new Date())}" />
          </div>
        </div>
        <div class="form-group">
          <label class="form-label">Categoría</label>
          <select class="form-select" id="add-categoria"></select>
        </div>
        <div class="form-group">
          <label class="form-label">Monto (CLP)</label>
          <input class="form-input" id="add-monto" type="text" placeholder="0 o =1500+2300" />
        </div>
        <div class="form-group">
          <label class="form-label">Descripción</label>
          <input class="form-input" id="add-descripcion" placeholder="Detalle del movimiento..." />
        </div>
        <div class="form-group autocomplete-wrapper">
          <label class="form-label">Institución</label>
          <input class="form-input" id="add-institucion" placeholder="Banco, Corredora, AFP..." />
        </div>
        <div class="modal-footer">
          <button class="btn btn-outline" id="add-back">← Volver</button>
          <button class="btn btn-outline btn-icon" id="add-save-continue" title="Guardar y agregar otro" aria-label="Guardar y agregar otro">+</button>
          <button class="btn btn-primary" id="add-save">Guardar</button>
        </div>
      `;

      UI.renderSelectOptions(document.getElementById('add-categoria'), Store.getSavingsCategories(), 'Seleccionar categoría...');
      UI.enableFormulaInput(document.getElementById('add-monto'));
      UI.setupAutocomplete(
        document.getElementById('add-institucion'),
        () => Store.getSuggestions('savings', 'institucion'),
        null
      );

      const saveSavings = () => {
        const fecha = document.getElementById('add-fecha').value.trim();
        const mesPago = document.getElementById('add-mesPago').value.trim();
        const categoria = document.getElementById('add-categoria').value;
        const monto = parseInt(document.getElementById('add-monto').value) || 0;
        const descripcion = document.getElementById('add-descripcion').value.trim();
        const institucion = document.getElementById('add-institucion').value.trim();
        if (!fecha || !monto || !categoria) { UI.toast('Completa los campos obligatorios', 'warning'); return false; }
        Store.add('savings', { fecha, mesPago, categoria, monto, descripcion, institucion });
        refresh();
        return true;
      };

      document.getElementById('add-back').addEventListener('click', renderAddStep1);
      document.getElementById('add-save').addEventListener('click', () => {
        if (saveSavings()) UI.closeModal('modal-add');
      });
      document.getElementById('add-save-continue').addEventListener('click', (e) => {
        if (saveSavings()) flashSaved(e.currentTarget);
      });
    }
  }

  // ---------- RANGE PICKER ----------
  function bindRangePicker() {
    const btn = document.getElementById('range-picker-btn');
    const popover = document.getElementById('range-popover');

    const setOpen = (open) => {
      popover.classList.toggle('hidden', !open);
      btn.setAttribute('aria-expanded', String(open));
    };

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !popover.classList.contains('hidden')) {
        setOpen(false);
        btn.focus();
      }
    });

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!popover.classList.contains('hidden')) {
        setOpen(false);
        return;
      }
      popover.innerHTML = _renderRangePopover();
      setOpen(true);
      popover.querySelector('select')?.focus();

      document.getElementById('range-apply').addEventListener('click', () => {
        const fromMonth = parseInt(document.getElementById('range-from-month').value);
        const fromYear  = parseInt(document.getElementById('range-from-year').value);
        const toMonth   = parseInt(document.getElementById('range-to-month').value);
        const toYear    = parseInt(document.getElementById('range-to-year').value);
        if (fromYear > toYear || (fromYear === toYear && fromMonth > toMonth)) {
          UI.toast('La fecha inicio debe ser anterior a la fecha final', 'warning');
          return;
        }
        state.rangeMonths = _buildMonthRange(fromMonth, fromYear, toMonth, toYear);
        setOpen(false);
        _updateRangeButton();
        refresh();
      });

      const clearBtn = document.getElementById('range-clear');
      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          state.rangeMonths = null;
          setOpen(false);
          _updateRangeButton();
          refresh();
        });
      }
    });

    document.addEventListener('click', (e) => {
      if (!document.getElementById('range-picker-wrapper').contains(e.target)) {
        setOpen(false);
      }
    });
  }

  function _renderRangePopover() {
    const currentYear = new Date().getFullYear();
    const years = [];
    for (let y = currentYear - 3; y <= currentYear + 1; y++) years.push(y);

    const fromMonth = state.rangeMonths ? state.rangeMonths[0].month : state.month;
    const fromYear  = state.rangeMonths ? state.rangeMonths[0].year  : state.year;
    const toMonth   = state.rangeMonths ? state.rangeMonths[state.rangeMonths.length - 1].month : state.month;
    const toYear    = state.rangeMonths ? state.rangeMonths[state.rangeMonths.length - 1].year  : state.year;

    const monthOpts = (sel) => _SHORT_MONTHS.map((n, i) =>
      `<option value="${i+1}"${i+1===sel?' selected':''}>${n}</option>`).join('');
    const yearOpts  = (sel) => years.map(y =>
      `<option value="${y}"${y===sel?' selected':''}>${y}</option>`).join('');

    return `
      <div class="range-popover-inner">
        <div class="range-fields">
          <div class="range-field">
            <span class="range-field-label">Desde</span>
            <div class="range-selects">
              <select id="range-from-month">${monthOpts(fromMonth)}</select>
              <select id="range-from-year">${yearOpts(fromYear)}</select>
            </div>
          </div>
          <span class="range-arrow">→</span>
          <div class="range-field">
            <span class="range-field-label">Hasta</span>
            <div class="range-selects">
              <select id="range-to-month">${monthOpts(toMonth)}</select>
              <select id="range-to-year">${yearOpts(toYear)}</select>
            </div>
          </div>
        </div>
        <div class="range-actions">
          ${state.rangeMonths ? '<button class="btn btn-outline" id="range-clear">Limpiar</button>' : ''}
          <button class="btn btn-primary" id="range-apply">Aplicar</button>
        </div>
      </div>`;
  }

  function _updateRangeButton() {
    const btn = document.getElementById('range-picker-btn');
    const label = document.getElementById('range-picker-label');
    if (!btn || !label) return;
    if (state.rangeMonths && state.rangeMonths.length > 0) {
      const first = state.rangeMonths[0];
      const last  = state.rangeMonths[state.rangeMonths.length - 1];
      label.textContent = `${_SHORT_MONTHS[first.month-1]} ${String(first.year).slice(-2)} – ${_SHORT_MONTHS[last.month-1]} ${String(last.year).slice(-2)}`;
      btn.classList.add('active');
    } else {
      label.textContent = 'Rango de meses';
      btn.classList.remove('active');
    }
    const monthPrev = document.getElementById('month-prev');
    const monthNext = document.getElementById('month-next');
    if (monthPrev) monthPrev.disabled = !!state.rangeMonths;
    if (monthNext) monthNext.disabled = !!state.rangeMonths;
  }

  // ---------- DRILL DOWN ----------
  function drillDown(key, value) {
    state.drillFilter = { key, value };
    state.viewMode = 'table';
    refresh();
  }

  // Jumps to the Gastos table with a filter applied (used from the Presupuesto view).
  function drillDownToExpenses(filter) {
    state.dataType = 'expenses';
    state.viewMode = 'table';
    state.drillFilter = filter;
    refresh();
  }

  function clearDrillFilter() {
    state.drillFilter = null;
    refresh();
  }

  // ---------- CLOSE MODALS ----------
  function bindCloseModals() {
    document.querySelectorAll('.modal-close').forEach(btn => {
      btn.addEventListener('click', () => {
        const modal = btn.closest('.modal-overlay');
        if (modal) UI.closeModal(modal.id);
      });
    });

    document.querySelectorAll('.modal-overlay').forEach(overlay => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) UI.closeModal(overlay.id);
      });
    });
  }

  return { init, refresh, drillDown, drillDownToExpenses, clearDrillFilter, getActiveMonths };
})();

// ---------- INSTALAR COMO APP (PWA) ----------
// El navegador ofrece la instalación solo cuando corresponde: la opción del menú
// "⋯" aparece entonces y desaparece al instalar.
let installPrompt = null;

function setInstallOptionVisible(visible) {
  document.getElementById('menu-install').hidden = !visible;
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  setInstallOptionVisible(true);
});

window.addEventListener('appinstalled', () => {
  installPrompt = null;
  setInstallOptionVisible(false);
  UI.toast('Finper quedó instalada', 'success');
});

document.getElementById('dropdown-install').addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  setInstallOptionVisible(false);
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js')
      .catch(err => console.warn('[PWA] no se pudo registrar el service worker:', err));
  });
}

// Boot
document.addEventListener('DOMContentLoaded', async () => {
  Auth.init();
  const user = await Auth.checkSession();
  if (user) {
    Auth.hideAuthView();
    App.init();
  } else {
    Auth.showAuthView();
    Auth.renderLoginForm();
  }
});
