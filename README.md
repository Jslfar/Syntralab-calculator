# SYNTRA CALC PRO — Calculadora Profesional de Manufactura 3D

Herramienta ejecutiva de ingeniería de costos, análisis de archivos 3D y cotización multi-moneda desarrollada para **Syntra Group** (Lechería, Venezuela) y talleres de impresión 3D profesionales.

## Características Principales

- **Analizador 100% Client-Side (`.gcode`, `.3mf`, `.stl`):** Arrastra un archivo laminado de **Bambu Studio**, **OrcaSlicer**, **PrusaSlicer** o **Ultimaker Cura** (o un `.stl` binario/ASCII) para extraer automáticamente peso, tiempo de impresión, capas, material y cambios de herramienta AMS sin subir archivos a ningún servidor.
- **Motor de 6 Pilares de Costos Reales:**
  1. **Material + Purga AMS / Consumibles SLA:** Incluye desperdicio de torre de limpieza y purgas dividido entre las piezas por cama.
  2. **Operación de Máquina:** Amortización real del equipo (`Valor / Vida útil`), consumo eléctrico (`kW × tarifa`) y desgaste horario de consumibles/boquillas.
  3. **Reserva por Fallos / Merma:** Porcentaje configurable aplicado sobre Material + Máquina.
  4. **Mano de Obra Directa & CAD:** Tiempo de setup/laminado prorrateado por lote, post-proceso por pieza y servicio de diseño CAD independiente.
  5. **Estructura Fija del Taller (OPEX Transparente):** Alquiler, nómina, marketing e internet divididos entre la capacidad horaria real de tu granja (`Impresoras × Horas/mes`), activable/desactivable con un clic.
  6. **Herrajes, Empaque, Envío y Comisiones:** Inserción de imanes/roscas, empaque, flete y *gross-up* exacto de comisiones de pasarela o afiliados.
- **Escudo Cambiario Dual Venezuela (BCV vs. Binance P2P):** Sincronización en vivo con `ve.dolarapi.com` (caché de 15 min + edición manual), cálculo automático de brecha cambiaria y presentación dual:
  - **Contado Divisa Limpia (Binance Pay USDT / Efectivo $ / Zelle):** Precio neto con ahorro directo.
  - **Lista Oficial BCV (Bs.):** Precio legal ajustado para proteger la reposición 1:1 en inventario.
- **Herramientas Comerciales de Alto Valor:**
  - Perfiles rápidos de taller (**Maker Casa**, **Taller Pro**, **Granja 3D**).
  - Gráfico Donut SVG interactivo con desglose porcentual en tiempo real.
  - **Matriz Escalonada por Volumen** (`1, 5, 10, 25, 50, 100 uds`).
  - **Simulador Inverso ("Negociación Rápida")** para evaluar contraofertas del cliente.
  - **Cotización Multi-Pieza (Carrito de Proyecto)** + Historial persistente + Respaldo JSON.
  - Generador de mensaje formateado para **WhatsApp** (`+58 422-3446675`) y **Presupuesto PDF Ejecutivo** (`@media print`).

## Pruebas Automatizadas

Ejecutar con Node.js (v20+):

```bash
node --test tests/engine.test.mjs
```

## Identidad Visual 2026

Paleta oficial Syntra Group: Obsidian Dark Cosmic (`#090A0F`), Chrome Silver (`#C8D0DC`) y Calibration Amber (`#F59E0B`).
