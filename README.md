# Finper — Finanzas Personales

Plataforma web de finanzas personales para registrar y gestionar ingresos, gastos, cuentas por cobrar y cuentas por pagar.

## Tecnologías
- **HTML5** + **CSS3** + **JavaScript** (vanilla, sin frameworks)
- **Chart.js** — gráficos interactivos
- **SheetJS (XLSX)** — importación de archivos .csv y .xlsx
- **localStorage** — persistencia de datos local
- **Supabase** — autenticación y sincronización entre dispositivos

## Estructura
```
Finper/
├── index.html          # Estructura principal (SPA)
├── styles.css          # Sistema de diseño (CSS variables, tema claro/oscuro)
├── js/
│   ├── store.js        # Capa de datos (CRUD + localStorage)
│   ├── ui.js           # Utilidades UI (modales, menús, toast, formatos)
│   ├── auth.js         # Inicio de sesión con Supabase
│   ├── sync.js         # Sincronización con Supabase
│   ├── dashboard.js    # Métricas y gráficos
│   ├── table.js        # Vista tabla y tabla dinámica
│   ├── search.js       # Búsqueda global
│   ├── editor.js       # Editor de columnas y categorías
│   ├── importer.js     # Importador CSV/XLSX
│   ├── archivo.js      # Importar, descargar y fecha de facturación
│   └── app.js          # Orquestador principal
└── README.md
```

## Interfaz
- **Navegación:** barra lateral en escritorio, riel de iconos en tablet y barra inferior en móvil.
- **Tema:** un botón en la barra superior alterna entre claro y oscuro con un clic. Mientras no se use, sigue la preferencia del sistema; al usarlo, la elección se recuerda en el navegador.
- **Accesibilidad:** navegación completa por teclado, foco visible, diálogos con foco atrapado y respeto de `prefers-reduced-motion`.

## Características
- **Dashboard**: métricas financieras, gráfico de ingresos vs gastos, gráfico dinámico por categoría/tipo/medio de pago
- **Tabla**: vista tabular con edición y eliminación inline
- **Tabla Dinámica**: agrupación por mes×categoría (gastos), mes×fuente (ingresos), persona×tipo (cuentas)
- **Cuotas**: al registrar gastos en cuotas, se generan automáticamente los registros futuros. Las cuentas por cobrar/pagar también admiten pago en cuotas: se registra una cuenta por mes con el monto dividido
- **Fecha de facturación**: en Archivo → Fecha Facturación se configura el próximo corte de la tarjeta; los gastos con tarjeta calculan su mes de pago automáticamente (factura + 1 mes)
- **Autocompletado**: sugerencias basadas en datos previos + predicción de categoría
- **Importación**: soporte para .csv y .xlsx con validación de encabezados
- **Edición**: gestión de columnas y categorías de gastos

## Uso
Servir la carpeta con cualquier servidor estático e iniciar sesión con una cuenta de Supabase:
```bash
npx serve
```
