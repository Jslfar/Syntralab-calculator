import test from 'node:test';
import assert from 'node:assert/strict';

import { calculateQuote, calculateBatchTiers, evaluateTargetPrice, recommendMargin } from '../js/engine.js';
import { parseGcodeText, parseStlBuffer, parseDurationString } from '../js/file-parser.js';

function approx(actual, expected, tol = 0.01) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `Expected ${actual} to be within ${tol} of ${expected}`
  );
}

test('6-pillar cost calculation & transparent OPEX (markup mode)', () => {
  const res = calculateQuote({
    quantity: 1,
    unitsPerPlate: 1,
    spoolPrice: 20,
    spoolWeight: 1000,
    modelGrams: 100, // $2.00
    amsEnabled: false,
    hours: 2,
    minutes: 0, // 2h
    printerPrice: 1000,
    printerLifespanHours: 5000, // $0.20/h
    powerWatts: 200,
    kwhRate: 0.10, // $0.02/h
    spareCostPerHour: 0.18, // $0.18/h => machine total = $0.40/h => $0.80
    failureRatePct: 10, // 10% of ($2.00 + $0.80) = $0.28
    setupMinutes: 15,
    postProcessMinutes: 15, // 30m = 0.5h @ $10/h = $5.00
    laborHourlyRate: 10,
    cadHours: 0,
    cadRate: 15,
    includeOverhead: true,
    opexRecoveryMode: 'markup',
    rentCost: 500,
    payrollCost: 300,
    adsCost: 150,
    utilitiesCost: 50, // total $1000/mo
    printerCount: 2,
    monthlyHoursPerPrinter: 250, // 500h/mo => $2.00/h => $4.00
    hardwareCostUnit: 0.50,
    packagingCostUnit: 0.25, // extras = $0.75
    shippingCostLot: 0,
    pricingMode: 'margin',
    targetMarginPct: 50,
    autoVolumeDiscount: false,
    customDiscountPct: 0,
    rushSurchargePct: 0,
    platformFeePct: 0,
    minOrderUsd: 6,
    dualCurrencyEnabled: true,
    bcvRate: 800,
    p2pRate: 1000
  });

  approx(res.lot.material, 2.00);
  approx(res.lot.machine, 0.80);
  approx(res.lot.failureBuffer, 0.28);
  approx(res.lot.labor, 5.00);
  approx(res.lot.overhead, 4.00);
  approx(res.lot.extras, 0.75);

  const expectedBase = 2.00 + 0.80 + 0.28 + 5.00 + 4.00 + 0.75; // 12.83
  approx(res.lot.mfgBaseCost, expectedBase);
  approx(res.lot.cashPrice, expectedBase * 2); // 50% margin = 2x = 25.66
  approx(res.lot.netProfit, expectedBase);
  approx(res.rates.realMarginPct, 50.0);
});

test('OPEX recovery mode (1x) prevents overpricing long prints while keeping honest net profit', () => {
  const baseInput = {
    quantity: 1,
    spoolPrice: 18,
    spoolWeight: 1000,
    modelGrams: 300, // $5.40
    hours: 12,
    minutes: 0,
    printerPrice: 950,
    printerLifespanHours: 6000,
    powerWatts: 150,
    kwhRate: 0.05,
    spareCostPerHour: 0.14,
    failureRatePct: 10,
    setupMinutes: 5,
    postProcessMinutes: 4,
    laborHourlyRate: 5,
    includeOverhead: true,
    rentCost: 500,
    payrollCost: 300,
    adsCost: 150,
    utilitiesCost: 50,
    printerCount: 3,
    monthlyHoursPerPrinter: 300, // OPEX = $1.111/h => 12h = $13.333
    pricingMode: 'margin',
    targetMarginPct: 45,
    minOrderUsd: 6
  };

  const recoveryRes = calculateQuote({ ...baseInput, opexRecoveryMode: 'recovery' });
  const markupRes = calculateQuote({ ...baseInput, opexRecoveryMode: 'markup' });

  // Recovery mode must be substantially more competitive than markup-on-OPEX
  assert.ok(recoveryRes.lot.cashPrice < markupRes.lot.cashPrice - 10);
  // Net profit still honestly deducts full OPEX
  approx(recoveryRes.lot.netProfit, recoveryRes.lot.cashPrice - recoveryRes.lot.totalBaseCost);
  assert.ok(recoveryRes.lot.netProfit > 0);
});

test('Smart Margin Advisor tapers long decor prints and flags overpriced/underpriced/optimal', () => {
  const decorLong = {
    pieceTypeId: 'decor',
    filamentId: 'pla_basic',
    quantity: 1,
    modelGrams: 300,
    hours: 12,
    minutes: 0,
    includeOverhead: false,
    pricingMode: 'margin',
    targetMarginPct: 75 // way too high for a 12h decor piece
  };

  const recOver = recommendMargin(decorLong);
  assert.equal(recOver.status, 'overpriced');
  assert.ok(recOver.recommendedPct < 44); // tapered down from 44% ideal for 12h

  const recOpt = recommendMargin({ ...decorLong, targetMarginPct: recOver.recommendedPct });
  assert.equal(recOpt.status, 'optimal');

  const recUnder = recommendMargin({ ...decorLong, targetMarginPct: 10 });
  assert.equal(recUnder.status, 'underpriced');

  const recEng = recommendMargin({
    pieceTypeId: 'engineering',
    filamentId: 'cf_pro',
    quantity: 1,
    modelGrams: 60,
    hours: 2,
    minutes: 0,
    pricingMode: 'margin',
    targetMarginPct: 68
  });
  assert.ok(recEng.recommendedPct >= 70); // technical material bonus
});

test('Explicit 0 values are respected (no || fallback bug)', () => {
  const res = calculateQuote({
    quantity: 1,
    spoolPrice: 20,
    spoolWeight: 1000,
    modelGrams: 50,
    hours: 1,
    minutes: 0,
    printerPrice: 0,
    printerLifespanHours: 5000,
    powerWatts: 100,
    kwhRate: 0,
    spareCostPerHour: 0,
    failureRatePct: 0,
    setupMinutes: 0,
    postProcessMinutes: 0,
    laborHourlyRate: 0,
    cadHours: 0,
    includeOverhead: true,
    rentCost: 0,
    payrollCost: 0,
    adsCost: 0,
    utilitiesCost: 0,
    hardwareCostUnit: 0,
    packagingCostUnit: 0,
    shippingCostLot: 0,
    pricingMode: 'margin',
    targetMarginPct: 50,
    minOrderUsd: 0
  });

  approx(res.lot.machine, 0);
  approx(res.lot.failureBuffer, 0);
  approx(res.lot.labor, 0);
  approx(res.lot.overhead, 0);
  approx(res.lot.material, 1.00);
  approx(res.lot.cashPrice, 2.00);
  assert.equal(res.isMinApplied, false);
});

test('Minimum order recalculates honest profit and margin', () => {
  const res = calculateQuote({
    quantity: 1,
    spoolPrice: 18,
    spoolWeight: 1000,
    modelGrams: 5,
    hours: 0,
    minutes: 15,
    printerPrice: 350,
    printerLifespanHours: 5000,
    powerWatts: 80,
    kwhRate: 0.05,
    spareCostPerHour: 0.08,
    failureRatePct: 10,
    setupMinutes: 0,
    postProcessMinutes: 0,
    includeOverhead: false,
    pricingMode: 'margin',
    targetMarginPct: 50,
    platformFeePct: 0,
    minOrderUsd: 6.00
  });

  assert.equal(res.isMinApplied, true);
  approx(res.lot.cashPrice, 6.00);
  approx(res.lot.netProfit, 6.00 - res.lot.totalBaseCost);
  assert.ok(res.rates.realMarginPct > 90);
});

test('AMS purge waste divides across unitsPerPlate', () => {
  const res = calculateQuote({
    quantity: 4,
    unitsPerPlate: 4,
    spoolPrice: 20,
    spoolWeight: 1000,
    modelGrams: 10,
    amsEnabled: true,
    amsSwaps: 20,
    amsGramsPerSwap: 1.0,
    amsTowerGrams: 20,
    hours: 1,
    minutes: 0,
    includeOverhead: false,
    minOrderUsd: 0
  });

  approx(res.unit.amsWasteGrams, 10);
  approx(res.unit.effectiveGrams, 20);
  approx(res.lot.totalGrams, 80);
  approx(res.lot.material, 1.60);
});

test('Batch amortization & Venezuela Dual-Currency Anti-Arbitrage parity', () => {
  const res = calculateQuote({
    quantity: 20,
    spoolPrice: 18,
    spoolWeight: 1000,
    modelGrams: 50,
    hours: 1,
    minutes: 30,
    setupMinutes: 30,
    postProcessMinutes: 2,
    laborHourlyRate: 10,
    cadHours: 1,
    cadRate: 20,
    includeOverhead: false,
    pricingMode: 'margin',
    targetMarginPct: 50,
    autoVolumeDiscount: true,
    platformFeePct: 10,
    dualCurrencyEnabled: true,
    bcvRate: 896.12,
    p2pRate: 1025.00
  });

  assert.equal(res.rates.appliedDiscountPct, 15);
  approx(res.lot.vesPrice / 1025.00, res.lot.cashPrice, 0.02);
  assert.ok(res.lot.bcvUsdPrice > res.lot.cashPrice);
  approx(res.lot.platformFee, res.lot.cashPrice * 0.10);

  const tiers = calculateBatchTiers({ modelGrams: 50, hours: 1, autoVolumeDiscount: true });
  assert.equal(tiers.length, 6);
  assert.ok(tiers[5].unitCash < tiers[0].unitCash);
});

test('Reverse target solver detects profitable, tight, and loss offers', () => {
  const quote = calculateQuote({
    quantity: 1,
    spoolPrice: 20,
    modelGrams: 100,
    hours: 2,
    minutes: 0,
    printerPrice: 1000,
    printerLifespanHours: 5000,
    powerWatts: 200,
    kwhRate: 0.10,
    spareCostPerHour: 0.18,
    failureRatePct: 10,
    setupMinutes: 30,
    postProcessMinutes: 30,
    laborHourlyRate: 10,
    includeOverhead: false,
    platformFeePct: 0
  });

  const loss = evaluateTargetPrice(quote, 10.00);
  assert.equal(loss.status, 'loss');
  assert.ok(loss.netProfit < 0);

  const tight = evaluateTargetPrice(quote, 15.00);
  assert.equal(tight.status, 'tight');

  const profit = evaluateTargetPrice(quote, 30.00);
  assert.equal(profit.status, 'profitable');
});

test('G-code parser supports Bambu Studio, OrcaSlicer, PrusaSlicer, and Cura', () => {
  const bambu = `
; HEADER_BLOCK_START
; BambuStudio 01.08.04.51
; total estimated time: 1d 2h 30m 0s
; total layer number: 420
; filament_type = PLA
; total filament weight [g] : 142.5
; total filament change = 18
; HEADER_BLOCK_END
`;
  const rBambu = parseGcodeText(bambu);
  assert.equal(rBambu.slicer, 'Bambu Studio');
  assert.equal(rBambu.hours, 26);
  assert.equal(rBambu.minutes, 30);
  approx(rBambu.grams, 142.5);
  assert.equal(rBambu.layers, 420);
  assert.equal(rBambu.toolChanges, 18);

  const prusa = `
; generated by OrcaSlicer 2.1.0
; filament used [g] = 12.5, 4.3
; estimated printing time (normal mode) = 2h 15m 20s
`;
  const rPrusa = parseGcodeText(prusa);
  assert.equal(rPrusa.slicer, 'OrcaSlicer');
  assert.equal(rPrusa.hours, 2);
  assert.equal(rPrusa.minutes, 15);
  approx(rPrusa.grams, 16.8);

  const cura = `
;FLAVOR:Marlin
;TIME:5400
;Filament used: 10.0m
;LAYER_COUNT:120
`;
  const rCura = parseGcodeText(cura, 1.24);
  assert.equal(rCura.slicer, 'Ultimaker Cura');
  assert.equal(rCura.hours, 1);
  assert.equal(rCura.minutes, 30);
  assert.ok(rCura.grams > 25 && rCura.grams < 35);
  assert.equal(rCura.layers, 120);

  const dur = parseDurationString('45m 40s');
  assert.equal(dur.hours, 0);
  assert.equal(dur.minutes, 46);
});

test('ASCII STL parser computes exact 10x10x10 mm cube volume (1.00 cm³)', () => {
  const cubeStl = `solid cube
facet normal 0 0 -1
  outer loop
    vertex 0 0 0
    vertex 0 10 0
    vertex 10 10 0
  endloop
endfacet
facet normal 0 0 -1
  outer loop
    vertex 0 0 0
    vertex 10 10 0
    vertex 10 0 0
  endloop
endfacet
facet normal 0 0 1
  outer loop
    vertex 0 0 10
    vertex 10 0 10
    vertex 10 10 10
  endloop
endfacet
facet normal 0 0 1
  outer loop
    vertex 0 0 10
    vertex 10 10 10
    vertex 0 10 10
  endloop
endfacet
facet normal 0 -1 0
  outer loop
    vertex 0 0 0
    vertex 10 0 0
    vertex 10 0 10
  endloop
endfacet
facet normal 0 -1 0
  outer loop
    vertex 0 0 0
    vertex 10 0 10
    vertex 0 0 10
  endloop
endfacet
facet normal 0 1 0
  outer loop
    vertex 0 10 0
    vertex 0 10 10
    vertex 10 10 10
  endloop
endfacet
facet normal 0 1 0
  outer loop
    vertex 0 10 0
    vertex 10 10 10
    vertex 10 10 0
  endloop
endfacet
facet normal -1 0 0
  outer loop
    vertex 0 0 0
    vertex 0 0 10
    vertex 0 10 10
  endloop
endfacet
facet normal -1 0 0
  outer loop
    vertex 0 0 0
    vertex 0 10 10
    vertex 0 10 0
  endloop
endfacet
facet normal 1 0 0
  outer loop
    vertex 10 0 0
    vertex 10 10 0
    vertex 10 10 10
  endloop
endfacet
facet normal 1 0 0
  outer loop
    vertex 10 0 0
    vertex 10 10 10
    vertex 10 0 10
  endloop
endfacet
endsolid cube`;

  const buf = new TextEncoder().encode(cubeStl).buffer;
  const res = parseStlBuffer(buf, 1.24, 100);
  approx(res.volumeCm3, 1.00, 0.01);
  assert.equal(res.triangles, 12);
  assert.equal(res.bboxMm.x, 10);
  assert.equal(res.bboxMm.y, 10);
  assert.equal(res.bboxMm.z, 10);
  approx(res.grams, 1.24, 0.02);
});
