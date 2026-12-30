// sync.js — Hybrid Supabase sync layer
//
// Reads always come from localStorage (instant, synchronous).
// Writes go to localStorage first, then replicate to Supabase in the background.
// On app start, Supabase data is pulled to refresh localStorage so all devices
// stay in sync.
//
// Tables synced: gastos, ingresos, cuentas_por_pagar_cobrar, ahorros

const Sync = (() => {
  const SUPABASE_URL = 'https://cbecdmhrmbncyfkaztrb.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_i0LokvuzJBb_gN6PJHc2KA_P4ZyuDEB';

  let _db = null;
  let _catMap   = {};  // nombre → id
  let _catById  = {};  // id     → nombre
  let _flushing = null;
  let _retryTimer = null;

  const DELETES_KEY = 'finper_sync_deletes';

  // ── Public init ───────────────────────────────────────────────

  function init() {
    _db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    _loadCategories();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => { flushPending(); });
    }
  }

  // ── Date helpers ──────────────────────────────────────────────

  // Accepts a 2-digit ("26") or 4-digit ("2026") year segment.
  function _fullYear(y) {
    return y.length === 4 ? y : `20${y}`;
  }

  function _dmyToISO(s) {
    // '31-05-26' → '2026-05-31'
    const [d, m, y] = s.split('-');
    return `${_fullYear(y)}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  function _isoToDMY(s) {
    // '2026-05-31T...' → '31-05-26'
    const [y, m, d] = s.split('T')[0].split('-');
    return `${d}-${m}-${y.slice(2)}`;
  }

  function _myToISO(s) {
    // '05-26' → '2026-05-01'
    const [m, y] = s.split('-');
    return `${_fullYear(y)}-${m.padStart(2, '0')}-01`;
  }

  function _isoToMY(s) {
    // '2026-05-01T...' → '05-26'
    const [y, m] = s.split('T')[0].split('-');
    return `${m}-${y.slice(2)}`;
  }

  // First day of the current month, ISO — fallback when a payment month is missing.
  function _currentMonthISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  }

  // ── medio_pago case normalization ─────────────────────────────
  // App stores lowercase 'c'; DB CHECK constraint uses uppercase 'C'.

  const _PAGO_TO_DB = {
    'Tarjeta de crédito':           'Tarjeta de Crédito',
    'Cuenta corriente':             'Cuenta Corriente',
    'Tarjeta de crédito en cuotas': 'Tarjeta de Crédito en cuotas',
  };
  const _PAGO_FROM_DB = Object.fromEntries(
    Object.entries(_PAGO_TO_DB).map(([k, v]) => [v, k])
  );

  // ── Category map ──────────────────────────────────────────────

  async function _loadCategories() {
    if (!_db) return;
    const { data, error } = await _db.from('categorias_gastos').select('id, nombre');
    if (error || !data) return;
    _catMap  = {};
    _catById = {};
    data.forEach(c => { _catMap[c.nombre] = c.id; _catById[c.id] = c.nombre; });
  }

  // ── DB row → App record ───────────────────────────────────────

  function _rowToExpense(row) {
    return {
      _supabase_id: row.id,
      fecha:        _isoToDMY(row.fecha),
      mesPago:      row.mes_pago ? UI.normalizeDateMY(row.mes_pago) : row.mes_pago,
      categoria:    row.categorias_gastos?.nombre || _catById[row.categoria_id] || '',
      gasto:        row.monto,
      comentario:   row.comentario  || '',
      tipo:         row.tipo        || '',
      medioPago:    _PAGO_FROM_DB[row.medio_pago] || row.medio_pago || '',
      cuotaActual:  row.cuota_actual  || null,
      totalCuotas:  row.total_cuotas  || null,
      _created:     row.created_at,
      _updated:     row.updated_at,
    };
  }

  function _rowToIncome(row) {
    return {
      _supabase_id: row.id,
      fecha:        row.mes_periodo ? UI.normalizeDateMY(row.mes_periodo) : row.mes_periodo,
      monto:        row.monto,
      fuente:       row.fuente || '',
      _created:     row.created_at,
      _updated:     row.updated_at,
    };
  }

  function _rowToAccount(row) {
    return {
      _supabase_id: row.id,
      fecha:        _isoToDMY(row.fecha),
      fechaPago:    row.fecha_pago ? _isoToMY(row.fecha_pago) : '',
      persona:      row.persona      || '',
      descripcion:  row.descripcion  || '',
      tipo:         row.tipo         || '',
      monto:        row.monto,
      cuotaActual:  row.cuota_actual || null,
      totalCuotas:  row.total_cuotas || null,
      _created:     row.created_at,
      _updated:     row.updated_at,
    };
  }

  function _rowToSavings(row) {
    return {
      _supabase_id: row.id,
      fecha:        _isoToDMY(row.fecha),
      mesPago:      row.mes_pago ? UI.normalizeDateMY(row.mes_pago) : '',
      categoria:    row.categoria    || '',
      monto:        row.monto,
      descripcion:  row.descripcion  || '',
      institucion:  row.institucion  || '',
      _created:     row.created_at,
      _updated:     row.updated_at,
    };
  }

  // ── App record → DB payload ───────────────────────────────────

  function _expenseToDB(r) {
    const catId = _catMap[r.categoria];
    if (!catId) return null;
    const userId = Auth.getCurrentUserId();
    return {
      user_id:      userId,
      fecha:        _dmyToISO(r.fecha),
      mes_pago:     r.mesPago,
      categoria_id: catId,
      monto:        Store.parseCurrency(r.gasto),
      comentario:   r.comentario  || null,
      tipo:         r.tipo        || null,
      medio_pago:   _PAGO_TO_DB[r.medioPago] || r.medioPago || null,
      cuota_actual: r.cuotaActual || null,
      total_cuotas: r.totalCuotas || null,
      updated_at:   new Date().toISOString(),
    };
  }

  function _incomeToDB(r) {
    const userId = Auth.getCurrentUserId();
    return {
      user_id:     userId,
      fecha:       _myToISO(r.fecha),
      mes_periodo: r.fecha,
      monto:       Store.parseCurrency(r.monto),
      fuente:      r.fuente || '',
      updated_at:  new Date().toISOString(),
    };
  }

  function _accountToDB(r) {
    const userId = Auth.getCurrentUserId();
    return {
      user_id:     userId,
      fecha:       _dmyToISO(r.fecha),
      persona:     r.persona     || '',
      descripcion: r.descripcion || null,
      tipo:        r.tipo,
      monto:       Store.parseCurrency(r.monto),
      fecha_pago:  r.fechaPago ? _myToISO(r.fechaPago) : _currentMonthISO(),
      cuota_actual: r.cuotaActual || null,
      total_cuotas: r.totalCuotas || null,
      updated_at:  new Date().toISOString(),
    };
  }

  function _savingsToDB(r) {
    if (!r.fecha) return null;
    const userId = Auth.getCurrentUserId();
    return {
      user_id:     userId,
      fecha:       _dmyToISO(r.fecha),
      mes_pago:    r.mesPago     || null,
      categoria:   r.categoria   || null,
      monto:       Store.parseCurrency(r.monto),
      descripcion: r.descripcion || null,
      institucion: r.institucion || null,
      updated_at:  new Date().toISOString(),
    };
  }

  const _TABLES = {
    expenses:     { table: 'gastos',                   toDB: _expenseToDB,     toApp: _rowToExpense     },
    incomes:      { table: 'ingresos',                 toDB: _incomeToDB,      toApp: _rowToIncome      },
    accounts:     { table: 'cuentas_por_pagar_cobrar', toDB: _accountToDB,     toApp: _rowToAccount     },
    savings:      { table: 'ahorros',                  toDB: _savingsToDB,     toApp: _rowToSavings     },
  };

  // ── Ensure categories exist in Supabase ──────────────────────

  async function _ensureCategories(names) {
    const missing = [...new Set(names)].filter(n => n && !_catMap[n]);
    if (!missing.length) return;

    const userId = Auth.getCurrentUserId();

    // Insert new ones — ignore errors (e.g. duplicate key if category already exists)
    const { data: inserted } = await _db
      .from('categorias_gastos')
      .insert(missing.map(nombre => ({ nombre, user_id: userId })))
      .select('id, nombre');

    if (inserted?.length) {
      inserted.forEach(c => { _catMap[c.nombre] = c.id; _catById[c.id] = c.nombre; });
    }

    // Re-fetch any that are still unmapped (they already existed in Supabase)
    const stillMissing = missing.filter(n => !_catMap[n]);
    if (stillMissing.length) {
      const { data: existing } = await _db
        .from('categorias_gastos')
        .select('id, nombre')
        .in('nombre', stillMissing);
      if (existing?.length) {
        existing.forEach(c => { _catMap[c.nombre] = c.id; _catById[c.id] = c.nombre; });
      }
    }
  }

  // ── ID generator (for pulled records) ────────────────────────

  let _seq = 0;
  function _newId() {
    return Date.now().toString(36) + (++_seq).toString(36) + Math.random().toString(36).slice(2, 8);
  }

  // ── Pending deletes (tombstones) ─────────────────────────────

  function _readDeletes() {
    try {
      const list = JSON.parse(localStorage.getItem(DELETES_KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch { return []; }
  }

  function _writeDeletes(list) {
    localStorage.setItem(DELETES_KEY, JSON.stringify(list));
  }

  function _deleteKey(type, supabaseId) {
    return `${type}:${supabaseId}`;
  }

  function _queueDelete(type, supabaseId) {
    const list = _readDeletes();
    const key = _deleteKey(type, supabaseId);
    if (!list.some(d => _deleteKey(d.type, d.supabaseId) === key)) {
      list.push({ type, supabaseId });
      _writeDeletes(list);
    }
  }

  function _unqueueDelete(type, supabaseId) {
    const key = _deleteKey(type, supabaseId);
    _writeDeletes(_readDeletes().filter(d => _deleteKey(d.type, d.supabaseId) !== key));
  }

  // ── Merge helper ─────────────────────────────────────────────
  // Replaces confirmed records with fresh Supabase data while
  // preserving local-only records (no _supabase_id), local pending
  // edits (_dirty), pending deletes and custom local columns — so a
  // failed or in-flight push never causes data loss on the next pull.

  function _mergeIntoStorage(type, key, supabaseRecords) {
    const local = JSON.parse(localStorage.getItem(key) || '[]');
    const deleted = new Set(
      _readDeletes().filter(d => d.type === type).map(d => String(d.supabaseId))
    );
    const localBySupabaseId = new Map();
    const pendingAdds = [];
    local.forEach(r => {
      if (!r._supabase_id) pendingAdds.push(r);
      else localBySupabaseId.set(String(r._supabase_id), r);
    });

    const remote = supabaseRecords
      .filter(r => !deleted.has(String(r._supabase_id)))
      .map(r => {
        const localRecord = localBySupabaseId.get(String(r._supabase_id));
        if (!localRecord) return r;
        if (localRecord._dirty) return localRecord;
        const extras = {};
        Object.keys(localRecord).forEach(key => {
          if (!(key in r) && key !== 'id' && key !== '_dirty') extras[key] = localRecord[key];
        });
        return Object.keys(extras).length ? { ...r, ...extras } : r;
      });

    const remoteIds = new Set(remote.map(r => String(r._supabase_id)));
    const dirtyOnly = [...localBySupabaseId.values()]
      .filter(r => r._dirty && !remoteIds.has(String(r._supabase_id)));

    localStorage.setItem(key, JSON.stringify([...remote, ...dirtyOnly, ...pendingAdds]));
  }

  // ── Pull: Supabase → localStorage ────────────────────────────

  async function pull() {
    if (!_db) return false;
    // Ensure session is restored before querying (Supabase client recovers async)
    const { data: { session } } = await _db.auth.getSession();
    if (!session) return false;
    try {
      await _loadCategories();

      const [expRes, incRes, accRes, savRes] = await Promise.all([
        _db.from('gastos').select('*, categorias_gastos(nombre)').order('fecha', { ascending: false }),
        _db.from('ingresos').select('*').order('fecha', { ascending: false }),
        _db.from('cuentas_por_pagar_cobrar').select('*').order('fecha', { ascending: false }),
        _db.from('ahorros').select('*').order('fecha', { ascending: false }),
      ]);

      let ok = true;

      if (expRes.error) {
        ok = false;
        console.error('[Sync] pull expenses:', expRes.error.message);
      } else {
        _mergeIntoStorage('expenses', 'finper_expenses', expRes.data.map(r => ({ id: _newId(), ..._rowToExpense(r) })));
      }

      if (incRes.error) {
        ok = false;
        console.error('[Sync] pull incomes:', incRes.error.message);
      } else {
        _mergeIntoStorage('incomes', 'finper_incomes', incRes.data.map(r => ({ id: _newId(), ..._rowToIncome(r) })));
      }

      if (accRes.error) {
        ok = false;
        console.error('[Sync] pull accounts:', accRes.error.message);
      } else {
        _mergeIntoStorage('accounts', 'finper_accounts', accRes.data.map(r => ({ id: _newId(), ..._rowToAccount(r) })));
      }

      if (savRes.error) {
        ok = false;
        console.error('[Sync] pull savings:', savRes.error.message);
      } else {
        _mergeIntoStorage('savings', 'finper_savings', savRes.data.map(r => ({ id: _newId(), ..._rowToSavings(r) })));
      }

      return ok;
    } catch (e) {
      console.error('[Sync] pull failed:', e);
      return false;
    }
  }

  function _scheduleRetry() {
    if (_retryTimer || typeof window === 'undefined') return;
    _retryTimer = window.setTimeout(() => {
      _retryTimer = null;
      flushPending();
    }, 15000);
  }

  function _clearDirty(type, localId, expectedUpdated) {
    const key = `finper_${type}`;
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    const idx = list.findIndex(r => r.id === localId);
    if (idx === -1 || list[idx]._updated !== expectedUpdated) return;
    delete list[idx]._dirty;
    localStorage.setItem(key, JSON.stringify(list));
  }

  // ── pushAdd ───────────────────────────────────────────────────

  async function pushAdd(type, record) {
    if (!_db) return false;
    const mapping = _TABLES[type];
    if (!mapping) return false;
    if (type === 'expenses') await _ensureCategories([record.categoria]);
    const payload = mapping.toDB(record);
    if (!payload) { _scheduleRetry(); return false; }

    const { data, error } = await _db.from(mapping.table).insert(payload).select('id').single();
    if (error) {
      console.error(`[Sync] pushAdd ${type}:`, error.message);
      _scheduleRetry();
      return false;
    }

    if (data?.id) {
      const key  = `finper_${type}`;
      const list = JSON.parse(localStorage.getItem(key) || '[]');
      const idx  = list.findIndex(r => r.id === record.id);
      if (idx !== -1) {
        list[idx]._supabase_id = data.id;
        localStorage.setItem(key, JSON.stringify(list));
      }
    }
    return true;
  }

  // ── pushUpdate ────────────────────────────────────────────────

  async function pushUpdate(type, record) {
    if (!_db || !record._supabase_id) return false;
    const mapping = _TABLES[type];
    if (!mapping) return false;
    if (type === 'expenses') await _ensureCategories([record.categoria]);
    const payload = mapping.toDB(record);
    if (!payload) { _scheduleRetry(); return false; }
    const expectedUpdated = record._updated;

    const { error } = await _db.from(mapping.table).update(payload).eq('id', record._supabase_id);
    if (error) {
      console.error(`[Sync] pushUpdate ${type}:`, error.message);
      _scheduleRetry();
      return false;
    }
    _clearDirty(type, record.id, expectedUpdated);
    return true;
  }

  // ── pushRemove ────────────────────────────────────────────────

  async function pushRemove(type, supabaseId) {
    if (!_db || !supabaseId) return false;
    const mapping = _TABLES[type];
    if (!mapping) return false;
    _queueDelete(type, supabaseId);

    const { error } = await _db.from(mapping.table).delete().eq('id', supabaseId);
    if (error) {
      console.error(`[Sync] pushRemove ${type}:`, error.message);
      _scheduleRetry();
      return false;
    }
    _unqueueDelete(type, supabaseId);
    return true;
  }

  // ── pushBulkAdd ───────────────────────────────────────────────

  async function pushBulkAdd(type, records) {
    if (!_db || !records.length) return false;
    const mapping = _TABLES[type];
    if (!mapping) return false;

    if (type === 'expenses') await _ensureCategories(records.map(r => r.categoria));

    // Record and payload must stay paired: toDB() can return null, and filtering
    // the payloads alone would shift them out of step with `records`, stamping
    // _supabase_id onto the wrong rows.
    const pairs = records
      .map(record => ({ record, payload: mapping.toDB(record) }))
      .filter(p => p.payload);

    const skipped = records.length - pairs.length;
    if (skipped) console.warn(`[Sync] pushBulkAdd ${type}: ${skipped} registro(s) sin payload válido, no se subieron`);
    if (!pairs.length) { _scheduleRetry(); return false; }

    const { data, error } = await _db.from(mapping.table).insert(pairs.map(p => p.payload)).select('id');
    if (error) {
      console.error(`[Sync] pushBulkAdd ${type}:`, error.message);
      _scheduleRetry();
      return false;
    }
    if (!data?.length) { _scheduleRetry(); return false; }

    // ponytail: relies on RETURNING echoing the VALUES order, which a plain
    // multi-row INSERT does. If that ever breaks, insert one row at a time.
    const key  = `finper_${type}`;
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    pairs.forEach(({ record }, i) => {
      if (!data[i]?.id) return;
      const idx = list.findIndex(rec => rec.id === record.id);
      if (idx !== -1) list[idx]._supabase_id = data[i].id;
    });
    localStorage.setItem(key, JSON.stringify(list));
    return true;
  }

  // ── Reintento de operaciones pendientes ──────────────────────
  // Sube altas sin _supabase_id, ediciones marcadas _dirty y borrados
  // pendientes. Se ejecuta al iniciar, al recuperar conexión y tras fallos.

  async function flushPending() {
    if (!_db) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (_flushing) return _flushing;
    _flushing = (async () => {
      try {
        for (const pending of _readDeletes()) {
          await pushRemove(pending.type, pending.supabaseId);
        }
        for (const type of Object.keys(_TABLES)) {
          for (const record of Store.getAll(type)) {
            if (!record._supabase_id) {
              await pushAdd(type, record);
            } else if (record._dirty) {
              await pushUpdate(type, record);
            }
          }
        }
      } catch (e) {
        console.error('[Sync] flushPending:', e);
        _scheduleRetry();
      }
    })();
    try {
      await _flushing;
    } finally {
      _flushing = null;
    }
  }

  return { init, pull, pushAdd, pushUpdate, pushRemove, pushBulkAdd, flushPending };
})();
