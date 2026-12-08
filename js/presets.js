/**
 * SYNTRA CALC PRO — Catálogo Oficial, Tipos de Pieza, Impresoras y Perfiles Operativos
 * Valores alineados con AGENTS.md y el inventario real de Syntra Group (Lechería, Venezuela).
 */

export const SYNTRA_CONTACT = Object.freeze({
  brandName: 'SYNTRA LAB',
  supplyName: 'SYNTRA SUPPLY',
  whatsapp: '584223446675',
  whatsappDisplay: '+58 422-3446675',
  website: 'https://syntrasupplies.com',
  location: 'Lechería, Anzoátegui, Venezuela',
  defaultBcvRate: 896.12,
  defaultP2pRate: 1025.00
});

export const PIECE_TYPES = Object.freeze([
  {
    id: 'keychain',
    icon: '🔑',
    name: 'Llavero / Promo',
    shortName: 'Llavero',
    minMargin: 55,
    idealMargin: 65,
    maxMargin: 75,
    failureDefault: 8,
    setupMinutes: 5,
    postProcessMinutes: 2,
    desc: 'Bajo costo unitario, ideal para lotes y alto margen %.'
  },
  {
    id: 'decor',
    icon: '✨',
    name: 'Decoración / Figura',
    shortName: 'Decoración',
    minMargin: 32,
    idealMargin: 44,
    maxMargin: 54,
    failureDefault: 10,
    setupMinutes: 5,
    postProcessMinutes: 4,
    desc: 'Impresiones medianas/largas; margen moderado para precio competitivo.'
  },
  {
    id: 'functional',
    icon: '⚙️',
    name: 'Repuesto / Funcional',
    shortName: 'Funcional',
    minMargin: 48,
    idealMargin: 58,
    maxMargin: 70,
    failureDefault: 12,
    setupMinutes: 8,
    postProcessMinutes: 6,
    desc: 'Resuelve una necesidad técnica; mayor valor percibido.'
  },
  {
    id: 'gift',
    icon: '🎁',
    name: 'Regalo / Silk',
    shortName: 'Regalo / Silk',
    minMargin: 46,
    idealMargin: 56,
    maxMargin: 68,
    failureDefault: 10,
    setupMinutes: 6,
    postProcessMinutes: 5,
    desc: 'Piezas personalizadas, trofeos o acabados Silk/Matte.'
  },
  {
    id: 'engineering',
    icon: '🏭',
    name: 'Ingeniería / CF',
    shortName: 'Ingeniería',
    minMargin: 58,
    idealMargin: 68,
    maxMargin: 78,
    failureDefault: 15,
    setupMinutes: 12,
    postProcessMinutes: 10,
    desc: 'Materiales técnicos (ASA, CF, TPU, Resina) o uso industrial B2B.'
  },
  {
    id: 'batch',
    icon: '📦',
    name: 'Maquila / Mayor',
    shortName: 'Maquila',
    minMargin: 26,
    idealMargin: 36,
    maxMargin: 45,
    failureDefault: 8,
    setupMinutes: 10,
    postProcessMinutes: 2,
    desc: 'Producción en serie enfocada en rotación y $/h constantes.'
  }
]);

export function getPieceTypeById(id) {
  return PIECE_TYPES.find((p) => p.id === id) || PIECE_TYPES[2];
}

export const FILAMENT_PRESETS = Object.freeze([
  {
    id: 'petg_basic',
    name: 'Kingroon PETG Basic 1kg',
    shortName: 'PETG Basic',
    tech: 'fdm',
    priceCash: 17.50,
    priceBcv: 19.50,
    spoolWeight: 1000,
    density: 1.27,
    nozzleTemp: '230-250°C',
    bedTemp: '70-80°C',
    failureDefault: 10,
    notes: 'Resistente a temperatura e impactos. Ideal piezas mecánicas y exteriores.'
  },
  {
    id: 'pla_basic',
    name: 'Kingroon PLA Basic 1kg',
    shortName: 'PLA Basic',
    tech: 'fdm',
    priceCash: 18.00,
    priceBcv: 20.00,
    spoolWeight: 1000,
    density: 1.24,
    nozzleTemp: '195-215°C',
    bedTemp: '55-60°C',
    failureDefault: 8,
    notes: 'Estándar de prototipado rápido y llaveros. Baja contracción.'
  },
  {
    id: 'pla_plus',
    name: 'Kingroon PLA+ Alta Resistencia 1kg',
    shortName: 'PLA+',
    tech: 'fdm',
    priceCash: 19.00,
    priceBcv: 21.50,
    spoolWeight: 1000,
    density: 1.24,
    nozzleTemp: '205-225°C',
    bedTemp: '60°C',
    failureDefault: 8,
    notes: 'Mayor tenacidad y acabado satinado para piezas funcionales.'
  },
  {
    id: 'pla_silk_solid',
    name: 'Kingroon PLA Silk Sólido / Oro Imperial 1kg',
    shortName: 'PLA Silk Sólido',
    tech: 'fdm',
    priceCash: 21.00,
    priceBcv: 24.00,
    spoolWeight: 1000,
    density: 1.24,
    nozzleTemp: '210-225°C',
    bedTemp: '60°C',
    failureDefault: 12,
    notes: 'Acabado metálico espejo para trofeos, decoración y figuras.'
  },
  {
    id: 'pla_matte_marble',
    name: 'Kingroon PLA Matte / PETG Matte / Marble 1kg',
    shortName: 'Matte / Marble',
    tech: 'fdm',
    priceCash: 21.00,
    priceBcv: 24.00,
    spoolWeight: 1000,
    density: 1.24,
    nozzleTemp: '205-220°C',
    bedTemp: '60°C',
    failureDefault: 10,
    notes: 'Textura mate arquitectónica o efecto piedra mármol que disimula capas.'
  },
  {
    id: 'pla_silk_multi',
    name: 'Kingroon PLA Silk Dual / Tri / Rainbow 1kg',
    shortName: 'PLA Silk Multi',
    tech: 'fdm',
    priceCash: 23.50,
    priceBcv: 27.00,
    spoolWeight: 1000,
    density: 1.24,
    nozzleTemp: '210-225°C',
    bedTemp: '60°C',
    failureDefault: 12,
    notes: 'Co-extrusión bicolor/tricolor con transición brillante.'
  },
  {
    id: 'tpu_95a',
    name: 'Kingroon TPU 95A Flexible 1kg',
    shortName: 'TPU 95A',
    tech: 'fdm',
    priceCash: 25.00,
    priceBcv: 28.50,
    spoolWeight: 1000,
    density: 1.21,
    nozzleTemp: '215-230°C',
    bedTemp: '50-60°C',
    failureDefault: 15,
    notes: 'Elastómero flexible para empaques, fundas y amortiguadores.'
  },
  {
    id: 'asa_uv',
    name: 'Kingroon ASA Resistente UV 1kg',
    shortName: 'ASA UV',
    tech: 'fdm',
    priceCash: 25.00,
    priceBcv: 28.50,
    spoolWeight: 1000,
    density: 1.07,
    nozzleTemp: '245-265°C',
    bedTemp: '95-105°C',
    failureDefault: 18,
    notes: 'Ingeniería exterior, automotriz y exposición solar directa.'
  },
  {
    id: 'cf_pro',
    name: 'Fibra de Carbono PETG-CF / PLA-CF 1kg',
    shortName: 'Fibra Carbono CF',
    tech: 'fdm',
    priceCash: 36.00,
    priceBcv: 42.00,
    spoolWeight: 1000,
    density: 1.29,
    nozzleTemp: '240-265°C',
    bedTemp: '75-85°C',
    failureDefault: 15,
    notes: 'Rigidez estructural con boquilla endurecida (Hardened Steel).'
  },
  {
    id: 'sla_resin',
    name: 'Resina Estándar / ABS-Like 1L (1000 mL)',
    shortName: 'Resina SLA 1L',
    tech: 'sla',
    priceCash: 32.00,
    priceBcv: 36.00,
    spoolWeight: 1000,
    density: 1.12,
    nozzleTemp: 'UV 405nm',
    bedTemp: 'Curado UV',
    failureDefault: 18,
    notes: 'Alta precisión dental, joyería y miniaturas (mL en lugar de gramos).'
  },
  {
    id: 'custom',
    name: 'Material Personalizado (Precio Libre)',
    shortName: 'Personalizado',
    tech: 'fdm',
    priceCash: 20.00,
    priceBcv: 22.00,
    spoolWeight: 1000,
    density: 1.24,
    nozzleTemp: 'Custom',
    bedTemp: 'Custom',
    failureDefault: 10,
    notes: 'Introduce el costo real de tu bobina o botella.'
  }
]);

export const PRINTER_PRESETS = Object.freeze([
  {
    id: 'bambu_a1_mini',
    name: 'Bambu Lab A1 Mini (180mm)',
    tech: 'fdm',
    purchasePrice: 350,
    lifespanHours: 5000,
    powerWatts: 80,
    sparePerHour: 0.08
  },
  {
    id: 'bambu_a1',
    name: 'Bambu Lab A1 (256mm)',
    tech: 'fdm',
    purchasePrice: 520,
    lifespanHours: 5500,
    powerWatts: 120,
    sparePerHour: 0.10
  },
  {
    id: 'bambu_p1s',
    name: 'Bambu Lab P1S / AMS Cerrada',
    tech: 'fdm',
    purchasePrice: 950,
    lifespanHours: 6000,
    powerWatts: 150,
    sparePerHour: 0.14
  },
  {
    id: 'bambu_x1c',
    name: 'Bambu Lab X1 Carbon',
    tech: 'fdm',
    purchasePrice: 1450,
    lifespanHours: 6500,
    powerWatts: 180,
    sparePerHour: 0.18
  },
  {
    id: 'bambu_h2d',
    name: 'Bambu Lab H2D / A2L Gran Formato',
    tech: 'fdm',
    purchasePrice: 2200,
    lifespanHours: 7000,
    powerWatts: 280,
    sparePerHour: 0.25
  },
  {
    id: 'creality_k1c',
    name: 'Creality K1C / K1 Max',
    tech: 'fdm',
    purchasePrice: 650,
    lifespanHours: 4500,
    powerWatts: 200,
    sparePerHour: 0.15
  },
  {
    id: 'ender3_v3',
    name: 'Creality Ender 3 V3 / Económica',
    tech: 'fdm',
    purchasePrice: 250,
    lifespanHours: 3000,
    powerWatts: 130,
    sparePerHour: 0.10
  },
  {
    id: 'prusa_mk4s',
    name: 'Prusa MK4S',
    tech: 'fdm',
    purchasePrice: 1099,
    lifespanHours: 7000,
    powerWatts: 110,
    sparePerHour: 0.12
  },
  {
    id: 'sla_msla',
    name: 'Impresora Resina MSLA 12K / 14K',
    tech: 'sla',
    purchasePrice: 450,
    lifespanHours: 2500,
    powerWatts: 70,
    sparePerHour: 0.35
  },
  {
    id: 'custom',
    name: 'Impresora Personalizada',
    tech: 'fdm',
    purchasePrice: 600,
    lifespanHours: 5000,
    powerWatts: 140,
    sparePerHour: 0.15
  }
]);

export const WORKSHOP_PROFILES = Object.freeze({
  maker: {
    id: 'maker',
    label: 'Maker / Taller Ágil',
    subtitle: 'Sin alquiler comercial, 1 impresora',
    includeOverhead: false,
    opexRecoveryMode: 'recovery',
    rentCost: 0,
    payrollCost: 0,
    adsCost: 20,
    utilitiesCost: 30,
    printerCount: 1,
    monthlyHoursPerPrinter: 150,
    laborHourlyRate: 5,
    kwhRate: 0.05
  },
  pro: {
    id: 'pro',
    label: 'Taller Pro',
    subtitle: 'Local operativo, 3 impresoras',
    includeOverhead: true,
    opexRecoveryMode: 'recovery',
    rentCost: 500,
    payrollCost: 300,
    adsCost: 150,
    utilitiesCost: 50,
    printerCount: 3,
    monthlyHoursPerPrinter: 300,
    laborHourlyRate: 6,
    kwhRate: 0.05
  },
  farm: {
    id: 'farm',
    label: 'Granja 3D',
    subtitle: 'Producción industrial, 10 impresoras',
    includeOverhead: true,
    opexRecoveryMode: 'recovery',
    rentCost: 1200,
    payrollCost: 900,
    adsCost: 350,
    utilitiesCost: 150,
    printerCount: 10,
    monthlyHoursPerPrinter: 400,
    laborHourlyRate: 8,
    kwhRate: 0.08
  }
});

export const VOLUME_DISCOUNT_TIERS = Object.freeze([
  { minQty: 1, label: '1 - 4 uds', discountPct: 0 },
  { minQty: 5, label: '5 - 19 uds', discountPct: 8 },
  { minQty: 20, label: '20 - 49 uds', discountPct: 15 },
  { minQty: 50, label: '50 - 99 uds', discountPct: 22 },
  { minQty: 100, label: '100+ uds', discountPct: 30 }
]);

export const RUSH_PRESETS = Object.freeze([
  { id: 'normal', label: 'Normal (48-72h)', surchargePct: 0 },
  { id: 'urgent', label: 'Urgente 24h (+25%)', surchargePct: 25 },
  { id: 'express', label: 'Express Hoy (+45%)', surchargePct: 45 }
]);

export function getFilamentById(id) {
  return FILAMENT_PRESETS.find((f) => f.id === id) || FILAMENT_PRESETS[1];
}

export function getPrinterById(id) {
  return PRINTER_PRESETS.find((p) => p.id === id) || PRINTER_PRESETS[2];
}
