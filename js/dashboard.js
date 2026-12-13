// dashboard.js — Metrics & Charts (Chart.js)

const Dashboard = (() => {
  let barChart = null;
  let accountsChart = null;
  // El Resumen es una vista de solo gráficos: se guardan las instancias para
  // destruirlas antes de re-renderizar y no dejar canvases huérfanos.
  const resumenCharts = [];

  // Colores de los gráficos: se leen de los tokens del CSS en cada render para
  // seguir el tema claro/oscuro y mantener una sola fuente de verdad.
  const _token = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const T = {
    get income() { return _token('--chart-income'); },
    get expense() { return _token('--chart-expense'); },
    get savings() { return _token('--chart-savings'); },
    get text() { return _token('--color-text'); },
    get muted() { return _token('--color-muted'); },
    get surface() { return _token('--color-surface'); },
    get grid() { return _token('--chart-grid'); },
    get accent() { return _token('--color-accent'); },
    get free() { return _token('--fill-success'); },
    get danger() { return _token('--fill-danger'); },
    fade(hex) {
      const n = parseInt(hex.slice(1), 16);
      return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, 0.12)`;
    },
  };

  function render(dataType, months) {
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    resumenCharts.splice(0).forEach(chart => chart.destroy());
    const container = document.getElementById('view-dashboard');
    if (dataType === 'resumen') {
      renderResumenDashboard(container, months);
    } else if (dataType === 'presupuesto') {
      renderPresupuestoDashboard(container, months);
    } else if (dataType === 'incomes') {
      renderIncomesDashboard(container, months);
    } else if (dataType === 'accounts') {
      renderAccountsDashboard(container, months);
    } else if (dataType === 'savings') {
      renderSavingsDashboard(container, months);
    } else {
      renderExpensesDashboard(container, months);
    }
  }

  // ---------- RESUMEN ----------
  // Overview de solo gráficos: gastos, ingresos, cuentas y ahorro se leen
  // directamente de los charts, sin tarjetas de métricas intermedias.
  // Texto al centro de un doughnut (ingreso total) sin plugins externos.
  const centerLabelPlugin = {
    id: 'centerLabel',
    afterDraw(chart, _args, opts) {
      if (!opts || !opts.value) return;
      const arc = chart.getDatasetMeta(0)?.data?.[0];
      if (!arc) return;
      const { ctx } = chart;
      const family = Chart.defaults.font.family;
      const hasDaily = Boolean(opts.daily);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = T.muted;
      ctx.font = `500 11px ${family}`;
      ctx.fillText(opts.label, arc.x, arc.y + (hasDaily ? -26 : -14));
      ctx.fillStyle = T.text;
      ctx.font = `700 16px ${family}`;
      ctx.fillText(opts.value, arc.x, arc.y + (hasDaily ? -8 : 4));
      if (opts.note) {
        ctx.fillStyle = opts.noteColor || T.muted;
        ctx.font = `600 11px ${family}`;
        ctx.fillText(opts.note, arc.x, arc.y + 22);
      }
      if (opts.daily) {
        ctx.fillStyle = T.muted;
        ctx.font = `500 9px ${family}`;
        ctx.fillText(opts.daily.label, arc.x, arc.y + 12);
        ctx.fillStyle = opts.daily.color || T.text;
        ctx.font = `700 13px ${family}`;
        ctx.fillText(opts.daily.value, arc.x, arc.y + 27);
      }
      ctx.restore();
    },
  };

  function addResumenChart(id, config) {
    const canvas = document.getElementById(id);
    if (!canvas) return;
    resumenCharts.push(new Chart(canvas.getContext('2d'), config));
  }

  const resumenEmpty = (text, hint) => `
    <div class="resumen-empty">
      <div class="resumen-empty-text">${text}</div>
      <div class="resumen-empty-hint">${hint}</div>
    </div>`;

  function renderResumenDashboard(container, months) {
    const totalIncome  = months.reduce((s, { month, year }) => s + Store.getTotalIncome(month, year), 0);
    const totalExpense = months.reduce((s, { month, year }) => s + Store.getTotalExpenses(month, year), 0);
    const totalSavings = months.reduce((s, { month, year }) => s + Store.getTotalSavings(month, year), 0);
    const accounts = Store.getByMonths('accounts', months);
    const totalReceivable = accounts.filter(a => a.tipo === 'Cuentas por cobrar')
      .reduce((s, a) => s + Store.parseCurrency(a.monto), 0);
    const totalPayable = accounts.filter(a => a.tipo === 'Cuentas por pagar')
      .reduce((s, a) => s + Store.parseCurrency(a.monto), 0);

    const isRange = months.length > 1;
    const first = months[0];
    const last = months[months.length - 1];
    const periodLabel = isRange
      ? `${UI.getMonthLabel(first.month, first.year)} – ${UI.getMonthLabel(last.month, last.year)}`
      : UI.getMonthLabel(first.month, first.year);
    const periodWord = isRange ? 'del período' : 'del mes';
    const trendMonths = isRange ? months : lastMonths(first, 6);
    const hasFlow = totalIncome > 0 || totalExpense > 0 || totalSavings > 0 || totalPayable > 0;
    const hasTrend = trendMonths.some(({ month, year }) =>
      Store.getTotalIncome(month, year) + Store.getTotalExpenses(month, year) + Store.getTotalSavings(month, year) > 0);
    const cardSummary = Store.getCardSummary();
    const free = totalIncome - totalExpense - totalSavings - totalPayable;
    const daily = dailyAllowance(months, free);

    const flowTitle = daily
      ? ` title="Disponible ${UI.formatCLP(free)} entre los ${daily.daysLeft} días que quedan del mes"`
      : '';

    container.innerHTML = `
      <div class="resumen-grid fade-in">
        <div class="chart-container resumen-panel">
          <div class="card-header">
            <h3 class="card-title">Flujo ${periodWord}</h3>
            <span class="card-subtitle">${periodLabel}</span>
          </div>
          ${hasFlow
            ? `<div class="resumen-chart"><canvas id="chart-resumen-flow" role="img"${flowTitle} aria-label="Distribución del ingreso entre gastos, ahorro, cuentas por pagar y disponible"></canvas></div>`
            : resumenEmpty('Sin movimientos', 'Registra un ingreso o un gasto para ver el flujo.')}
        </div>

        <div class="chart-container resumen-panel resumen-panel--wide">
          <div class="card-header">
            <h3 class="card-title">Evolución</h3>
            <span class="card-subtitle">${isRange ? 'Meses seleccionados' : 'Últimos 6 meses'}</span>
          </div>
          ${hasTrend
            ? '<div class="resumen-chart"><canvas id="chart-resumen-trend" role="img" aria-label="Ingresos, gastos y ahorro por mes"></canvas></div>'
            : resumenEmpty('Sin datos aún', 'Cuando registres movimientos verás la evolución mes a mes.')}
        </div>

        <div class="chart-container resumen-panel">
          <div class="card-header">
            <h3 class="card-title">Cuentas</h3>
            <span class="card-subtitle">${accounts.length
              ? `${UI.formatCLP(totalReceivable)} por cobrar · ${UI.formatCLP(totalPayable)} por pagar`
              : ''}</span>
          </div>
          ${accounts.length
            ? '<div class="resumen-chart"><canvas id="chart-resumen-accounts" role="img" aria-label="Cuentas por cobrar y por pagar por persona"></canvas></div>'
            : resumenEmpty('Sin cuentas', 'No hay cuentas por cobrar ni por pagar en el período.')}
        </div>

        <div class="chart-container resumen-panel">
          <div class="card-header">
            <h3 class="card-title">Ahorros</h3>
            <span class="card-subtitle">${UI.formatCLP(totalSavings)}</span>
          </div>
          ${totalSavings > 0
            ? '<div class="resumen-chart"><canvas id="chart-resumen-savings" role="img" aria-label="Ahorro por categoría"></canvas></div>'
            : resumenEmpty('Sin ahorros', 'Aún no registras ahorros en el período.')}
        </div>

        ${cardSummaryHTML(cardSummary)}
      </div>`;

    if (hasFlow) renderResumenFlowChart(totalIncome, totalExpense, totalSavings, totalPayable, daily);
    if (hasTrend) renderResumenTrendChart(trendMonths);
    if (accounts.length) renderResumenAccountsChart(accounts);
    if (totalSavings > 0) renderResumenSavingsChart(months);
    if (cardSummary) renderResumenCardChart(cardSummary);
    bindCardSummary(container);
  }

  // Lo que se pagará con la tarjeta en los próximos meses. No depende del mes
  // seleccionado: mira hacia adelante desde la próxima facturación.
  function cardSummaryHTML(summary) {
    if (!summary) {
      return `
        <div class="chart-container resumen-panel resumen-panel--full-md">
          <div class="card-header"><h3 class="card-title">Tarjeta de crédito</h3></div>
          <div class="resumen-empty">
            <div class="resumen-empty-text">Configura tu fecha de facturación</div>
            <div class="resumen-empty-hint">Con ella verás cuánto pagarás cada mes.</div>
            <button class="btn btn-primary" id="card-config-billing">Configurar fecha</button>
          </div>
        </div>`;
    }

    const { billing, daysToBilling, schedule } = summary;
    const cutIn = daysToBilling <= 0 ? 'hoy' : daysToBilling === 1 ? 'mañana' : `en ${daysToBilling} días`;
    const hasPayments = schedule.some(row => row.total > 0);
    return `
      <div class="chart-container resumen-panel resumen-panel--full-md">
        <div class="card-header">
          <h3 class="card-title">Tarjeta de crédito</h3>
          <span class="card-subtitle">Corte ${UI.formatDateDMY(billing)} (${cutIn})</span>
        </div>
        ${hasPayments
          ? '<div class="resumen-chart"><canvas id="chart-resumen-card" role="img" aria-label="Pagos de tarjeta por mes"></canvas></div>'
          : resumenEmpty('Sin pagos de tarjeta', 'No hay compras con tarjeta en los próximos meses.')}
      </div>`;
  }

  function bindCardSummary(container) {
    container.querySelector('#card-config-billing')?.addEventListener('click', () => Archivo.openBilling());
  }

  // Reparto del ingreso: a dónde se fueron los gastos, el ahorro y las cuentas
  // por pagar, y cuánto queda libre (o falta) en el período.
  function renderResumenFlowChart(income, expense, savings, payable, daily) {
    const slices = [
      ['Gastos', expense, T.expense],
      ['Ahorro', savings, T.savings],
      ['Cuentas por pagar', payable, T.accent],
    ].filter(([, value]) => value > 0);
    const free = income - expense - savings - payable;
    if (free > 0) slices.push(['Disponible', free, T.free]);
    const total = slices.reduce((s, [, value]) => s + value, 0);

    addResumenChart('chart-resumen-flow', {
      type: 'doughnut',
      data: {
        labels: slices.map(([label]) => label),
        datasets: [{
          data: slices.map(([, value]) => value),
          backgroundColor: slices.map(([, , color]) => color),
          borderColor: T.surface,
          borderWidth: 2,
          hoverOffset: 4,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '64%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: T.text, usePointStyle: true, boxWidth: 8, font: { size: 10 }, padding: 10 },
          },
          tooltip: {
            callbacks: {
              label: ctx => `${ctx.label}: ${UI.formatCLP(ctx.raw)} (${total ? Math.round((ctx.raw / total) * 100) : 0}%)`,
            },
          },
          centerLabel: {
            label: 'Ingresos',
            value: UI.formatCLP(income),
            note: free < 0 ? `Déficit ${UI.formatCLP(-free)}` : '',
            noteColor: T.danger,
            daily: free > 0 && daily ? {
              label: 'Gasto diario permitido',
              value: UI.formatCLP(daily.amount),
              color: T.free,
            } : null,
          },
        },
      },
      plugins: [centerLabelPlugin],
    });
  }

  function renderResumenTrendChart(trendMonths) {
    const labels = trendMonths.map(({ month, year }) => shortMonthLabel(month, year));
    const fullLabels = trendMonths.map(({ month, year }) => UI.getMonthLabel(month, year));
    const series = (label, color, values) => ({
      label,
      data: values,
      borderColor: color,
      backgroundColor: T.fade(color),
      tension: 0.35,
      borderWidth: 2,
      pointRadius: 3,
      pointBackgroundColor: color,
      pointBorderWidth: 0,
    });

    addResumenChart('chart-resumen-trend', {
      type: 'line',
      data: {
        labels,
        datasets: [
          series('Ingresos', T.income, trendMonths.map(({ month, year }) => Store.getTotalIncome(month, year))),
          series('Gastos', T.expense, trendMonths.map(({ month, year }) => Store.getTotalExpenses(month, year))),
          series('Ahorro', T.savings, trendMonths.map(({ month, year }) => Store.getTotalSavings(month, year))),
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: T.text, usePointStyle: true, boxWidth: 8, font: { size: 10 }, padding: 10 },
          },
          tooltip: {
            callbacks: {
              title: items => fullLabels[items[0].dataIndex],
              label: ctx => `${ctx.dataset.label}: ${UI.formatCLP(ctx.raw)}`,
            },
          },
        },
        scales: {
          x: { ticks: { color: T.muted, font: { size: 10 } }, grid: { color: T.grid } },
          y: { ticks: { color: T.muted, callback: v => UI.formatCLP(v) }, grid: { color: T.grid } },
        },
      },
    });
  }

  function renderResumenAccountsChart(accounts) {
    const personMap = {};
    accounts.forEach(a => {
      if (a.tipo !== 'Cuentas por cobrar' && a.tipo !== 'Cuentas por pagar') return;
      const name = a.persona || 'Desconocido';
      if (!personMap[name]) personMap[name] = { cobrar: 0, pagar: 0 };
      const amount = Store.parseCurrency(a.monto);
      if (a.tipo === 'Cuentas por cobrar') personMap[name].cobrar += amount;
      else personMap[name].pagar += amount;
    });
    const persons = Object.entries(personMap)
      .sort(([, a], [, b]) => (b.cobrar + b.pagar) - (a.cobrar + a.pagar));

    addResumenChart('chart-resumen-accounts', {
      type: 'bar',
      data: {
        labels: persons.map(([name]) => name),
        datasets: [
          { label: 'Por cobrar', data: persons.map(([, v]) => v.cobrar), backgroundColor: T.income, borderRadius: 4, maxBarThickness: 18 },
          { label: 'Por pagar', data: persons.map(([, v]) => v.pagar), backgroundColor: T.expense, borderRadius: 4, maxBarThickness: 18 },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: 'y',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: T.text, usePointStyle: true, boxWidth: 8, font: { size: 10 }, padding: 10 },
          },
          tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${UI.formatCLP(ctx.raw)}` } },
        },
        scales: {
          x: { ticks: { color: T.muted, callback: v => UI.formatCLP(v) }, grid: { color: T.grid } },
          y: { ticks: { color: T.text, font: { size: 11, weight: '600' } }, grid: { display: false } },
        },
      },
    });
  }

  function renderResumenSavingsChart(months) {
    const map = {};
    Store.getByMonths('savings', months).forEach(r => {
      const cat = r.categoria || 'Sin categoría';
      map[cat] = (map[cat] || 0) + Store.parseCurrency(r.monto);
    });
    let sorted = Object.entries(map).sort((a, b) => b[1] - a[1]);
    // Muchas categorías hacen ilegible el doughnut: se agrupan las menores en "Otras".
    if (sorted.length > 5) {
      const rest = sorted.slice(5).reduce((s, [, value]) => s + value, 0);
      sorted = [...sorted.slice(0, 5), ['Otras', rest]];
    }
    const total = sorted.reduce((s, [, value]) => s + value, 0);

    addResumenChart('chart-resumen-savings', {
      type: 'doughnut',
      data: {
        labels: sorted.map(([cat]) => cat),
        datasets: [{
          data: sorted.map(([, value]) => value),
          backgroundColor: chartColors(sorted.length),
          borderColor: T.surface,
          borderWidth: 2,
          hoverOffset: 4,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: T.text, usePointStyle: true, boxWidth: 8, font: { size: 10 }, padding: 8 },
          },
          tooltip: {
            callbacks: {
              label: ctx => `${ctx.label}: ${UI.formatCLP(ctx.raw)} (${total ? Math.round((ctx.raw / total) * 100) : 0}%)`,
            },
          },
        },
      },
    });
  }

  function renderResumenCardChart(summary) {
    const { schedule } = summary;
    const labels = schedule.map(({ month, year }) => shortMonthLabel(month, year));
    const fullLabels = schedule.map(({ month, year }) => UI.getMonthLabel(month, year));

    addResumenChart('chart-resumen-card', {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Compras del mes',
            data: schedule.map(row => Math.max(row.total - row.installments, 0)),
            backgroundColor: T.expense, borderRadius: 4, maxBarThickness: 26, stack: 'pagos',
          },
          {
            label: 'En cuotas',
            data: schedule.map(row => row.installments),
            backgroundColor: T.savings, borderRadius: 4, maxBarThickness: 26, stack: 'pagos',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: T.text, usePointStyle: true, boxWidth: 8, font: { size: 10 }, padding: 10 },
          },
          tooltip: {
            callbacks: {
              title: items => fullLabels[items[0].dataIndex],
              label: ctx => `${ctx.dataset.label}: ${UI.formatCLP(ctx.raw)}`,
              footer: items => `Total: ${UI.formatCLP(schedule[items[0].dataIndex].total)}`,
            },
          },
        },
        scales: {
          x: { stacked: true, ticks: { color: T.muted, font: { size: 10 } }, grid: { display: false } },
          y: { stacked: true, ticks: { color: T.muted, callback: v => UI.formatCLP(v) }, grid: { color: T.grid } },
        },
      },
    });
  }

  // ---------- EXPENSES ----------
  function renderExpensesDashboard(container, months) {
    const isRange = months.length > 1;
    const { month, year } = months[0];

    if (!isRange) {
      const totalExpense = Store.getTotalExpenses(month, year);
      const monthExpenses = Store.getByMonth('expenses', month, year);

      container.innerHTML = `
        <div class="metrics-grid fade-in">
          <div class="metric-card">
            <div class="metric-label">Total Gastos del Mes</div>
            <div class="metric-value negative">${UI.formatCLP(totalExpense)}</div>
            <div class="metric-detail">${monthExpenses.length} registro(s)</div>
          </div>
        </div>
        <div class="charts-grid fade-in">
          <div class="chart-container">
            <div class="card-header">
              <h3 class="card-title">Gastos por</h3>
              <div class="toggle-group" id="bar-toggle">
                <button class="toggle-btn active" data-group="categoria">Categoría</button>
                <button class="toggle-btn" data-group="tipo">Tipo</button>
                <button class="toggle-btn" data-group="medioPago">Medio</button>
              </div>
            </div>
            <canvas id="chart-bar"></canvas>
          </div>
          <div class="chart-container">
            <div class="card-header"><h3 class="card-title">Evolución de Gastos</h3></div>
            <canvas id="chart-expense-line"></canvas>
          </div>
        </div>`;

      renderExpenseLineChart(month, year);
      renderBarChart(month, year, 'categoria');
      document.getElementById('bar-toggle').addEventListener('click', e => {
        const btn = e.target.closest('.toggle-btn');
        if (!btn) return;
        document.querySelectorAll('#bar-toggle .toggle-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        renderBarChart(month, year, btn.dataset.group);
      });
      return;
    }

    // Multi-month
    const totalIncome  = months.reduce((s, {month: m, year: y}) => s + Store.getTotalIncome(m, y), 0);
    const totalExpense = months.reduce((s, {month: m, year: y}) => s + Store.getTotalExpenses(m, y), 0);
    const remaining    = totalIncome - totalExpense;

    container.innerHTML = `
      <div class="metrics-grid fade-in">
        <div class="metric-card">
          <div class="metric-label">Total Gastos (${months.length} meses)</div>
          <div class="metric-value negative">${UI.formatCLP(totalExpense)}</div>
          <div class="metric-detail">Promedio: ${UI.formatCLP(Math.round(totalExpense / months.length))}/mes</div>
        </div>
        <div class="metric-card success">
          <div class="metric-label">Total Ingresos (${months.length} meses)</div>
          <div class="metric-value positive">${UI.formatCLP(totalIncome)}</div>
          <div class="metric-detail">Promedio: ${UI.formatCLP(Math.round(totalIncome / months.length))}/mes</div>
        </div>
        <div class="metric-card accent">
          <div class="metric-label">Balance del Rango</div>
          <div class="metric-value ${remaining >= 0 ? 'positive' : 'negative'}">${UI.formatCLP(remaining)}</div>
          <div class="metric-detail">Ingresos – Gastos</div>
        </div>
      </div>
      <div class="charts-grid fade-in">
        <div class="chart-container">
          <div class="card-header">
            <h3 class="card-title">Gastos por</h3>
            <div class="toggle-group" id="bar-toggle">
              <button class="toggle-btn active" data-group="categoria">Categoría</button>
              <button class="toggle-btn" data-group="tipo">Tipo</button>
              <button class="toggle-btn" data-group="medioPago">Medio</button>
            </div>
          </div>
          <canvas id="chart-bar"></canvas>
        </div>
        <div class="chart-container">
          <div class="card-header"><h3 class="card-title">Evolución de Gastos</h3></div>
          <canvas id="chart-expense-line"></canvas>
        </div>
      </div>`;

    renderMultiMonthExpenseLineChart(months);
    renderMultiMonthBarChart(months, 'categoria');
    document.getElementById('bar-toggle').addEventListener('click', e => {
      const btn = e.target.closest('.toggle-btn');
      if (!btn) return;
      document.querySelectorAll('#bar-toggle .toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderMultiMonthBarChart(months, btn.dataset.group);
    });
  }

  // ---------- INCOMES ----------
  function renderIncomesDashboard(container, months) {
    const isRange = months.length > 1;
    const { month, year } = months[0];

    if (!isRange) {
      const totalIncome = Store.getTotalIncome(month, year);
      const incomes = Store.getByMonth('incomes', month, year);
      const sourceMap = {};
      incomes.forEach(i => {
        const src = i.fuente || 'Sin fuente';
        sourceMap[src] = (sourceMap[src] || 0) + Store.parseCurrency(i.monto);
      });

      container.innerHTML = `
        <div class="metrics-grid fade-in">
          <div class="metric-card">
            <div class="metric-label">Total Ingresos del Mes</div>
            <div class="metric-value positive">${UI.formatCLP(totalIncome)}</div>
            <div class="metric-detail">${incomes.length} registro(s)</div>
          </div>
        </div>
        <div class="charts-grid fade-in">
          <div class="chart-container">
            <div class="card-header"><h3 class="card-title">Ingresos por Fuente</h3></div>
            <canvas id="chart-income-bar"></canvas>
          </div>
          <div class="chart-container">
            <div class="card-header"><h3 class="card-title">Evolución de Ingresos</h3></div>
            <canvas id="chart-income-line"></canvas>
          </div>
        </div>`;

      new Chart(document.getElementById('chart-income-bar').getContext('2d'), {
        type: 'bar',
        data: {
          labels: Object.keys(sourceMap),
          datasets: [{ label: 'Monto', data: Object.values(sourceMap), backgroundColor: chartColors(Object.keys(sourceMap).length), borderRadius: 6 }]
        },
        options: chartBarOptions()
      });
      renderIncomeLineChart(month, year);
      return;
    }

    // Multi-month
    const totalIncome  = months.reduce((s, {month: m, year: y}) => s + Store.getTotalIncome(m, y), 0);
    const allIncomes   = Store.getByMonths('incomes', months);
    const labels       = months.map(({month: m, year: y}) => UI.getMonthLabel(m, y));

    container.innerHTML = `
      <div class="metrics-grid fade-in">
        <div class="metric-card">
          <div class="metric-label">Total Ingresos (${months.length} meses)</div>
          <div class="metric-value positive">${UI.formatCLP(totalIncome)}</div>
          <div class="metric-detail">${allIncomes.length} registro(s)</div>
        </div>
        <div class="metric-card accent">
          <div class="metric-label">Promedio Mensual</div>
          <div class="metric-value positive">${UI.formatCLP(Math.round(totalIncome / months.length))}</div>
        </div>
      </div>
      <div class="charts-grid fade-in">
        <div class="chart-container">
          <div class="card-header"><h3 class="card-title">Ingresos por Fuente</h3></div>
          <canvas id="chart-income-bar"></canvas>
        </div>
        <div class="chart-container">
          <div class="card-header"><h3 class="card-title">Evolución de Ingresos</h3></div>
          <canvas id="chart-income-line"></canvas>
        </div>
      </div>`;

    const sourceMonthMap = {};
    months.forEach(({month: m, year: y}, idx) => {
      Store.getByMonth('incomes', m, y).forEach(i => {
        const src = i.fuente || 'Sin fuente';
        if (!sourceMonthMap[src]) sourceMonthMap[src] = new Array(months.length).fill(0);
        sourceMonthMap[src][idx] += Store.parseCurrency(i.monto);
      });
    });
    const sortedSources = Object.entries(sourceMonthMap)
      .sort(([, a], [, b]) => b.reduce((x, y) => x + y, 0) - a.reduce((x, y) => x + y, 0));

    new Chart(document.getElementById('chart-income-bar').getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: sortedSources.map(([src, data], i) => ({
          label: src, data, backgroundColor: chartColors(sortedSources.length)[i], borderRadius: 2,
        }))
      },
      options: stackedBarOptions()
    });

    new Chart(document.getElementById('chart-income-line').getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Ingresos',
          data: months.map(({month: m, year: y}) => Store.getTotalIncome(m, y)),
          borderColor: T.income, backgroundColor: T.fade(T.income),
          fill: true, tension: 0.4, borderWidth: 2,
        }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { labels: { color: T.text } },
          tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${UI.formatCLP(ctx.raw)}` } }
        },
        scales: {
          x: { ticks: { color: T.muted }, grid: { color: T.grid } },
          y: { ticks: { color: T.muted, callback: v => UI.formatCLP(v) }, grid: { color: T.grid } }
        }
      }
    });
  }

  // ---------- SAVINGS ----------
  function renderSavingsDashboard(container, months) {
    const isRange = months.length > 1;
    const { month, year } = months[0];
    const allSavingsAll = Store.getAll('savings');
    const totalAccumulated = allSavingsAll.reduce((s, r) => s + Store.parseCurrency(r.monto), 0);

    if (!isRange) {
      const monthlySavings = Store.getTotalSavings(month, year);
      const records = Store.getByMonth('savings', month, year);
      const categoryMap = {};
      records.forEach(r => {
        const cat = r.categoria || 'Sin categoría';
        categoryMap[cat] = (categoryMap[cat] || 0) + Store.parseCurrency(r.monto);
      });

      container.innerHTML = `
        <div class="metrics-grid fade-in">
          <div class="metric-card success">
            <div class="metric-label">Ahorros del Mes</div>
            <div class="metric-value positive">${UI.formatCLP(monthlySavings)}</div>
            <div class="metric-detail">${records.length} registro(s)</div>
          </div>
          <div class="metric-card accent">
            <div class="metric-label">Total Acumulado</div>
            <div class="metric-value positive">${UI.formatCLP(totalAccumulated)}</div>
            <div class="metric-detail">${allSavingsAll.length} movimiento(s) históricos</div>
          </div>
        </div>
        <div class="charts-grid fade-in">
          <div class="chart-container">
            <div class="card-header"><h3 class="card-title">Por Categoría (mes)</h3></div>
            <canvas id="chart-savings-bar"></canvas>
          </div>
          <div class="chart-container">
            <div class="card-header"><h3 class="card-title">Evolución de Ahorros</h3></div>
            <canvas id="chart-savings-line"></canvas>
          </div>
        </div>`;

      const sorted = Object.entries(categoryMap).sort((a, b) => b[1] - a[1]);
      new Chart(document.getElementById('chart-savings-bar').getContext('2d'), {
        type: 'bar',
        data: {
          labels: sorted.map(s => s[0]),
          datasets: [{ label: 'Monto', data: sorted.map(s => s[1]), backgroundColor: chartColors(sorted.length), borderRadius: 6, maxBarThickness: 40 }]
        },
        options: chartBarOptions()
      });

      const lineLabels = [], lineData = [];
      for (let i = 5; i >= 0; i--) {
        let m = month - i, y = year;
        while (m < 1) { m += 12; y--; }
        lineLabels.push(UI.getMonthLabel(m, y));
        lineData.push(Store.getTotalSavings(m, y));
      }
      new Chart(document.getElementById('chart-savings-line').getContext('2d'), {
        type: 'line',
        data: {
          labels: lineLabels,
          datasets: [{
            label: 'Ahorros', data: lineData, borderColor: T.savings,
            backgroundColor: T.fade(T.savings), fill: true, tension: 0.4, borderWidth: 2,
            pointRadius: 4, pointBackgroundColor: T.savings,
          }]
        },
        options: {
          responsive: true,
          plugins: {
            legend: { labels: { color: T.text, usePointStyle: true } },
            tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${UI.formatCLP(ctx.raw)}` } }
          },
          scales: {
            x: { ticks: { color: T.muted }, grid: { color: T.grid } },
            y: { ticks: { color: T.muted, callback: v => UI.formatCLP(v) }, grid: { color: T.grid } }
          }
        }
      });
      return;
    }

    // Multi-month
    const totalSavings   = months.reduce((s, {month: m, year: y}) => s + Store.getTotalSavings(m, y), 0);
    const allRecords     = Store.getByMonths('savings', months);
    const labels         = months.map(({month: m, year: y}) => UI.getMonthLabel(m, y));

    container.innerHTML = `
      <div class="metrics-grid fade-in">
        <div class="metric-card success">
          <div class="metric-label">Ahorros (${months.length} meses)</div>
          <div class="metric-value positive">${UI.formatCLP(totalSavings)}</div>
          <div class="metric-detail">${allRecords.length} registro(s)</div>
        </div>
        <div class="metric-card accent">
          <div class="metric-label">Total Acumulado</div>
          <div class="metric-value positive">${UI.formatCLP(totalAccumulated)}</div>
          <div class="metric-detail">${allSavingsAll.length} movimiento(s) históricos</div>
        </div>
      </div>
      <div class="charts-grid fade-in">
        <div class="chart-container">
          <div class="card-header"><h3 class="card-title">Por Categoría</h3></div>
          <canvas id="chart-savings-bar"></canvas>
        </div>
        <div class="chart-container">
          <div class="card-header"><h3 class="card-title">Evolución de Ahorros</h3></div>
          <canvas id="chart-savings-line"></canvas>
        </div>
      </div>`;

    const catMonthMap = {};
    months.forEach(({month: m, year: y}, idx) => {
      Store.getByMonth('savings', m, y).forEach(r => {
        const cat = r.categoria || 'Sin categoría';
        if (!catMonthMap[cat]) catMonthMap[cat] = new Array(months.length).fill(0);
        catMonthMap[cat][idx] += Store.parseCurrency(r.monto);
      });
    });
    const sortedCats = Object.entries(catMonthMap)
      .sort(([, a], [, b]) => b.reduce((x, y) => x + y, 0) - a.reduce((x, y) => x + y, 0));

    new Chart(document.getElementById('chart-savings-bar').getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: sortedCats.map(([cat, data], i) => ({
          label: cat, data, backgroundColor: chartColors(sortedCats.length)[i], borderRadius: 2,
        }))
      },
      options: stackedBarOptions()
    });

    new Chart(document.getElementById('chart-savings-line').getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Ahorros',
          data: months.map(({month: m, year: y}) => Store.getTotalSavings(m, y)),
          borderColor: T.savings, backgroundColor: T.fade(T.savings),
          fill: true, tension: 0.4, borderWidth: 2, pointRadius: 4, pointBackgroundColor: T.savings,
        }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { labels: { color: T.text, usePointStyle: true } },
          tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${UI.formatCLP(ctx.raw)}` } }
        },
        scales: {
          x: { ticks: { color: T.muted }, grid: { color: T.grid } },
          y: { ticks: { color: T.muted, callback: v => UI.formatCLP(v) }, grid: { color: T.grid } }
        }
      }
    });
  }

  // ---------- ACCOUNTS ----------
  // Filtra por el mes activo según el modo de fecha: "Mes Pago" usa fechaPago,
  // "Mes gasto" usa fecha. El gráfico agrupa por persona para mostrar a quién
  // se le debe pagar y a quién se le debe cobrar, no solo el total por tipo.
  function renderAccountsDashboard(container, months) {
    const accounts = Store.getByMonths('accounts', months);

    if (!accounts.length) {
      container.innerHTML = `
        <div class="empty-state fade-in">
          <div class="empty-state-text">Sin cuentas para este período</div>
          <div class="empty-state-hint">Cambia el mes o el modo de fecha para ver otros registros</div>
        </div>`;
      return;
    }

    const cobrar     = accounts.filter(a => a.tipo === 'Cuentas por cobrar');
    const pagar      = accounts.filter(a => a.tipo === 'Cuentas por pagar');
    const totalCobrar = cobrar.reduce((s, a) => s + Store.parseCurrency(a.monto), 0);
    const totalPagar  = pagar.reduce((s, a)  => s + Store.parseCurrency(a.monto), 0);

    const personMap = {};
    accounts.forEach(a => {
      if (a.tipo !== 'Cuentas por cobrar' && a.tipo !== 'Cuentas por pagar') return;
      const name = a.persona || 'Desconocido';
      if (!personMap[name]) personMap[name] = { cobrar: 0, pagar: 0 };
      const amount = Store.parseCurrency(a.monto);
      if (a.tipo === 'Cuentas por cobrar') personMap[name].cobrar += amount;
      else personMap[name].pagar += amount;
    });

    const persons = Object.entries(personMap)
      .sort(([, a], [, b]) => (b.cobrar + b.pagar) - (a.cobrar + a.pagar));

    const periodLabel = months.length > 1
      ? `${UI.getMonthLabel(months[0].month, months[0].year)} – ${UI.getMonthLabel(months[months.length - 1].month, months[months.length - 1].year)}`
      : UI.getMonthLabel(months[0].month, months[0].year);

    container.innerHTML = `
      <div class="metrics-grid fade-in">
        <div class="metric-card">
          <div class="metric-label">Total por Cobrar</div>
          <div class="metric-value positive">${UI.formatCLP(totalCobrar)}</div>
          <div class="metric-detail">${cobrar.length} cuenta(s)</div>
        </div>
        <div class="metric-card accent">
          <div class="metric-label">Total por Pagar</div>
          <div class="metric-value negative">${UI.formatCLP(totalPagar)}</div>
          <div class="metric-detail">${pagar.length} cuenta(s)</div>
        </div>
        <div class="metric-card success">
          <div class="metric-label">Balance Neto</div>
          <div class="metric-value ${totalCobrar - totalPagar >= 0 ? 'positive' : 'negative'}">${UI.formatCLP(totalCobrar - totalPagar)}</div>
          <div class="metric-detail">${periodLabel}</div>
        </div>
      </div>
      <div class="charts-grid fade-in">
        <div class="chart-container">
          <div class="card-header"><h3 class="card-title">Cuentas por Persona</h3></div>
          <canvas id="chart-accounts-person"></canvas>
        </div>
      </div>`;

    if (accountsChart) accountsChart.destroy();
    accountsChart = new Chart(document.getElementById('chart-accounts-person').getContext('2d'), {
      type: 'bar',
      data: {
        labels: persons.map(([name]) => name),
        datasets: [
          {
            label: 'Por cobrar', data: persons.map(([, v]) => v.cobrar),
            backgroundColor: T.income, borderRadius: 4, maxBarThickness: 26,
          },
          {
            label: 'Por pagar', data: persons.map(([, v]) => v.pagar),
            backgroundColor: T.expense, borderRadius: 4, maxBarThickness: 26,
          },
        ],
      },
      options: {
        responsive: true,
        indexAxis: 'y',
        plugins: {
          legend: { position: 'bottom', labels: { color: T.text, usePointStyle: true, padding: 10 } },
          tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${UI.formatCLP(ctx.raw)}` } },
        },
        scales: {
          x: { ticks: { color: T.muted, callback: v => UI.formatCLP(v) }, grid: { color: T.grid } },
          y: { ticks: { color: T.text, font: { size: 13, weight: 'bold' } }, grid: { display: false } },
        },
      },
    });
  }

  // ---------- HELPERS ----------
  function lastMonths({ month, year }, count) {
    const months = [];
    for (let i = count - 1; i >= 0; i--) {
      let m = month - i, y = year;
      while (m < 1) { m += 12; y--; }
      months.push({ month: m, year: y });
    }
    return months;
  }

  function shortMonthLabel(month, year) {
    return `${UI.MONTH_NAMES[month - 1].slice(0, 3)} ${String(year).slice(-2)}`;
  }

  // Gasto diario permitido: el disponible del mes repartido entre los días que
  // quedan (incluye hoy). Solo aplica a un mes suelto, no a un rango, y no a
  // meses ya terminados ni sin disponible.
  function dailyAllowance(months, free) {
    if (months.length > 1 || free <= 0) return null;
    const { month, year } = months[0];
    const today = new Date();
    const index = year * 12 + month;
    const todayIndex = today.getFullYear() * 12 + today.getMonth() + 1;
    if (index < todayIndex) return null;
    const daysInMonth = new Date(year, month, 0).getDate();
    const daysLeft = index === todayIndex ? daysInMonth - today.getDate() + 1 : daysInMonth;
    return { daysLeft, amount: Math.floor(free / daysLeft) };
  }

  // ---------- PRESUPUESTO ----------
  // Only 'Variable' expenses count — fixed ones are predictable and not budgeted.
  function isVariable(e) { return e.tipo === 'Variable'; }

  function variableSpendBetween(start, end) {
    return Store.getAll('expenses').reduce((sum, e) => {
      if (!isVariable(e)) return sum;
      const p = Store.parseRecordDate('expenses', e.fecha);
      if (!p || !p.day) return sum;
      const d = new Date(p.year, p.month - 1, p.day);
      return d >= start && d <= end ? sum + Store.parseCurrency(e.gasto) : sum;
    }, 0);
  }

  function budgetBar(titulo, periodo, spent, target) {
    const pct = target > 0 ? (spent / target) * 100 : 0;
    const level = pct >= 100 ? 'danger' : pct >= 80 ? 'warning' : 'success';
    const rest = target - spent;
    return `
      <div class="budget-row">
        <div class="budget-row-header">
          <span class="budget-row-category">${titulo} <span class="budget-row-pct">${periodo}</span></span>
          <span class="budget-row-amounts">${UI.formatCLP(spent)} / ${UI.formatCLP(target)}</span>
        </div>
        <div class="budget-bar"><div class="budget-bar-fill ${level}" style="width:${Math.min(pct, 100)}%"></div></div>
        <div class="metric-detail">${pct.toFixed(0)}% usado · ${rest >= 0 ? `quedan ${UI.formatCLP(rest)}` : `excedido en ${UI.formatCLP(-rest)}`}</div>
      </div>`;
  }

  const _DAY_FMT = d => `${String(d.getDate()).padStart(2, '0')} ${UI.MONTH_NAMES[d.getMonth()].slice(0, 3).toLowerCase()}`;

  function renderPresupuestoDashboard(container, months) {
    const monthlyBudget = Store.getMonthlyBudget();
    const monthTarget = monthlyBudget * months.length;
    const monthSpent = Store.getByMonths('expenses', months)
      .filter(isVariable)
      .reduce((s, e) => s + Store.parseCurrency(e.gasto), 0);

    // Week and day are anchored to today when the selected period is the current
    // month; otherwise to the last day of the last selected month.
    const today = new Date();
    const last = months[months.length - 1];
    const daysInMonth = new Date(last.year, last.month, 0).getDate();
    const isCurrent = today.getFullYear() === last.year && today.getMonth() + 1 === last.month;
    const anchor = isCurrent
      ? new Date(today.getFullYear(), today.getMonth(), today.getDate())
      : new Date(last.year, last.month - 1, daysInMonth);

    const dayTarget  = Math.round(monthlyBudget / daysInMonth);
    const weekTarget = Math.round(monthlyBudget * 7 / daysInMonth);

    const weekStart = new Date(anchor);
    weekStart.setDate(anchor.getDate() - ((anchor.getDay() + 6) % 7));
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);

    const weekSpent = variableSpendBetween(weekStart, weekEnd);
    const daySpent  = variableSpendBetween(anchor, anchor);

    const monthLabel = months.length > 1
      ? `${UI.getMonthLabel(months[0].month, months[0].year)} – ${UI.getMonthLabel(last.month, last.year)}`
      : UI.getMonthLabel(last.month, last.year);

    container.innerHTML = `
      <div class="metrics-grid fade-in">
        <div class="metric-card accent">
          <div class="metric-label">Presupuesto Mensual</div>
          <div class="metric-value">${UI.formatCLP(monthlyBudget)}</div>
          <div class="metric-detail">Solo gastos variables · editable en Edición → Presupuesto</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">Presupuesto Semanal</div>
          <div class="metric-value">${UI.formatCLP(weekTarget)}</div>
          <div class="metric-detail">${UI.formatCLP(dayTarget)} × 7 días</div>
        </div>
        <div class="metric-card">
          <div class="metric-label">Presupuesto Diario</div>
          <div class="metric-value">${UI.formatCLP(dayTarget)}</div>
          <div class="metric-detail">${UI.formatCLP(monthlyBudget)} ÷ ${daysInMonth} días</div>
        </div>
      </div>
      <div class="chart-container fade-in">
        <div class="card-header"><h3 class="card-title">Avance del Presupuesto</h3></div>
        ${budgetBar('<span class="budget-row-link" id="budget-drill">Mensual</span>', monthLabel, monthSpent, monthTarget)}
        ${budgetBar('Semanal', `${_DAY_FMT(weekStart)} – ${_DAY_FMT(weekEnd)} ${weekEnd.getFullYear()}`, weekSpent, weekTarget)}
        ${budgetBar('Diario', `${_DAY_FMT(anchor)} ${anchor.getFullYear()}`, daySpent, dayTarget)}
      </div>`;

    document.getElementById('budget-drill').addEventListener('click', () =>
      App.drillDownToExpenses({ key: 'tipo', value: 'Variable', label: 'Gastos variables' }));
  }

  function renderExpenseLineChart(month, year) {
    const ctx = document.getElementById('chart-expense-line');
    if (!ctx) return;
    const labels = [], data = [];
    for (let i = 5; i >= 0; i--) {
      let m = month - i, y = year;
      while (m < 1) { m += 12; y--; }
      labels.push(UI.getMonthLabel(m, y));
      data.push(Store.getTotalExpenses(m, y));
    }
    new Chart(ctx.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Gastos', data, borderColor: T.expense,
          backgroundColor: T.fade(T.expense), fill: true, tension: 0.4, borderWidth: 2,
        }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { labels: { color: T.text } },
          tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${UI.formatCLP(ctx.raw)}` } }
        },
        scales: {
          x: { ticks: { color: T.muted }, grid: { color: T.grid } },
          y: { ticks: { color: T.muted, callback: v => UI.formatCLP(v) }, grid: { color: T.grid } }
        }
      }
    });
  }

  function renderMultiMonthExpenseLineChart(months) {
    const ctx = document.getElementById('chart-expense-line');
    if (!ctx) return;
    const labels = months.map(({month, year}) => UI.getMonthLabel(month, year));
    const data    = months.map(({month, year}) => Store.getTotalExpenses(month, year));
    new Chart(ctx.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Gastos', data, borderColor: T.expense,
          backgroundColor: T.fade(T.expense), fill: true, tension: 0.4, borderWidth: 2,
        }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { labels: { color: T.text } },
          tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${UI.formatCLP(ctx.raw)}` } }
        },
        scales: {
          x: { ticks: { color: T.muted }, grid: { color: T.grid } },
          y: { ticks: { color: T.muted, callback: v => UI.formatCLP(v) }, grid: { color: T.grid } }
        }
      }
    });
  }

  function renderIncomeLineChart(month, year) {
    const ctx = document.getElementById('chart-income-line');
    if (!ctx) return;
    const labels = [], data = [];
    for (let i = 5; i >= 0; i--) {
      let m = month - i, y = year;
      while (m < 1) { m += 12; y--; }
      labels.push(UI.getMonthLabel(m, y));
      data.push(Store.getTotalIncome(m, y));
    }
    new Chart(ctx.getContext('2d'), {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Ingresos', data, borderColor: T.income,
          backgroundColor: T.fade(T.income), fill: true, tension: 0.4, borderWidth: 2,
        }]
      },
      options: {
        responsive: true,
        plugins: {
          legend: { labels: { color: T.text } },
          tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${UI.formatCLP(ctx.raw)}` } }
        },
        scales: {
          x: { ticks: { color: T.muted }, grid: { color: T.grid } },
          y: { ticks: { color: T.muted, callback: v => UI.formatCLP(v) }, grid: { color: T.grid } }
        }
      }
    });
  }

  function renderBarChart(month, year, groupBy) {
    const ctx = document.getElementById('chart-bar');
    if (!ctx) return;
    const map = {};
    Store.getByMonth('expenses', month, year).forEach(e => {
      const key = e[groupBy] || 'Sin datos';
      map[key] = (map[key] || 0) + Store.parseCurrency(e.gasto);
    });
    const sorted = Object.entries(map).sort((a, b) => b[1] - a[1]);
    if (barChart) barChart.destroy();
    barChart = new Chart(ctx.getContext('2d'), {
      type: 'bar',
      data: {
        labels: sorted.map(s => s[0]),
        datasets: [{ label: 'Gasto', data: sorted.map(s => s[1]), backgroundColor: chartColors(sorted.length), borderRadius: 6, maxBarThickness: 40 }]
      },
      options: chartBarOptions()
    });
  }

  function renderMultiMonthBarChart(months, groupBy) {
    const ctx = document.getElementById('chart-bar');
    if (!ctx) return;
    const labels = months.map(({month, year}) => UI.getMonthLabel(month, year));
    const groupMonthMap = {};
    months.forEach(({month, year}, idx) => {
      Store.getByMonth('expenses', month, year).forEach(e => {
        const key = e[groupBy] || 'Sin datos';
        if (!groupMonthMap[key]) groupMonthMap[key] = new Array(months.length).fill(0);
        groupMonthMap[key][idx] += Store.parseCurrency(e.gasto);
      });
    });
    const sorted = Object.entries(groupMonthMap)
      .sort(([, a], [, b]) => b.reduce((x, y) => x + y, 0) - a.reduce((x, y) => x + y, 0));
    const colors = chartColors(sorted.length);
    if (barChart) barChart.destroy();
    barChart = new Chart(ctx.getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: sorted.map(([name, data], i) => ({ label: name, data, backgroundColor: colors[i], borderRadius: 2 }))
      },
      options: stackedBarOptions()
    });
  }

  function chartBarOptions() {
    return {
      responsive: true,
      indexAxis: 'y',
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => UI.formatCLP(ctx.raw) } }
      },
      scales: {
        x: { ticks: { color: T.muted, callback: v => UI.formatCLP(v) }, grid: { color: T.grid } },
        y: { ticks: { color: T.text, font: { size: 11 } }, grid: { display: false } }
      }
    };
  }

  function stackedBarOptions() {
    return {
      responsive: true,
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: T.text, font: { size: 10 }, usePointStyle: true, padding: 10 }
        },
        tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${UI.formatCLP(ctx.raw)}` } }
      },
      scales: {
        x: { stacked: true, ticks: { color: T.muted }, grid: { color: T.grid } },
        y: { stacked: true, ticks: { color: T.muted, callback: v => UI.formatCLP(v) }, grid: { color: T.grid } }
      }
    };
  }

  function chartColors(count) {
    const palette = [
      T.expense, '#6366f1', T.income, T.savings, '#8b5cf6',
      '#ec4899', '#f97316', '#14b8a6', '#3b82f6', '#06b6d4',
      '#22c55e', '#eab308', '#0ea5e9', '#d946ef', '#a855f7',
      '#84cc16', '#7c3aed', '#fb923c', '#2dd4bf', '#0d9488',
      '#4f46e5', '#6d28d9', '#65a30d',
    ];
    return Array.from({ length: count }, (_, i) => palette[i % palette.length]);
  }

  return { render };
})();
