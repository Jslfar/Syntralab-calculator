/**
 * SYNTRA CALC PRO — Motor de Costos de Manufactura 3D y Precios Duales Venezuela
 * Módulo puro sin dependencias del DOM.
 */

import { VOLUME_DISCOUNT_TIERS, getPieceTypeById } from './presets.js';

/**
 * Convierte un valor a número finito respetando explícitamente el 0.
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

  const setupMinutes = Math.max(0, num(rawInput.setupMinutes, 8));
  const postProcessMinutes = Math.max(0, num(rawInput.postProcessMinutes, 6));
  const laborHourlyRate = Math.max(0, num(rawInput.laborHourlyRate, 5));
  const cadHours = Math.max(0, num(rawInput.cadHours, 0));
  const cadRate = Math.max(0, num(rawInput.cadRate, 15));

  const includeOverhead = rawInput.includeOverhead !== undefined ? Boolean(rawInput.includeOverhead) : false;
  const opexRecoveryMode = rawInput.opexRecoveryMode === 'markup' ? 'markup' : 'recovery';
  const rentCost = Math.max(0, num(rawInput.rentCost, 0));
  const payrollCost = Math.max(0, num(rawInput.payrollCost, 0));
  const adsCost = Math.max(0, num(rawInput.adsCost, 20));
  const utilitiesCost = Math.max(0, num(rawInput.utilitiesCost, 30));
  const printerCount = Math.max(1, num(rawInput.printerCount, 1));
  const monthlyHoursPerPrinter = Math.max(1, num(rawInput.monthlyHoursPerPrinter, 150));

  const hardwareCostUnit = Math.max(0, num(rawInput.hardwareCostUnit, 0));
  const packagingCostUnit = Math.max(0, num(rawInput.packagingCostUnit, 0));
  const shippingCostLot = Math.max(0, num(rawInput.shippingCostLot, 0));

  const pricingMode = rawInput.pricingMode === 'markup' ? 'markup' : 'margin';
  const targetMarginPct = clamp(num(rawInput.targetMarginPct, 58), 0, 95);
  const targetMarkup = clamp(num(rawInput.targetMarkup, 2.4), 1, 20);

  const autoVolumeDiscount = Boolean(rawInput.autoVolumeDiscount);
  const customDiscountPct = clamp(num(rawInput.customDiscountPct, 0), 0, 80);
  const rushSurchargePct = clamp(num(rawInput.rushSurchargePct, 0), 0, 200);
  const platformFeePct = clamp(num(rawInput.platformFeePct, 0), 0, 60);
  const minOrderUsd = Math.max(0, num(rawInput.minOrderUsd, 6.00));

  const dualCurrencyEnabled = rawInput.dualCurrencyEnabled !== undefined ? Boolean(rawInput.dualCurrencyEnabled) : true;
  const bcvRate = Math.max(0.01, num(rawInput.bcvRate, 896.12));
  const p2pRate = Math.max(0.01, num(rawInput.p2pRate, 1025.00));

  // PILAR 1: MATERIAL DIRECTO + PURGA AMS / CONSUMIBLES SLA
  const amsPlateWasteTotal = amsEnabled ? (amsSwaps * amsGramsPerSwap + amsTowerGrams) : 0;
  const amsWasteUnit = amsPlateWasteTotal / unitsPerPlate;
  const effectiveGramsUnit = modelGrams + amsWasteUnit;
  const materialCostUnit = ((effectiveGramsUnit / spoolWeight) * spoolPrice) + resinConsumablesUnit;

  // PILAR 2: OPERACIÓN DE MÁQUINA
  const depreciationPerHr = printerPrice / printerLifespanHours;
  const electricityPerHr = (powerWatts / 1000) * kwhRate;
  const machineHourlyRate = depreciationPerHr + electricityPerHr + spareCostPerHour;
  const machineCostUnit = printHoursUnit * machineHourlyRate;

  // PILAR 3: RESERVA DE RIESGO / FALLOS
  const failureBufferUnit = (materialCostUnit + machineCostUnit) * (failureRatePct / 100);

  // PILAR 4: MANO DE OBRA DIRECTA & CAD
  const setupCostLot = (setupMinutes / 60) * laborHourlyRate;
  const setupCostUnit = setupCostLot / quantity;
  const postProcessCostUnit = (postProcessMinutes / 60) * laborHourlyRate;
  const laborCostUnit = setupCostUnit + postProcessCostUnit;

  const cadCostLot = cadHours * cadRate;
  const cadCostUnit = cadCostLot / quantity;

  // PILAR 5: COSTOS FIJOS DEL TALLER (OPEX)
  const totalMonthlyOpex = rentCost + payrollCost + adsCost + utilitiesCost;
  const monthlyCapacityHours = printerCount * monthlyHoursPerPrinter;
  const overheadPerHour = includeOverhead ? (totalMonthlyOpex / monthlyCapacityHours) : 0;
  const overheadCostUnit = printHoursUnit * overheadPerHour;

  // PILAR 6: HERRAJES, EMPAQUE & ENVÍO
  const extrasCostUnit = hardwareCostUnit + packagingCostUnit;
  const shippingCostUnit = shippingCostLot / quantity;

  // Totales por lote
  const materialCostLot = materialCostUnit * quantity;
  const machineCostLot = machineCostUnit * quantity;
  const failureBufferLot = failureBufferUnit * quantity;
  const laborCostLot = laborCostUnit * quantity;
  const overheadCostLot = overheadCostUnit * quantity;
  const extrasCostLot = extrasCostUnit * quantity;

  // Costo directo sin OPEX fijo vs Costo Base Total con OPEX
  const directMfgCostUnit =
    materialCostUnit +
    machineCostUnit +
    failureBufferUnit +
    laborCostUnit +
    extrasCostUnit;
  const mfgBaseCostUnit = directMfgCostUnit + overheadCostUnit;
  const mfgBaseCostLot = mfgBaseCostUnit * quantity;

  const productionWithShippingLot = mfgBaseCostLot + shippingCostLot;
  const totalBaseCostLot = mfgBaseCostLot + cadCostLot + shippingCostLot;

  // PRICING COMERCIAL:
  // 'recovery' recupera 100% del OPEX (1x) evitando multiplicar alquiler por 3x en piezas largas.
  // 'markup' aplica el margen/markup también sobre el OPEX.
  const marginableBaseUnit = opexRecoveryMode === 'recovery' ? directMfgCostUnit : mfgBaseCostUnit;
  const passThroughOpexUnit = opexRecoveryMode === 'recovery' ? overheadCostUnit : 0;

  let mfgRetailUnit = 0;
  if (pricingMode === 'margin') {
    const marginDecimal = targetMarginPct / 100;
    mfgRetailUnit = (marginableBaseUnit / (1 - marginDecimal)) + passThroughOpexUnit;
  } else {
    mfgRetailUnit = (marginableBaseUnit * targetMarkup) + passThroughOpexUnit;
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

  // PEDIDO MÍNIMO Y RECÁLCULO HONESTO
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

  // Utilidad neta siempre descuenta TODO (directos + OPEX + CAD + envío + comisión)
  const netProfitLot = netRevenueLot - totalBaseCostLot;
  const netProfitUnit = netProfitLot / quantity;
  const totalTakeHomeLot = netRevenueLot - productionWithShippingLot;

  const realMarginPct = finalCashLot > 0 ? (netProfitLot / finalCashLot) * 100 : 0;
  const effectiveMarkup =
    mfgBaseCostLot > 0
      ? (netRevenueLot - cadCostLot - shippingCostLot) / mfgBaseCostLot
      : 0;

  const totalPrintHoursLot = printHoursUnit * quantity;
  const profitPerMachineHour = totalPrintHoursLot > 0 ? netProfitLot / totalPrintHoursLot : 0;

  // MOTOR CAMBIARIO DUAL VENEZUELA
  const spreadPct = ((p2pRate / bcvRate) - 1) * 100;
  const bcvMultiplier = dualCurrencyEnabled && p2pRate > bcvRate ? (p2pRate / bcvRate) : 1;

  const finalBcvUsdLot = finalCashLot * bcvMultiplier;
  const finalBcvUsdUnit = finalBcvUsdLot / quantity;

  const finalVesLot = finalBcvUsdLot * bcvRate;
  const finalVesUnit = finalVesLot / quantity;

  const cashSavingsUsdLot = Math.max(0, finalBcvUsdLot - finalCashLot);
  const cashSavingsPct = finalBcvUsdLot > 0 ? (cashSavingsUsdLot / finalBcvUsdLot) * 100 : 0;

  const totalGramsLot = effectiveGramsUnit * quantity;
  const totalAmsWasteLot = amsWasteUnit * quantity;
  const spoolsRequired = totalGramsLot / spoolWeight;
  const estimatedDays = totalPrintHoursLot / (printerCount * 16);

  return {
    quantity,
    unitsPerPlate,
    hasActiveWork,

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
 * Recomendador Inteligente de Márgenes según tipo de pieza, duración,
 * volumen del lote y complejidad del material.
 */
export function recommendMargin(rawInput = {}, currentQuote = null) {
  const pieceType = getPieceTypeById(rawInput.pieceTypeId);
  const quote = currentQuote || calculateQuote(rawInput);

  const quantity = Math.max(1, Math.floor(num(rawInput.quantity, 1)));
  const printHoursUnit = Math.max(0, num(rawInput.hours, 2)) + (Math.max(0, num(rawInput.minutes, 30)) / 60);
  const filamentId = rawInput.filamentId || 'pla_basic';

  let recommended = pieceType.idealMargin;
  let minPct = pieceType.minMargin;
  let maxPct = pieceType.maxMargin;
  const reasons = [];

  // 1. Ajuste por impresiones largas (evita que piezas pasivas de 8-24h se disparen)
  if (printHoursUnit > 4) {
    const durationDrop = Math.min(14, Math.round((printHoursUnit - 4) * 1.1));
    recommended -= durationDrop;
    maxPct -= Math.round(durationDrop * 0.5);
    reasons.push(`ajuste -${durationDrop}% por impresión de ${printHoursUnit.toFixed(1)}h`);
  }

  // 2. Ajuste por volumen de lote
  if (quantity >= 50) {
    recommended -= 6;
    reasons.push('escala lote 50+ uds');
  } else if (quantity >= 15) {
    recommended -= 3;
    reasons.push('escala lote 15+ uds');
  }

  // 3. Prima por material técnico
  if (['cf_pro', 'asa_uv', 'tpu_95a', 'sla_resin'].includes(filamentId)) {
    recommended += 4;
    reasons.push('prima material técnico');
  }

  recommended = clamp(Math.round(recommended), Math.max(25, minPct - 6), 78);
  minPct = clamp(minPct, 20, recommended);
  maxPct = clamp(Math.max(maxPct, recommended + 4), recommended, 82);

  const suggestedQuote = calculateQuote({
    ...rawInput,
    pricingMode: 'margin',
    targetMarginPct: recommended
  });

  // Diagnóstico de salud comercial de la cotización actual
  let status = 'optimal';
  let statusLabel = 'Precio Óptimo';

  if (quote.hasActiveWork) {
    if (quote.lot.netProfit < 0 || quote.rates.realMarginPct < Math.max(18, minPct - 8)) {
      status = 'underpriced';
      statusLabel = 'Margen Bajo';
    } else if (
      !quote.isMinApplied &&
      (quote.lot.cashPrice > suggestedQuote.lot.cashPrice * 1.22 ||
        (rawInput.pricingMode === 'margin' && num(rawInput.targetMarginPct, 58) > maxPct + 4))
    ) {
      status = 'overpriced';
      statusLabel = 'Precio Alto';
    }
  }

  const reasonText = reasons.length > 0
    ? `${pieceType.shortName} (${reasons.join(', ')})`
    : `${pieceType.name} — banda comercial ${minPct}%–${maxPct}%`;

  return {
    pieceType,
    recommendedPct: recommended,
    minPct,
    maxPct,
    suggestedCashLot: suggestedQuote.lot.cashPrice,
    suggestedCashUnit: suggestedQuote.unit.cashPrice,
    suggestedVesLot: suggestedQuote.lot.vesPrice,
    status,
    statusLabel,
    reason: reasonText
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
