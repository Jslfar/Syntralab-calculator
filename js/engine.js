/**
 * SYNTRA CALC PRO — Motor de Costos de Manufactura 3D y Precios Duales Venezuela
 * Módulo puro sin dependencias del DOM.
 */

import { VOLUME_DISCOUNT_TIERS } from './presets.js';

/**
 * Convierte un valor a número finito respetando explícitamente el 0.
 * Evita el clásico bug de `parseFloat(x) || fallback` que ignora ceros reales.
 */
export function num(value, fallback = 0) {
  if (value === '' || value === null || value === undefined || typeof value === 'boolean') {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Obtiene el % de descuento automático por volumen según cantidad del lote.
 */
export function getVolumeDiscountPct(quantity) {
  let matched = 0;
  for (const tier of VOLUME_DISCOUNT_TIERS) {
    if (quantity >= tier.minQty) {
      matched = tier.discountPct;
    }
  }
  return matched;
}

/**
 * Calcula la estructura completa de 6 pilares de costos, rentabilidad,
 * comisiones, pedido mínimo y conversión dual BCV / Binance P2P.
 */
export function calculateQuote(rawInput = {}) {
  // Normalización estricta de entradas (respetando ceros explícitos)
  const quantity = Math.max(1, Math.floor(num(rawInput.quantity, 1)));
  const unitsPerPlate = Math.max(1, Math.floor(num(rawInput.unitsPerPlate, 1)));

  const spoolPrice = Math.max(0, num(rawInput.spoolPrice, 18.00));
  const spoolWeight = Math.max(1, num(rawInput.spoolWeight, 1000));
  const modelGrams = Math.max(0, num(rawInput.modelGrams, 85));

  const amsEnabled = Boolean(rawInput.amsEnabled);
  const amsSwaps = Math.max(0, num(rawInput.amsSwaps, 0));
  const amsGramsPerSwap = Math.max(0, num(rawInput.amsGramsPerSwap, 0.8));
  const amsTowerGrams = Math.max(0, num(rawInput.amsTowerGrams, 0));
  const resinConsumablesUnit = Math.max(0, num(rawInput.resinConsumablesUnit, 0));

  const hours = Math.max(0, num(rawInput.hours, 2));
  const minutes = Math.max(0, num(rawInput.minutes, 30));
  const printHoursUnit = hours + (minutes / 60);

  const printerPrice = Math.max(0, num(rawInput.printerPrice, 950));
  const printerLifespanHours = Math.max(1, num(rawInput.printerLifespanHours, 6000));
  const powerWatts = Math.max(0, num(rawInput.powerWatts, 150));
  const kwhRate = Math.max(0, num(rawInput.kwhRate, 0.05));
  const spareCostPerHour = Math.max(0, num(rawInput.spareCostPerHour, 0.14));
  const failureRatePct = clamp(num(rawInput.failureRatePct, 10), 0, 95);

  const setupMinutes = Math.max(0, num(rawInput.setupMinutes, 10));
  const postProcessMinutes = Math.max(0, num(rawInput.postProcessMinutes, 5));
  const laborHourlyRate = Math.max(0, num(rawInput.laborHourlyRate, 8));
  const cadHours = Math.max(0, num(rawInput.cadHours, 0));
  const cadRate = Math.max(0, num(rawInput.cadRate, 15));

  const includeOverhead = rawInput.includeOverhead !== undefined ? Boolean(rawInput.includeOverhead) : true;
  const rentCost = Math.max(0, num(rawInput.rentCost, 500));
  const payrollCost = Math.max(0, num(rawInput.payrollCost, 300));
  const adsCost = Math.max(0, num(rawInput.adsCost, 150));
  const utilitiesCost = Math.max(0, num(rawInput.utilitiesCost, 50));
  const printerCount = Math.max(1, num(rawInput.printerCount, 3));
  const monthlyHoursPerPrinter = Math.max(1, num(rawInput.monthlyHoursPerPrinter, 300));

  const hardwareCostUnit = Math.max(0, num(rawInput.hardwareCostUnit, 0));
  const packagingCostUnit = Math.max(0, num(rawInput.packagingCostUnit, 0));
  const shippingCostLot = Math.max(0, num(rawInput.shippingCostLot, 0));

  const pricingMode = rawInput.pricingMode === 'markup' ? 'markup' : 'margin';
  const targetMarginPct = clamp(num(rawInput.targetMarginPct, 60), 0, 95);
  const targetMarkup = clamp(num(rawInput.targetMarkup, 2.5), 1, 20);

  const autoVolumeDiscount = Boolean(rawInput.autoVolumeDiscount);
  const customDiscountPct = clamp(num(rawInput.customDiscountPct, 0), 0, 80);
  const rushSurchargePct = clamp(num(rawInput.rushSurchargePct, 0), 0, 200);
  const platformFeePct = clamp(num(rawInput.platformFeePct, 0), 0, 60);
  const minOrderUsd = Math.max(0, num(rawInput.minOrderUsd, 6.00));

  const dualCurrencyEnabled = rawInput.dualCurrencyEnabled !== undefined ? Boolean(rawInput.dualCurrencyEnabled) : true;
  const bcvRate = Math.max(0.01, num(rawInput.bcvRate, 896.12));
  const p2pRate = Math.max(0.01, num(rawInput.p2pRate, 1025.00));

  // =========================================================================
  // PILAR 1: MATERIAL DIRECTO + PURGA AMS / CONSUMIBLES SLA
  // =========================================================================
  const amsPlateWasteTotal = amsEnabled ? (amsSwaps * amsGramsPerSwap + amsTowerGrams) : 0;
  const amsWasteUnit = amsPlateWasteTotal / unitsPerPlate;
  const effectiveGramsUnit = modelGrams + amsWasteUnit;
  const materialCostUnit = ((effectiveGramsUnit / spoolWeight) * spoolPrice) + resinConsumablesUnit;

  // =========================================================================
  // PILAR 2: OPERACIÓN DE MÁQUINA (AMORTIZACIÓN + LUZ + REPUESTOS)
  // =========================================================================
  const depreciationPerHr = printerPrice / printerLifespanHours;
  const electricityPerHr = (powerWatts / 1000) * kwhRate;
  const machineHourlyRate = depreciationPerHr + electricityPerHr + spareCostPerHour;
  const machineCostUnit = printHoursUnit * machineHourlyRate;

  // =========================================================================
  // PILAR 3: RESERVA DE RIESGO / FALLOS (SOBRE MATERIAL + MÁQUINA)
  // =========================================================================
  const failureBufferUnit = (materialCostUnit + machineCostUnit) * (failureRatePct / 100);

  // =========================================================================
  // PILAR 4: MANO DE OBRA DIRECTA (SETUP PRORRATEADO + POST-PROCESO) & CAD
  // =========================================================================
  const setupCostLot = (setupMinutes / 60) * laborHourlyRate;
  const setupCostUnit = setupCostLot / quantity;
  const postProcessCostUnit = (postProcessMinutes / 60) * laborHourlyRate;
  const laborCostUnit = setupCostUnit + postProcessCostUnit;

  const cadCostLot = cadHours * cadRate;
  const cadCostUnit = cadCostLot / quantity;

  // =========================================================================
  // PILAR 5: COSTOS FIJOS DEL TALLER (OPEX TRANSPARENTE SIN CARGOS OCULTOS)
  // =========================================================================
  const totalMonthlyOpex = rentCost + payrollCost + adsCost + utilitiesCost;
  const monthlyCapacityHours = printerCount * monthlyHoursPerPrinter;
  const overheadPerHour = includeOverhead ? (totalMonthlyOpex / monthlyCapacityHours) : 0;
  const overheadCostUnit = printHoursUnit * overheadPerHour;

  // =========================================================================
  // PILAR 6: HERRAJES, EMPAQUE & ENVÍO
  // =========================================================================
  const extrasCostUnit = hardwareCostUnit + packagingCostUnit;
  const shippingCostUnit = shippingCostLot / quantity;

  // Totales por unidad y por lote
  const materialCostLot = materialCostUnit * quantity;
  const machineCostLot = machineCostUnit * quantity;
  const failureBufferLot = failureBufferUnit * quantity;
  const laborCostLot = laborCostUnit * quantity;
  const overheadCostLot = overheadCostUnit * quantity;
  const extrasCostLot = extrasCostUnit * quantity;

  // Costo base de manufactura (sin CAD ni envío)
  const mfgBaseCostUnit =
    materialCostUnit +
    machineCostUnit +
    failureBufferUnit +
    laborCostUnit +
    overheadCostUnit +
    extrasCostUnit;
  const mfgBaseCostLot = mfgBaseCostUnit * quantity;

  // Costo base total de producción + envío (el CAD se factura como servicio profesional aparte)
  const productionWithShippingLot = mfgBaseCostLot + shippingCostLot;
  const totalBaseCostLot = mfgBaseCostLot + cadCostLot + shippingCostLot;

  // =========================================================================
  // PRICING COMERCIAL (MARGEN O MARKUP) + DESCUENTO LOTE + URGENCIA + COMISIÓN
  // =========================================================================
  let mfgRetailUnit = 0;
  if (pricingMode === 'margin') {
    const marginDecimal = targetMarginPct / 100;
    mfgRetailUnit = mfgBaseCostUnit / (1 - marginDecimal);
  } else {
    mfgRetailUnit = mfgBaseCostUnit * targetMarkup;
  }

  const appliedDiscountPct = autoVolumeDiscount
    ? getVolumeDiscountPct(quantity)
    : customDiscountPct;

  const mfgRetailLot = mfgRetailUnit * quantity;
  const mfgAfterDiscountLot = mfgRetailLot * (1 - appliedDiscountPct / 100);
  const discountSavedLot = mfgRetailLot - mfgAfterDiscountLot;

  const mfgAfterRushLot = mfgAfterDiscountLot * (1 + rushSurchargePct / 100);
  const rushSurchargeLot = mfgAfterRushLot - mfgAfterDiscountLot;

  const preFeeTotalLot = mfgAfterRushLot + cadCostLot + shippingCostLot;
  const feeDecimal = platformFeePct / 100;
  const calculatedCashLot = preFeeTotalLot / (1 - feeDecimal);

  // =========================================================================
  // PEDIDO MÍNIMO Y RECÁLCULO HONESTO DE UTILIDAD NETA
  // =========================================================================
  const hasActiveWork =
    modelGrams > 0 ||
    printHoursUnit > 0 ||
    cadHours > 0 ||
    extrasCostUnit > 0;

  const isMinApplied = hasActiveWork && minOrderUsd > 0 && calculatedCashLot < minOrderUsd;
  const finalCashLot = isMinApplied ? minOrderUsd : calculatedCashLot;
  const finalCashUnit = finalCashLot / quantity;

  const realPlatformFeeLot = finalCashLot * feeDecimal;
  const netRevenueLot = finalCashLot - realPlatformFeeLot;

  // Utilidad neta pura de manufactura (descontando costos, envío, comisión y servicio CAD)
  const netProfitLot = netRevenueLot - totalBaseCostLot;
  const netProfitUnit = netProfitLot / quantity;
  // Ingreso neto combinado para el taller (utilidad manufactura + honorarios CAD)
  const totalTakeHomeLot = netRevenueLot - productionWithShippingLot;

  const realMarginPct = finalCashLot > 0 ? (netProfitLot / finalCashLot) * 100 : 0;
  const effectiveMarkup =
    mfgBaseCostLot > 0
      ? (netRevenueLot - cadCostLot - shippingCostLot) / mfgBaseCostLot
      : 0;

  const totalPrintHoursLot = printHoursUnit * quantity;
  const profitPerMachineHour = totalPrintHoursLot > 0 ? netProfitLot / totalPrintHoursLot : 0;

  // =========================================================================
  // MOTOR CAMBIARIO DUAL VENEZUELA (ESCUDO ANTI-ARBITRAJE BCV vs BINANCE P2P)
  // =========================================================================
  const spreadPct = ((p2pRate / bcvRate) - 1) * 100;
  const bcvMultiplier = dualCurrencyEnabled && p2pRate > bcvRate ? (p2pRate / bcvRate) : 1;

  const finalBcvUsdLot = finalCashLot * bcvMultiplier;
  const finalBcvUsdUnit = finalBcvUsdLot / quantity;

  const finalVesLot = finalBcvUsdLot * bcvRate;
  const finalVesUnit = finalVesLot / quantity;

  const cashSavingsUsdLot = Math.max(0, finalBcvUsdLot - finalCashLot);
  const cashSavingsPct = finalBcvUsdLot > 0 ? (cashSavingsUsdLot / finalBcvUsdLot) * 100 : 0;

  // Telemetría de producción
  const totalGramsLot = effectiveGramsUnit * quantity;
  const totalAmsWasteLot = amsWasteUnit * quantity;
  const spoolsRequired = totalGramsLot / spoolWeight;
  const estimatedDays = totalPrintHoursLot / (printerCount * 16);

  return {
    quantity,
    unitsPerPlate,
    hasActiveWork,

    // Desglose por unidad
    unit: {
      effectiveGrams: effectiveGramsUnit,
      amsWasteGrams: amsWasteUnit,
      material: materialCostUnit,
      machine: machineCostUnit,
      failureBuffer: failureBufferUnit,
      setup: setupCostUnit,
      postProcess: postProcessCostUnit,
      labor: laborCostUnit,
      overhead: overheadCostUnit,
      extras: extrasCostUnit,
      cad: cadCostUnit,
      shipping: shippingCostUnit,
      mfgBaseCost: mfgBaseCostUnit,
      cashPrice: finalCashUnit,
      bcvUsdPrice: finalBcvUsdUnit,
      vesPrice: finalVesUnit,
      netProfit: netProfitUnit
    },

    // Desglose por lote completo
    lot: {
      totalGrams: totalGramsLot,
      totalAmsWasteGrams: totalAmsWasteLot,
      spoolsRequired,
      totalPrintHours: totalPrintHoursLot,
      estimatedDays,
      material: materialCostLot,
      machine: machineCostLot,
      failureBuffer: failureBufferLot,
      setup: setupCostLot,
      postProcess: postProcessCostUnit * quantity,
      labor: laborCostLot,
      overhead: overheadCostLot,
      extras: extrasCostLot,
      cad: cadCostLot,
      shipping: shippingCostLot,
      mfgBaseCost: mfgBaseCostLot,
      totalBaseCost: totalBaseCostLot,
      discountSaved: discountSavedLot,
      rushSurcharge: rushSurchargeLot,
      platformFee: realPlatformFeeLot,
      netRevenue: netRevenueLot,
      netProfit: netProfitLot,
      totalTakeHome: totalTakeHomeLot,
      cashPrice: finalCashLot,
      bcvUsdPrice: finalBcvUsdLot,
      vesPrice: finalVesLot,
      cashSavingsUsd: cashSavingsUsdLot
    },

    // Tasas y métricas unitarias de máquina / taller
    rates: {
      depreciationPerHr,
      electricityPerHr,
      sparePerHr: spareCostPerHour,
      machineHourlyRate,
      totalMonthlyOpex,
      monthlyCapacityHours,
      overheadPerHour,
      appliedDiscountPct,
      rushSurchargePct,
      platformFeePct,
      realMarginPct,
      effectiveMarkup,
      profitPerMachineHour,
      bcvRate,
      p2pRate,
      spreadPct,
      bcvMultiplier,
      cashSavingsPct
    },

    isMinApplied,
    minOrderUsd
  };
}

/**
 * Genera la matriz comparativa de precios por volumen de lote.
 */
export function calculateBatchTiers(baseInput, tierQtys = [1, 5, 10, 25, 50, 100]) {
  return tierQtys.map((qty) => {
    const res = calculateQuote({
      ...baseInput,
      quantity: qty
    });
    return {
      qty,
      unitCash: res.unit.cashPrice,
      totalCash: res.lot.cashPrice,
      unitBcvUsd: res.unit.bcvUsdPrice,
      totalVes: res.lot.vesPrice,
      discountPct: res.rates.appliedDiscountPct,
      marginPct: res.rates.realMarginPct,
      isMinApplied: res.isMinApplied
    };
  });
}

/**
 * Simulador Inverso ("Negociación Rápida"): evalúa la oferta del cliente en USD Cash.
 */
export function evaluateTargetPrice(quoteResult, targetCashLot) {
  const offer = Math.max(0, num(targetCashLot, 0));
  const qty = quoteResult.quantity || 1;
  const feeDecimal = (quoteResult.rates.platformFeePct || 0) / 100;
  const feeAmount = offer * feeDecimal;
  const netRevenue = offer - feeAmount;
  const netProfit = netRevenue - quoteResult.lot.totalBaseCost;
  const realMarginPct = offer > 0 ? (netProfit / offer) * 100 : 0;
  const totalHours = quoteResult.lot.totalPrintHours || 0;
  const profitPerHour = totalHours > 0 ? netProfit / totalHours : 0;

  let status = 'profitable';
  if (netProfit < 0) {
    status = 'loss';
  } else if (realMarginPct < 20) {
    status = 'tight';
  }

  return {
    targetCashLot: offer,
    targetCashUnit: offer / qty,
    feeAmount,
    netRevenue,
    netProfit,
    realMarginPct,
    profitPerHour,
    status
  };
}
