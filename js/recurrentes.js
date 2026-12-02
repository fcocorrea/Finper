// recurrentes.js — Gastos recurrentes: plantillas que se registran solas cada mes

const Recurring = (() => {
  const MODAL_ID = 'modal-recurring';
  const INSTALLMENTS_METHOD = 'Tarjeta de crédito en cuotas';

  const content = () => document.getElementById('recurring-content');

  function open() {
    renderList();
    UI.openModal(MODAL_ID);
  }

  // Registra los gastos que vencieron desde la última vez; se llama al abrir la app.
  function generateDue() {
    const created = Store.generateRecurring();
    if (created.length) {
      UI.toast(
        created.length === 1 ? 'Se registró 1 gasto recurrente' : `Se registraron ${created.length} gastos recurrentes`,
        'success'
      );
    }
    return created.length;
  }

  // ---------- LISTA ----------
  function renderList() {
    const templates = Store.getRecurring();

    content().innerHTML = `
      <p class="form-hint mb-4">
        Se registran solos el día que indiques, cada mes. Si el monto cambia, edítalo aquí:
        los gastos ya registrados no se modifican.
      </p>
      ${templates.length ? `
        <div class="manage-list">${templates.map(rowHTML).join('')}</div>
      ` : `
        <div class="empty-state">
          <div class="empty-state-text">Aún no tienes gastos recurrentes</div>
          <div class="empty-state-hint">Agrega el arriendo, las cuentas o las suscripciones que pagas todos los meses.</div>
        </div>
      `}
      <div class="modal-footer">
        <button class="btn btn-primary" id="recurring-new">Nuevo gasto recurrente</button>
      </div>
    `;

    document.getElementById('recurring-new').addEventListener('click', () => renderForm());
    content().querySelectorAll('[data-action]').forEach(button => {
      button.addEventListener('click', () => handleAction(button.dataset.action, button.closest('[data-id]').dataset.id));
    });
  }

  function rowHTML(template) {
    const name = UI.escapeHTML(template.comentario);
    const meta = [`Día ${template.dia} de cada mes`, template.categoria, template.medioPago]
      .map(UI.escapeHTML).join(', ');
    return `
      <div class="manage-row recurring-row ${template.activo ? '' : 'is-paused'}" data-id="${template.id}">
        <div class="recurring-info">
          <div class="recurring-name">${name}${template.activo ? '' : ' (en pausa)'}</div>
          <div class="recurring-meta">${meta}</div>
        </div>
        <div class="recurring-amount num">${UI.formatCLP(template.gasto)}</div>
        <div class="manage-row-actions">
          <button class="btn btn-ghost btn-sm" data-action="toggle">${template.activo ? 'Pausar' : 'Reanudar'}</button>
          <button class="btn btn-ghost btn-sm" data-action="edit" aria-label="Editar ${name}">Editar</button>
          <button class="btn btn-ghost btn-sm" data-action="delete" aria-label="Eliminar ${name}">Eliminar</button>
        </div>
      </div>`;
  }

  async function handleAction(action, id) {
    const template = Store.getRecurring().find(t => t.id === id);
    if (!template) return;

    if (action === 'edit') {
      renderForm(template);
    } else if (action === 'toggle') {
      Store.setRecurringActive(id, !template.activo);
      if (!template.activo && Store.generateRecurring().length) App.refresh();
      renderList();
    } else if (action === 'delete') {
      const confirmed = await UI.confirm('¿Eliminar este gasto recurrente?', 'Los gastos ya registrados se mantienen.');
      if (!confirmed) return;
      Store.removeRecurring(id);
      renderList();
      UI.toast('Gasto recurrente eliminado', 'success');
    }
  }

  // ---------- FORMULARIO ----------
  function renderForm(template = null) {
    const isEdit = Boolean(template);
    content().innerHTML = `
      <button class="btn btn-ghost btn-sm" id="recurring-back">← Volver</button>
      <h3 class="modal-section-title">${isEdit ? 'Editar gasto recurrente' : 'Nuevo gasto recurrente'}</h3>
      <div class="form-group">
        <label class="form-label">Nombre</label>
        <input class="form-input" id="rec-nombre" placeholder="Arriendo, Netflix, Gastos comunes..."
          value="${UI.escapeHTML(template?.comentario || '')}" />
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Monto (CLP)</label>
          <input class="form-input" id="rec-monto" type="text" placeholder="0 o =1500+2300"
            value="${template ? template.gasto : ''}" />
        </div>
        <div class="form-group">
          <label class="form-label">Día del mes</label>
          <input class="form-input" id="rec-dia" type="number" min="1" max="31" placeholder="5"
            value="${template?.dia || ''}" />
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Categoría</label>
        <select class="form-select" id="rec-categoria"></select>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label">Tipo</label>
          <select class="form-select" id="rec-tipo"></select>
        </div>
        <div class="form-group">
          <label class="form-label">Medio de pago</label>
          <select class="form-select" id="rec-medioPago"></select>
        </div>
      </div>
      <p class="form-hint">Los días 29 a 31 se ajustan al último día de los meses más cortos.</p>
      <div class="modal-footer">
        <button class="btn btn-outline" id="recurring-cancel">Cancelar</button>
        <button class="btn btn-primary" id="recurring-save">${isEdit ? 'Guardar cambios' : 'Guardar'}</button>
      </div>
    `;

    const categoria = document.getElementById('rec-categoria');
    const tipo = document.getElementById('rec-tipo');
    const medioPago = document.getElementById('rec-medioPago');
    UI.renderSelectOptions(categoria, Store.getCategories(), 'Seleccionar categoría...');
    UI.renderSelectOptions(tipo, Store.getExpenseTypes(), 'Seleccionar tipo...');
    // Pagar en cuotas es una compra puntual: no tiene sentido repetirla cada mes.
    UI.renderSelectOptions(medioPago, Store.getPaymentMethods().filter(m => m !== INSTALLMENTS_METHOD), 'Seleccionar medio...');
    if (template) {
      categoria.value = template.categoria;
      tipo.value = template.tipo;
      medioPago.value = template.medioPago;
    } else {
      const fixedType = Store.getExpenseTypes().find(t => t === 'Fijo');
      if (fixedType) tipo.value = fixedType;
    }
    UI.enableFormulaInput(document.getElementById('rec-monto'));

    document.getElementById('recurring-back').addEventListener('click', renderList);
    document.getElementById('recurring-cancel').addEventListener('click', renderList);
    document.getElementById('recurring-save').addEventListener('click', () => save(template));
    document.getElementById('rec-nombre').focus();
  }

  function save(template) {
    const data = {
      comentario: document.getElementById('rec-nombre').value.trim(),
      gasto: Store.parseCurrency(document.getElementById('rec-monto').value),
      dia: parseInt(document.getElementById('rec-dia').value, 10),
      categoria: document.getElementById('rec-categoria').value,
      tipo: document.getElementById('rec-tipo').value,
      medioPago: document.getElementById('rec-medioPago').value,
    };

    if (!data.comentario || !data.gasto || !data.categoria || !data.tipo || !data.medioPago) {
      UI.toast('Completa los campos obligatorios', 'warning');
      return;
    }
    if (!(data.dia >= 1 && data.dia <= 31)) {
      UI.toast('Indica un día del mes entre 1 y 31', 'warning');
      return;
    }

    if (template) Store.updateRecurring(template.id, data);
    else Store.addRecurring(data);

    const created = Store.generateRecurring();
    if (created.length) {
      UI.toast(created.length === 1 ? 'Se registró 1 gasto de este mes' : `Se registraron ${created.length} gastos`, 'success');
      App.refresh();
    } else {
      UI.toast('Gasto recurrente guardado', 'success');
    }
    renderList();
  }

  return { open, generateDue };
})();
