/**
 * SYNTRA CALC PRO — Controlador Principal (Mobile-First + Recomendador de Márgenes)
 */

import {
  SYNTRA_CONTACT,
  PIECE_TYPES,
  FILAMENT_PRESETS,
  PRINTER_PRESETS,
  WORKSHOP_PROFILES,
  getPieceTypeById,
  getFilamentById,
  getPrinterById
} from './presets.js';
import {
  calculateQuote,
  calculateBatchTiers,
  evaluateTargetPrice,
  recommendMargin,
  num
} from './engine.js';
import { analyzeModelFile } from './file-parser.js';

const STORAGE_STATE_KEY = 'syntra_calc_pro_state_v2';
const STORAGE_HISTORY_KEY = 'syntra_calc_pro_history_v1';
const STORAGE_CART_KEY = 'syntra_calc_pro_cart_v1';
const STORAGE_FX_CACHE_KEY = 'syntra_calc_pro_fx_v1';
const FX_CACHE_TTL_MS = 15 * 60 * 1000;

const DEFAULT_STATE = {
  workshopProfile: 'maker',
  pieceTypeId: 'functional',
  partName: 'Soporte Técnico Personalizado',
  quantity: 1,
  unitsPerPlate: 1,
  filamentId: 'pla_basic',
  useCashSpoolBasis: true,
  spoolPrice: 18.00,
  spoolWeight: 1000,
  modelGrams: 85,
  amsEnabled: false,
  amsSwaps: 25,
  amsGramsPerSwap: 0.80,
  amsTowerGrams: 12,
  resinConsumablesUnit: 0.60,

  printerId: 'bambu_p1s',
  hours: 2,
  minutes: 30,
  printerPrice: 950,
  printerLifespanHours: 6000,
  powerWatts: 150,
  kwhRate: 0.05,
  spareCostPerHour: 0.14,
  failureRatePct: 12,

  setupMinutes: 8,
  postProcessMinutes: 6,
  laborHourlyRate: 5,
  cadHours: 0,
  cadRate: 15,

  includeOverhead: false,
  opexRecoveryMode: 'recovery',
  rentCost: 0,
  payrollCost: 0,
  adsCost: 20,
  utilitiesCost: 30,
  printerCount: 1,
  monthlyHoursPerPrinter: 150,

  hardwareCostUnit: 0,
  packagingCostUnit: 0,
  shippingCostLot: 0,

  pricingMode: 'margin',
  targetMarginPct: 58,
  targetMarkup: 2.4,
  autoVolumeDiscount: true,
  customDiscountPct: 0,
  rushSurchargePct: 0,
  platformFeePct: 0,
  minOrderUsd: 6.00,

  dualCurrencyEnabled: true,
  bcvRate: SYNTRA_CONTACT.defaultBcvRate,
  p2pRate: SYNTRA_CONTACT.defaultP2pRate,

  workshopName: SYNTRA_CONTACT.brandName,
  workshopWa: SYNTRA_CONTACT.whatsappDisplay,
  printShowInternalCosts: false
};

let state = loadState();
let projectCart = loadJsonArray(STORAGE_CART_KEY);
let quoteHistory = loadJsonArray(STORAGE_HISTORY_KEY);
let lastResult = null;
let lastRecommendation = null;
let waMode = 'single';

const $ = (id) => document.getElementById(id);

function fmtUsd(val) {
  const n = Number(val) || 0;
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtVes(val) {
  const n = Number(val) || 0;
  return 'Bs. ' + n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    return { ...DEFAULT_STATE, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignorar errores en modo privado
  }
}

function loadJsonArray(key) {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveJsonArray(key, arr) {
  try {
    localStorage.setItem(key, JSON.stringify(arr));
  } catch {
    // Ignorar
  }
}

/* ==========================================================================
   INICIALIZACIÓN DE UI Y PRESETS
   ========================================================================== */
function populateUiTemplates() {
  $('pieceTypeGrid').innerHTML = PIECE_TYPES.map((pt) => `
    <button type="button" class="piece-tile ${pt.id === state.pieceTypeId ? 'active' : ''}" data-piece-type="${pt.id}" title="${escapeHtml(pt.desc)}">
      <span class="pt-icon">${pt.icon}</span>
      <span>${escapeHtml(pt.shortName)}</span>
    </button>
  `).join('');

  $('filamentPreset').innerHTML = FILAMENT_PRESETS.map((f) => {
    const badge = f.id === 'custom' ? '' : ` — $${f.priceCash.toFixed(2)} Cash / $${f.priceBcv.toFixed(2)} BCV`;
    return `<option value="${f.id}">${escapeHtml(f.name)}${badge}</option>`;
  }).join('');

  $('printerPreset').innerHTML = PRINTER_PRESETS.map((p) => {
    return `<option value="${p.id}">${escapeHtml(p.name)}</option>`;
  }).join('');

  // En móvil (< 1024px) colapsar también el desglose Donut por defecto para máxima limpieza
  if (window.innerWidth < 1024) {
    $('drawerBreakdown').classList.remove('open');
  }
}

const NUMERIC_INPUT_KEYS = [
  'quantity', 'unitsPerPlate', 'spoolPrice', 'spoolWeight', 'modelGrams',
  'amsSwaps', 'amsGramsPerSwap', 'amsTowerGrams', 'resinConsumablesUnit',
  'hours', 'minutes', 'printerPrice', 'printerLifespanHours', 'powerWatts',
  'kwhRate', 'spareCostPerHour', 'failureRatePct', 'setupMinutes',
  'postProcessMinutes', 'laborHourlyRate', 'cadHours', 'cadRate',
  'rentCost', 'payrollCost', 'adsCost', 'utilitiesCost', 'printerCount',
  'monthlyHoursPerPrinter', 'hardwareCostUnit', 'packagingCostUnit',
  'shippingCostLot', 'targetMarginPct', 'targetMarkup', 'customDiscountPct',
  'platformFeePct', 'minOrderUsd'
];

function syncDomFromState() {
  $('calc-bcv').value = state.bcvRate;
  $('calc-p2p').value = state.p2pRate;
  $('dualCurrencyEnabled').checked = state.dualCurrencyEnabled;

  $('partName').value = state.partName;
  $('filamentPreset').value = state.filamentId;
  $('useCashSpoolBasis').checked = state.useCashSpoolBasis;
  $('amsEnabled').checked = state.amsEnabled;
  $('printerPreset').value = state.printerId;
  $('includeOverhead').checked = state.includeOverhead;
  $('opexRecoveryMode').value = state.opexRecoveryMode;
  $('autoVolumeDiscount').checked = state.autoVolumeDiscount;
  $('rushSurchargePct').value = String(state.rushSurchargePct);

  $('workshopNameInput').value = state.workshopName;
  $('workshopWaInput').value = state.workshopWa;
  $('printShowInternalCosts').checked = state.printShowInternalCosts;

  for (const key of NUMERIC_INPUT_KEYS) {
    const el = $(key);
    if (el) el.value = state[key];
  }

  $('marginSlider').value = state.targetMarginPct;
  $('markupSlider').value = state.targetMarkup;

  document.querySelectorAll('.piece-tile').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.pieceType === state.pieceTypeId);
  });
  const pt = getPieceTypeById(state.pieceTypeId);
  $('pieceTypeHint').textContent = pt.name;

  document.querySelectorAll('.ws-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.profile === state.workshopProfile);
  });

  $('marginControlsWrap').style.display = state.pricingMode === 'margin' ? 'block' : 'none';
  $('markupControlsWrap').style.display = state.pricingMode === 'markup' ? 'block' : 'none';
  $('marginModeLabel').textContent = state.pricingMode === 'margin' ? 'Margen Comercial (%)' : 'Multiplicador Markup (×)';
  $('btnTogglePricingMode').textContent = state.pricingMode === 'margin' ? 'Cambiar a Markup (×)' : 'Cambiar a Margen (%)';

  $('customDiscountPct').disabled = state.autoVolumeDiscount;
  $('customDiscountPct').style.opacity = state.autoVolumeDiscount ? '0.55' : '1';

  const fil = getFilamentById(state.filamentId);
  const isSla = fil.tech === 'sla';
  $('slaPanel').style.display = isSla ? 'block' : 'none';
  $('weightUnitTag').textContent = isSla ? 'mL' : 'g';
  $('modelGramUnit').textContent = isSla ? 'mL' : 'g';
  $('modelWeightLabel').textContent = isSla ? 'mililitros mL' : 'gramos';

  syncDomHighlightStates();
}

function syncDomHighlightStates() {
  document.querySelectorAll('.failure-chip').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.failure) === Number(state.failureRatePct));
  });
  document.querySelectorAll('.fee-chip').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.fee) === Number(state.platformFeePct));
  });
  document.querySelectorAll('.qty-chip').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.setQty) === Number(state.quantity));
  });
}

/* ==========================================================================
   DONUT SVG & RENDER COMPLETO
   ========================================================================== */
function renderDonutChart(segments, totalPrice) {
  const svg = $('costDonutSvg');
  const radius = 44;
  const circumference = 2 * Math.PI * radius;

  if (totalPrice <= 0) {
    svg.innerHTML = `<circle cx="59" cy="59" r="${radius}" fill="none" stroke="rgba(200,210,225,0.12)" stroke-width="13"></circle>`;
    return;
  }

  let cumulativeOffset = 0;
  const circles = segments
    .filter((s) => s.value > 0)
    .map((seg) => {
      const pct = Math.max(0, seg.value / totalPrice);
      const strokeLen = pct * circumference;
      const offset = -cumulativeOffset;
      cumulativeOffset += strokeLen;
      return `<circle cx="59" cy="59" r="${radius}" fill="none" stroke="${seg.color}" stroke-width="13"
        stroke-dasharray="${strokeLen.toFixed(2)} ${circumference.toFixed(2)}"
        stroke-dashoffset="${offset.toFixed(2)}"
        transform="rotate(-90 59 59)"></circle>`;
    });

  svg.innerHTML = `
    <circle cx="59" cy="59" r="${radius}" fill="none" stroke="rgba(255,255,255,0.05)" stroke-width="13"></circle>
    ${circles.join('')}
  `;
}

function renderAdvisor(quoteResult) {
  const rec = recommendMargin(state, quoteResult);
  lastRecommendation = rec;

  const box = $('marginAdvisorCard');
  box.className = `advisor-box status-${rec.status}`;
  $('advisorStatusPill').textContent = rec.statusLabel;
  $('advisorTitle').textContent = `Sugerido: ${rec.recommendedPct}% → ${fmtUsd(rec.suggestedCashLot)} Cash`;
  $('advisorDesc').textContent = `${rec.reason} (banda ${rec.minPct}%–${rec.maxPct}%)`;

  const applyBtn = $('btnApplyRecommended');
  applyBtn.textContent = `Aplicar ${rec.recommendedPct}%`;
  const alreadyMatches =
    state.pricingMode === 'margin' && Math.round(Number(state.targetMarginPct)) === rec.recommendedPct;
  applyBtn.style.display = alreadyMatches ? 'none' : 'inline-block';

  // Botones dinámicos Económico / Recomendado / Premium según tipo de pieza
  const ecoPct = rec.minPct;
  const idealPct = rec.recommendedPct;
  const premPct = rec.maxPct;

  const btnEco = $('btnTierEco');
  const btnIdeal = $('btnTierIdeal');
  const btnPrem = $('btnTierPrem');

  btnEco.textContent = `Económico (${ecoPct}%)`;
  btnEco.dataset.margin = String(ecoPct);
  btnEco.classList.toggle('active', state.pricingMode === 'margin' && Math.round(state.targetMarginPct) === ecoPct);

  btnIdeal.textContent = `Ideal (${idealPct}%)`;
  btnIdeal.dataset.margin = String(idealPct);
  btnIdeal.classList.toggle('active', state.pricingMode === 'margin' && Math.round(state.targetMarginPct) === idealPct);

  btnPrem.textContent = `Premium (${premPct}%)`;
  btnPrem.dataset.margin = String(premPct);
  btnPrem.classList.toggle('active', state.pricingMode === 'margin' && Math.round(state.targetMarginPct) === premPct);
}

function renderAll() {
  lastResult = calculateQuote(state);
  const r = lastResult;

  // FX chip & spread
  const spreadSign = r.rates.spreadPct >= 0 ? '+' : '';
  $('spreadBadge').textContent = `Brecha: ${spreadSign}${r.rates.spreadPct.toFixed(1)}%`;
  $('fxChipLabel').textContent = `BCV ${Math.round(r.rates.bcvRate)} • P2P ${Math.round(r.rates.p2pRate)}`;

  // Accordion live summaries
  const pr = getPrinterById(state.printerId);
  $('amsSummaryPill').textContent = state.amsEnabled ? `+${r.unit.amsWasteGrams.toFixed(1)}g/ud` : 'Inactivo';
  $('machineSummaryPill').textContent = `${pr.name.replace('Bambu Lab ', '')} • ${state.failureRatePct}%`;
  $('machineRateBadge').textContent = `${fmtUsd(r.rates.machineHourlyRate)}/h`;

  const extrasTotal = r.lot.extras + r.lot.shipping;
  $('extrasSummaryPill').textContent = `${fmtUsd(extrasTotal)} • Mín ${fmtUsd(r.minOrderUsd)}`;

  const prof = WORKSHOP_PROFILES[state.workshopProfile] || WORKSHOP_PROFILES.maker;
  $('opexSummaryPill').textContent = state.includeOverhead
    ? `${prof.label.split(' ')[0]} • ${fmtUsd(r.rates.overheadPerHour)}/h`
    : `${prof.label.split(' ')[0]} • Off`;

  $('opexSummaryLine').textContent =
    `OPEX total: ${fmtUsd(r.rates.totalMonthlyOpex)}/mes • Capacidad: ${r.rates.monthlyCapacityHours} h/mes • Absorción: ${fmtUsd(r.rates.overheadPerHour)}/h`;

  if (state.autoVolumeDiscount) {
    $('customDiscountPct').value = r.rates.appliedDiscountPct;
  }

  // Advisor
  renderAdvisor(r);

  // Dual Hero Prices
  $('outCashTotal').textContent = fmtUsd(r.lot.cashPrice);
  $('outCashUnit').textContent = r.quantity > 1
    ? `${fmtUsd(r.unit.cashPrice)} / ud (${r.quantity} uds)`
    : `${fmtUsd(r.unit.cashPrice)} / pieza`;

  const bcvBox = $('bcvBoxWrap');
  if (state.dualCurrencyEnabled) {
    bcvBox.style.opacity = '1';
    $('outVesTotal').textContent = fmtVes(r.lot.vesPrice);
    $('outBcvUsd').textContent = `${fmtUsd(r.lot.bcvUsdPrice)} USD BCV`;
    $('outVesUnit').textContent = r.quantity > 1 ? `${fmtVes(r.unit.vesPrice)} / ud` : `Tasa ${r.rates.bcvRate.toFixed(2)} Bs`;
    $('outSavingsBadge').style.display = r.rates.cashSavingsPct > 0.2 ? 'inline-block' : 'none';
    $('outSavingsBadge').textContent = `Ahorras ${r.rates.cashSavingsPct.toFixed(1)}%`;
  } else {
    bcvBox.style.opacity = '0.5';
    $('outVesTotal').textContent = fmtVes(r.lot.cashPrice * r.rates.bcvRate);
    $('outBcvUsd').textContent = `${fmtUsd(r.lot.cashPrice)} Base`;
    $('outVesUnit').textContent = 'Modo Dual Off';
    $('outSavingsBadge').style.display = 'none';
  }

  const minAlert = $('minOrderAlert');
  if (r.isMinApplied) {
    minAlert.style.display = 'block';
    minAlert.textContent = `⚠️ Ajustado a pedido mínimo operativo (${fmtUsd(r.minOrderUsd)} USD)`;
  } else {
    minAlert.style.display = 'none';
  }

  // 3-KPI Strip
  $('kpiBaseCost').textContent = fmtUsd(r.lot.totalBaseCost);
  $('kpiSpools').textContent = `${r.lot.spoolsRequired.toFixed(2)} rollos`;

  const profitEl = $('kpiNetProfit');
  profitEl.textContent = fmtUsd(r.lot.netProfit);
  profitEl.className = 'kpi-val tnum ' + (r.lot.netProfit < 0 ? 'danger' : r.rates.realMarginPct < 20 ? 'warning' : 'positive');
  $('kpiRealMargin').textContent = `${r.rates.realMarginPct.toFixed(1)}% margen`;

  const totalMins = Math.round(r.lot.totalPrintHours * 60);
  $('kpiProfitPerHr').textContent = `${fmtUsd(r.rates.profitPerMachineHour)}/h`;
  $('kpiPrintTime').textContent = `${Math.floor(totalMins / 60)}h ${totalMins % 60}m`;

  // Donut & 6-Pillar Ledger
  $('ledgerTotalLabel').textContent = `${fmtUsd(r.lot.cashPrice)}`;
  $('donutMarginVal').textContent = `${r.rates.realMarginPct.toFixed(0)}%`;

  const segments = [
    { label: 'Material + AMS', value: r.lot.material, color: '#C8D0DC' },
    { label: 'Máquina (Dep+Luz+Desg)', value: r.lot.machine, color: '#60A5FA' },
    { label: `Riesgo Fallos (${state.failureRatePct}%)`, value: r.lot.failureBuffer, color: '#F87171' },
    { label: 'Mano de Obra + CAD', value: r.lot.labor + r.lot.cad, color: '#A78BFA' },
    { label: 'Fijos Taller (OPEX)', value: r.lot.overhead, color: '#64748B' },
    { label: 'Herrajes / Envío', value: r.lot.extras + r.lot.shipping, color: '#38BDF8' },
    { label: 'Comisión Canal', value: r.lot.platformFee, color: '#FB923C' },
    { label: 'Utilidad Neta', value: Math.max(0, r.lot.netProfit), color: '#F59E0B' }
  ];

  const denom = Math.max(0.01, r.lot.cashPrice);
  renderDonutChart(segments, denom);

  $('costLedger').innerHTML = segments
    .filter((s) => s.value > 0 || s.label === 'Utilidad Neta' || s.label === 'Material + AMS')
    .map((s) => {
      const pct = ((s.value / denom) * 100).toFixed(0);
      return `
        <div class="ledger-row">
          <span class="ledger-name"><span class="swatch" style="background:${s.color};"></span>${escapeHtml(s.label)}</span>
          <span class="ledger-val tnum">${fmtUsd(s.value)}<span class="ledger-pct">(${pct}%)</span></span>
        </div>
      `;
    })
    .join('');

  // Batch Tiers Matrix
  const tiers = calculateBatchTiers(state);
  $('batchMatrixRows').innerHTML = tiers.map((t) => `
    <tr class="${t.qty === r.quantity ? 'active-tier' : ''}" data-apply-qty="${t.qty}">
      <td>${t.qty} uds</td>
      <td>${t.discountPct}%</td>
      <td>${fmtUsd(t.unitCash)}</td>
      <td>${fmtUsd(t.totalCash)}</td>
      <td>${fmtVes(t.totalVes)}</td>
    </tr>
  `).join('');

  updateSolver();

  // Mobile Dock
  $('dockCash').textContent = `${fmtUsd(r.lot.cashPrice)} Cash`;
  $('dockVes').textContent = state.dualCurrencyEnabled
    ? `BCV: ${fmtVes(r.lot.vesPrice)}`
    : `Base: ${fmtVes(r.lot.cashPrice * r.rates.bcvRate)}`;

  // Syntra Supply Banner
  const fil = getFilamentById(state.filamentId);
  const rollos = Math.max(1, Math.ceil(r.lot.spoolsRequired));
  $('supplyTitle').textContent = `Material: ${r.lot.totalGrams.toFixed(0)}g (${r.lot.spoolsRequired.toFixed(2)} bobinas ${fil.shortName})`;
  $('supplyDesc').textContent = `En Syntra Supply Lechería: ${fmtUsd(fil.priceCash)} Cash / ${fmtUsd(fil.priceBcv)} BCV.`;
  const supplyMsg = `¡Hola Syntra! Necesito ${rollos} bobina(s) de ${fil.name} en Lechería para "${state.partName}".`;
  $('supplyWaLink').href = `https://wa.me/${SYNTRA_CONTACT.whatsapp}?text=${encodeURIComponent(supplyMsg)}`;

  saveState();
}

function updateSolver() {
  const rawOffer = $('targetOfferInput').value;
  if (!rawOffer || Number(rawOffer) <= 0 || !lastResult) {
    $('solverProfitText').textContent = '--';
    $('solverStatusBadge').textContent = '--';
    $('solverStatusBadge').className = 'solver-badge profitable';
    return;
  }
  const evalRes = evaluateTargetPrice(lastResult, Number(rawOffer));
  const labelMap = { profitable: 'RENTABLE', tight: 'AJUSTADO', loss: 'PÉRDIDA' };
  $('solverProfitText').textContent = `${fmtUsd(evalRes.netProfit)} (${evalRes.realMarginPct.toFixed(1)}% • ${fmtUsd(evalRes.profitPerHour)}/h)`;
  $('solverStatusBadge').textContent = labelMap[evalRes.status];
  $('solverStatusBadge').className = `solver-badge ${evalRes.status}`;
}

/* ==========================================================================
   TASAS EN VIVO BCV Y BINANCE P2P
   ========================================================================== */
async function syncLiveRates(forceRefresh = false) {
  const statusEl = $('rateStatusText');
  try {
    if (!forceRefresh) {
      const cachedRaw = localStorage.getItem(STORAGE_FX_CACHE_KEY);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (cached && Date.now() - cached.ts < FX_CACHE_TTL_MS && cached.bcv > 0 && cached.p2p > 0) {
          state.bcvRate = cached.bcv;
          state.p2pRate = cached.p2p;
          $('calc-bcv').value = cached.bcv;
          $('calc-p2p').value = cached.p2p;
          statusEl.textContent = 'Sincronizado (Caché)';
          renderAll();
          return;
        }
      }
    }
  } catch {
    // Continuar
  }

  statusEl.textContent = 'Sincronizando...';
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 4000);

  try {
    const [resOficial, resParalelo] = await Promise.all([
      fetch('https://ve.dolarapi.com/v1/dolares/oficial', { signal: controller.signal }),
      fetch('https://ve.dolarapi.com/v1/dolares/paralelo', { signal: controller.signal })
    ]);
    clearTimeout(timeoutId);

    let updated = false;
    if (resOficial.ok) {
      const d1 = await resOficial.json();
      const bcv = Number(d1.promedio || d1.venta || d1.compra);
      if (bcv > 0) {
        state.bcvRate = Math.round(bcv * 100) / 100;
        $('calc-bcv').value = state.bcvRate;
        updated = true;
      }
    }
    if (resParalelo.ok) {
      const d2 = await resParalelo.json();
      const p2p = Number(d2.promedio || d2.venta || d2.compra);
      if (p2p > 0) {
        state.p2pRate = Math.round(p2p * 100) / 100;
        $('calc-p2p').value = state.p2pRate;
        updated = true;
      }
    }

    if (updated) {
      try {
        localStorage.setItem(STORAGE_FX_CACHE_KEY, JSON.stringify({
          bcv: state.bcvRate,
          p2p: state.p2pRate,
          ts: Date.now()
        }));
      } catch {
        // Ignorar
      }
      statusEl.textContent = 'En vivo (DolarApi)';
      renderAll();
      return;
    }
  } catch {
    clearTimeout(timeoutId);
  }

  statusEl.textContent = 'Modo offline (editable)';
  renderAll();
}

/* ==========================================================================
   PROYECTO MULTI-PIEZA & HISTORIAL
   ========================================================================== */
function renderCart() {
  $('headerCartCount').textContent = String(projectCart.length);
  $('cartItemCountTitle').textContent = String(projectCart.length);

  const section = $('projectCartSection');
  if (projectCart.length === 0) {
    section.style.display = 'none';
    return;
  }

  section.style.display = 'block';
  let sumCash = 0, sumBcvUsd = 0, sumVes = 0;

  $('cartItemsList').innerHTML = projectCart.map((item, idx) => {
    sumCash += item.totalCash;
    sumBcvUsd += item.totalBcvUsd;
    sumVes += item.totalVes;
    return `
      <div class="cart-item-row">
        <div>
          <div class="cart-item-title">${escapeHtml(item.partName)} (&times;${item.quantity})</div>
          <div class="cart-item-meta">${escapeHtml(item.materialName)} &bull; ${item.totalGrams.toFixed(0)}g &bull; ${fmtUsd(item.totalCash)} / ${fmtVes(item.totalVes)}</div>
        </div>
        <button type="button" class="icon-btn" data-remove-cart="${idx}">✕</button>
      </div>
    `;
  }).join('');

  $('cartTotalCash').textContent = fmtUsd(sumCash);
  $('cartTotalVes').textContent = `${fmtVes(sumVes)} (${fmtUsd(sumBcvUsd)} BCV)`;
}

function addCurrentPieceToCart() {
  if (!lastResult) return;
  const fil = getFilamentById(state.filamentId);
  projectCart.push({
    id: Date.now(),
    partName: state.partName.trim() || 'Pieza 3D Personalizada',
    quantity: lastResult.quantity,
    materialName: fil.shortName,
    totalGrams: lastResult.lot.totalGrams,
    totalHours: lastResult.lot.totalPrintHours,
    totalCash: lastResult.lot.cashPrice,
    unitCash: lastResult.unit.cashPrice,
    totalBcvUsd: lastResult.lot.bcvUsdPrice,
    totalVes: lastResult.lot.vesPrice,
    totalBaseCost: lastResult.lot.totalBaseCost,
    netProfit: lastResult.lot.netProfit
  });
  saveJsonArray(STORAGE_CART_KEY, projectCart);
  renderCart();
}

function renderHistory() {
  $('historyCount').textContent = String(quoteHistory.length);
  $('settingsHistoryCount').textContent = String(quoteHistory.length);
  const container = $('historyListContainer');
  if (quoteHistory.length === 0) {
    container.innerHTML = '<p style="color:var(--titanium-grey); font-size:13px;">Aún no has guardado cotizaciones.</p>';
    return;
  }

  container.innerHTML = quoteHistory.map((h, idx) => `
    <div class="history-entry">
      <div>
        <div class="cart-item-title">${escapeHtml(h.partName)} (&times;${h.quantity})</div>
        <div class="cart-item-meta">${escapeHtml(h.dateLabel)} &bull; ${fmtUsd(h.totalCash)} Cash / ${fmtVes(h.totalVes)}</div>
      </div>
      <div style="display:flex; gap:6px;">
        <button type="button" class="icon-btn" data-load-history="${idx}">Cargar</button>
        <button type="button" class="icon-btn" data-del-history="${idx}">🗑️</button>
      </div>
    </div>
  `).join('');
}

function saveCurrentToHistory() {
  if (!lastResult) return;
  const entry = {
    id: Date.now(),
    partName: state.partName.trim() || 'Pieza 3D',
    quantity: lastResult.quantity,
    totalCash: lastResult.lot.cashPrice,
    totalVes: lastResult.lot.vesPrice,
    dateLabel: new Date().toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' }),
    snapshot: { ...state }
  };
  quoteHistory.unshift(entry);
  if (quoteHistory.length > 25) quoteHistory = quoteHistory.slice(0, 25);
  saveJsonArray(STORAGE_HISTORY_KEY, quoteHistory);
  renderHistory();
}

/* ==========================================================================
   WHATSAPP & PDF EJECUTIVO
   ========================================================================== */
function buildWhatsAppText() {
  const client = $('clientNameInput').value.trim();
  const workshop = $('workshopNameInput').value.trim() || SYNTRA_CONTACT.brandName;
  const waPhone = state.workshopWa.trim() || SYNTRA_CONTACT.whatsappDisplay;
  const greeting = client ? `Hola *${client}*,` : '¡Hola!';

  if (waMode === 'cart' && projectCart.length > 0) {
    let totalCash = 0, totalBcvUsd = 0, totalVes = 0;
    const lines = projectCart.map((item, i) => {
      totalCash += item.totalCash;
      totalBcvUsd += item.totalBcvUsd;
      totalVes += item.totalVes;
      return `${i + 1}. *${item.partName}* (${item.quantity} ud${item.quantity > 1 ? 's' : ''} • ${item.materialName}): *${fmtUsd(item.totalCash)}*`;
    });
    const savings = Math.max(0, totalBcvUsd - totalCash);
    return [
      `${greeting} te comparto el presupuesto de manufactura 3D de *${workshop}*:`,
      '',
      ...lines,
      '',
      `⚡ *OPCIÓN PREFERENCIAL DIVISA LIMPIA (Binance Pay USDT / Efectivo $ / Zelle):*`,
      `✅ Total a Pagar: *${fmtUsd(totalCash)} USD*${savings > 0.1 ? ` _(Ahorras ${fmtUsd(savings)} frente a Lista BCV)_` : ''}`,
      '',
      `🇻🇪 *OPCIÓN BOLÍVARES (Tasa Oficial BCV ${state.bcvRate.toFixed(2)} Bs):*`,
      `• Pago Móvil / Transferencia: *${fmtVes(totalVes)}* (${fmtUsd(totalBcvUsd)} BCV)`,
      '',
      `📍 *Contacto y Retiro:* ${waPhone} | ${SYNTRA_CONTACT.location}`,
      `⏳ Validez de cotización: 48 horas.`
    ].join('\n');
  }

  const r = lastResult;
  const fil = getFilamentById(state.filamentId);
  const pr = getPrinterById(state.printerId);
  const savings = r.lot.cashSavingsUsd;

  return [
    `${greeting} aquí tienes tu cotización de manufactura 3D en *${workshop}*:`,
    '',
    `🧩 *Proyecto:* ${state.partName || 'Pieza 3D'}`,
    `📦 *Cantidad:* ${r.quantity} unidad${r.quantity > 1 ? 'es' : ''}`,
    `🧵 *Material:* ${fil.shortName} (${r.lot.totalGrams.toFixed(0)}g totales)`,
    `🖨️ *Equipo:* ${pr.name}`,
    '',
    `⚡ *OPCIÓN PREFERENCIAL DIVISA LIMPIA (Binance Pay USDT / Efectivo $ / Zelle):*`,
    `✅ Total: *${fmtUsd(r.lot.cashPrice)} USD*${r.quantity > 1 ? ` (${fmtUsd(r.unit.cashPrice)} c/u)` : ''}${savings > 0.1 && state.dualCurrencyEnabled ? `\n🔥 _Ahorras ${fmtUsd(savings)} (${r.rates.cashSavingsPct.toFixed(1)}%) frente a Lista BCV_` : ''}`,
    '',
    state.dualCurrencyEnabled
      ? `🇻🇪 *OPCIÓN BOLÍVARES (Tasa Oficial BCV ${r.rates.bcvRate.toFixed(2)} Bs):*\n• Pago Móvil / Transferencia: *${fmtVes(r.lot.vesPrice)}* (${fmtUsd(r.lot.bcvUsdPrice)} BCV)`
      : `🇻🇪 *Equivalente BCV (${r.rates.bcvRate.toFixed(2)} Bs):* ${fmtVes(r.lot.cashPrice * r.rates.bcvRate)}`,
    '',
    `📍 *Atención / Pedidos:* ${waPhone} (https://wa.me/${SYNTRA_CONTACT.whatsapp})`,
    `⏳ Validez: 48 horas.`
  ].join('\n');
}

function openWaModal(mode = 'single') {
  waMode = mode;
  const text = buildWhatsAppText();
  $('waPreviewText').value = text;
  const digits = (state.workshopWa || SYNTRA_CONTACT.whatsapp).replace(/\D/g, '') || SYNTRA_CONTACT.whatsapp;
  $('btnSendWaLink').href = `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
  $('waModal').classList.add('open');
}

function buildPrintableQuote(mode = 'single') {
  const sheet = $('print-quote-sheet');
  const workshop = state.workshopName || SYNTRA_CONTACT.brandName;
  const waPhone = state.workshopWa || SYNTRA_CONTACT.whatsappDisplay;
  const client = $('clientNameInput').value.trim() || 'Cliente Particular / Empresa';
  const quoteNum = 'SYN-' + String(Date.now()).slice(-6);
  const today = new Date().toLocaleDateString('es-VE', { dateStyle: 'medium' });

  const items = mode === 'cart' && projectCart.length > 0
    ? projectCart
    : [{
        partName: state.partName || 'Pieza 3D Personalizada',
        quantity: lastResult.quantity,
        materialName: getFilamentById(state.filamentId).shortName,
        totalGrams: lastResult.lot.totalGrams,
        unitCash: lastResult.unit.cashPrice,
        totalCash: lastResult.lot.cashPrice,
        totalBcvUsd: lastResult.lot.bcvUsdPrice,
        totalVes: lastResult.lot.vesPrice,
        totalBaseCost: lastResult.lot.totalBaseCost,
        netProfit: lastResult.lot.netProfit
      }];

  let sumCash = 0, sumBcvUsd = 0, sumVes = 0, sumCost = 0, sumProfit = 0;
  const rowsHtml = items.map((it, idx) => {
    sumCash += it.totalCash;
    sumBcvUsd += it.totalBcvUsd;
    sumVes += it.totalVes;
    sumCost += it.totalBaseCost;
    sumProfit += it.netProfit;
    return `
      <tr>
        <td>${idx + 1}</td>
        <td><strong>${escapeHtml(it.partName)}</strong></td>
        <td>${escapeHtml(it.materialName)} (${it.totalGrams.toFixed(0)}g)</td>
        <td>${it.quantity}</td>
        <td>${fmtUsd(it.unitCash)}</td>
        <td><strong>${fmtUsd(it.totalCash)}</strong></td>
      </tr>
    `;
  }).join('');

  const internalAddendum = state.printShowInternalCosts
    ? `
      <div style="margin-top:16px; padding:10px 12px; border:1px dashed #6B7280; border-radius:6px; font-size:11.5px; background:#F9FAFB;">
        <strong>Uso Interno Taller:</strong>
        Costo Base Real: <strong>${fmtUsd(sumCost)}</strong> &bull;
        Utilidad Neta: <strong>${fmtUsd(sumProfit)}</strong> &bull;
        Margen Real: <strong>${sumCash > 0 ? ((sumProfit / sumCash) * 100).toFixed(1) : '0.0'}%</strong>
      </div>
    `
    : '';

  sheet.innerHTML = `
    <div class="pq-header">
      <div class="pq-brand">
        <img src="assets/syntra-logo.png" alt="Syntra Logo">
        <div>
          <h1 style="font-size:20px; font-weight:900; margin:0;">${escapeHtml(workshop)}</h1>
          <div style="font-size:12px; color:#4B5563;">Manufactura Aditiva 3D &amp; Ingeniería de Prototipos</div>
          <div style="font-size:11px; color:#4B5563;">${escapeHtml(SYNTRA_CONTACT.location)} &bull; WhatsApp: ${escapeHtml(waPhone)}</div>
        </div>
      </div>
      <div class="pq-meta">
        <div><strong>PRESUPUESTO #${quoteNum}</strong></div>
        <div>Fecha: ${today}</div>
        <div>Cliente: ${escapeHtml(client)}</div>
        <div>Validez: 48 horas</div>
      </div>
    </div>

    <table class="pq-table">
      <thead>
        <tr>
          <th>#</th>
          <th>Descripción de Pieza</th>
          <th>Material / Peso</th>
          <th>Cant.</th>
          <th>Unit. Divisa</th>
          <th>Subtotal Divisa</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="pq-totals-grid">
      <div class="pq-pay-box highlight">
        <div style="font-size:11px; font-weight:800; color:#B45309; text-transform:uppercase;">Opción Preferencial — Divisa Limpia</div>
        <div style="font-size:22px; font-weight:900; margin:4px 0;">${fmtUsd(sumCash)} USD</div>
        <div style="font-size:11.5px; color:#374151;">Binance Pay (USDT) &bull; Efectivo $ &bull; Zelle</div>
      </div>
      <div class="pq-pay-box">
        <div style="font-size:11px; font-weight:800; color:#374151; text-transform:uppercase;">Lista Oficial BCV (Tasa ${state.bcvRate.toFixed(2)} Bs)</div>
        <div style="font-size:20px; font-weight:900; margin:4px 0;">${fmtVes(sumVes)}</div>
        <div style="font-size:11.5px; color:#374151;">Equivalente Lista: ${fmtUsd(sumBcvUsd)} USD &bull; Pago Móvil / Transferencia</div>
      </div>
    </div>

    ${internalAddendum}

    <div class="pq-footer">
      <strong>Condiciones Comerciales:</strong> Inicio de producción contra abono del 50% (100% en pedidos menores a $20 USD).
      Entrega inmediata en Lechería o envíos nacionales vía MRW / Tealca / Zoom. Línea oficial: ${SYNTRA_CONTACT.whatsappDisplay}.
    </div>
  `;

  window.print();
}

/* ==========================================================================
   MANEJO DE ARCHIVOS (.GCODE / .3MF / .STL)
   ========================================================================== */
async function handleModelFile(file) {
  if (!file) return;
  const banner = $('parsedBanner');
  banner.classList.remove('error');
  banner.style.display = 'block';
  banner.textContent = `Analizando ${file.name}...`;

  try {
    const fil = getFilamentById(state.filamentId);
    const infillPct = num($('stlInfill').value, 20);
    const res = await analyzeModelFile(file, { density: fil.density, infillPct });

    const cleanName = file.name.replace(/\.(gcode|gco|g|3mf|stl)$/i, '').replace(/[_-]+/g, ' ');
    if (cleanName) {
      state.partName = cleanName;
      $('partName').value = cleanName;
    }

    if (res.grams > 0) {
      state.modelGrams = Math.round(res.grams * 10) / 10;
      $('modelGrams').value = state.modelGrams;
    }
    if (res.hours > 0 || res.minutes > 0) {
      state.hours = res.hours;
      state.minutes = res.minutes;
      $('hours').value = state.hours;
      $('minutes').value = state.minutes;
    }

    if (res.toolChanges > 0) {
      state.amsEnabled = true;
      state.amsSwaps = res.toolChanges;
      $('amsEnabled').checked = true;
      $('amsSwaps').value = res.toolChanges;
      $('accAms').classList.add('open');
    }

    if (res.materialType) {
      const matUpper = res.materialType.toUpperCase();
      if (matUpper.includes('PETG-CF') || matUpper.includes('PLA-CF')) state.filamentId = 'cf_pro';
      else if (matUpper.includes('PETG')) state.filamentId = 'petg_basic';
      else if (matUpper.includes('TPU')) state.filamentId = 'tpu_95a';
      else if (matUpper.includes('ASA')) state.filamentId = 'asa_uv';
      else if (matUpper.includes('SILK')) state.filamentId = 'pla_silk_solid';
      else if (matUpper.includes('PLA+')) state.filamentId = 'pla_plus';
      else if (matUpper.includes('PLA')) state.filamentId = 'pla_basic';
      applyFilamentPreset(state.filamentId);
    }

    const extraInfo = res.isEstimate
      ? `Volumen ${res.volumeCm3} cm³ (${infillPct}% infill)`
      : `${res.slicer}${res.layers ? ` • ${res.layers} capas` : ''}`;

    banner.textContent = `✓ ${res.format}: ${state.modelGrams}g • ${state.hours}h ${state.minutes}m (${extraInfo})`;
    renderAll();
  } catch (err) {
    banner.classList.add('error');
    banner.textContent = `⚠️ ${err.message || 'No se pudo leer el archivo.'}`;
  }
}

/* ==========================================================================
   HELPERS DE PRESETS Y EVENTOS
   ========================================================================== */
function applyPieceType(pieceTypeId) {
  const pt = getPieceTypeById(pieceTypeId);
  state.pieceTypeId = pt.id;
  state.failureRatePct = pt.failureDefault;
  state.setupMinutes = pt.setupMinutes;
  state.postProcessMinutes = pt.postProcessMinutes;
  const rec = recommendMargin(state);
  state.pricingMode = 'margin';
  state.targetMarginPct = rec.recommendedPct;
  syncDomFromState();
  renderAll();
}

function applyFilamentPreset(id) {
  const fil = getFilamentById(id);
  state.filamentId = fil.id;
  if (fil.id !== 'custom') {
    state.spoolPrice = state.useCashSpoolBasis ? fil.priceCash : fil.priceBcv;
    state.spoolWeight = fil.spoolWeight;
    state.failureRatePct = fil.failureDefault;
  }
  syncDomFromState();
}

function applyPrinterPreset(id) {
  const pr = getPrinterById(id);
  state.printerId = pr.id;
  if (pr.id !== 'custom') {
    state.printerPrice = pr.purchasePrice;
    state.printerLifespanHours = pr.lifespanHours;
    state.powerWatts = pr.powerWatts;
    state.spareCostPerHour = pr.sparePerHour;
  }
  syncDomFromState();
}

function applyWorkshopProfile(profileKey) {
  const prof = WORKSHOP_PROFILES[profileKey];
  if (!prof) return;
  state.workshopProfile = prof.id;
  state.includeOverhead = prof.includeOverhead;
  state.opexRecoveryMode = prof.opexRecoveryMode || 'recovery';
  state.rentCost = prof.rentCost;
  state.payrollCost = prof.payrollCost;
  state.adsCost = prof.adsCost;
  state.utilitiesCost = prof.utilitiesCost;
  state.printerCount = prof.printerCount;
  state.monthlyHoursPerPrinter = prof.monthlyHoursPerPrinter;
  state.laborHourlyRate = prof.laborHourlyRate;
  state.kwhRate = prof.kwhRate;
  syncDomFromState();
  renderAll();
}

function addTimeMinutes(delta) {
  const totalMins = Math.max(0, (num(state.hours, 0) * 60) + num(state.minutes, 0) + delta);
  state.hours = Math.floor(totalMins / 60);
  state.minutes = totalMins % 60;
  $('hours').value = state.hours;
  $('minutes').value = state.minutes;
  renderAll();
}

function bindEvents() {
  for (const key of NUMERIC_INPUT_KEYS) {
    const el = $(key);
    if (!el) continue;
    el.addEventListener('input', () => {
      if (el.value === '') return;
      let val = Number(el.value);
      if (!Number.isFinite(val)) return;
      if (key === 'minutes' && val >= 60) {
        state.hours = num(state.hours, 0) + Math.floor(val / 60);
        val = val % 60;
        $('hours').value = state.hours;
        el.value = val;
      }
      state[key] = val;
      if (key === 'targetMarginPct') $('marginSlider').value = val;
      if (key === 'targetMarkup') $('markupSlider').value = val;
      if (key === 'spoolPrice') {
        state.filamentId = 'custom';
        $('filamentPreset').value = 'custom';
      }
      if (['printerPrice', 'printerLifespanHours', 'powerWatts', 'spareCostPerHour'].includes(key)) {
        state.printerId = 'custom';
        $('printerPreset').value = 'custom';
      }
      syncDomHighlightStates();
      renderAll();
    });
  }

  $('partName').addEventListener('input', (e) => {
    state.partName = e.target.value;
    saveState();
  });

  // Piece type tiles
  $('pieceTypeGrid').addEventListener('click', (e) => {
    const tile = e.target.closest('[data-piece-type]');
    if (!tile) return;
    applyPieceType(tile.dataset.pieceType);
  });

  // Apply recommended margin 1-tap
  $('btnApplyRecommended').addEventListener('click', () => {
    if (!lastRecommendation) return;
    state.pricingMode = 'margin';
    state.targetMarginPct = lastRecommendation.recommendedPct;
    syncDomFromState();
    renderAll();
  });

  // Toggle margin / markup mode
  $('btnTogglePricingMode').addEventListener('click', () => {
    state.pricingMode = state.pricingMode === 'margin' ? 'markup' : 'margin';
    syncDomFromState();
    renderAll();
  });

  // Quick tier buttons (Económico / Ideal / Premium)
  document.querySelectorAll('.margin-tier-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = Number(btn.dataset.margin);
      if (!Number.isFinite(m)) return;
      state.pricingMode = 'margin';
      state.targetMarginPct = m;
      $('targetMarginPct').value = m;
      $('marginSlider').value = m;
      renderAll();
    });
  });

  // Accordions
  document.querySelectorAll('[data-acc]').forEach((hdr) => {
    hdr.addEventListener('click', () => {
      $(hdr.dataset.acc).classList.toggle('open');
    });
  });

  // Mobile FX Drawer toggle
  $('btnToggleFxDrawer').addEventListener('click', () => {
    $('fxBarDrawer').classList.toggle('open');
  });

  // BCV & P2P rates
  $('calc-bcv').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (v > 0) {
      state.bcvRate = v;
      $('rateStatusText').textContent = 'Editado manual';
      renderAll();
    }
  });
  $('calc-p2p').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (v > 0) {
      state.p2pRate = v;
      $('rateStatusText').textContent = 'Editado manual';
      renderAll();
    }
  });
  $('btnRefreshRates').addEventListener('click', () => syncLiveRates(true));
  $('btnSettingsSyncFx').addEventListener('click', () => syncLiveRates(true));
  $('dualCurrencyEnabled').addEventListener('change', (e) => {
    state.dualCurrencyEnabled = e.target.checked;
    renderAll();
  });

  // Selects & Toggles
  $('filamentPreset').addEventListener('change', (e) => {
    applyFilamentPreset(e.target.value);
    renderAll();
  });
  $('useCashSpoolBasis').addEventListener('change', (e) => {
    state.useCashSpoolBasis = e.target.checked;
    applyFilamentPreset(state.filamentId);
    renderAll();
  });
  $('printerPreset').addEventListener('change', (e) => {
    applyPrinterPreset(e.target.value);
    renderAll();
  });
  $('amsEnabled').addEventListener('change', (e) => {
    state.amsEnabled = e.target.checked;
    renderAll();
  });
  $('includeOverhead').addEventListener('change', (e) => {
    state.includeOverhead = e.target.checked;
    renderAll();
  });
  $('opexRecoveryMode').addEventListener('change', (e) => {
    state.opexRecoveryMode = e.target.value === 'markup' ? 'markup' : 'recovery';
    renderAll();
  });
  $('autoVolumeDiscount').addEventListener('change', (e) => {
    state.autoVolumeDiscount = e.target.checked;
    syncDomFromState();
    renderAll();
  });
  $('rushSurchargePct').addEventListener('change', (e) => {
    state.rushSurchargePct = Number(e.target.value) || 0;
    renderAll();
  });

  // Workshop profiles
  document.querySelectorAll('.ws-btn').forEach((btn) => {
    btn.addEventListener('click', () => applyWorkshopProfile(btn.dataset.profile));
  });

  // Sliders
  $('marginSlider').addEventListener('input', (e) => {
    state.targetMarginPct = Number(e.target.value);
    $('targetMarginPct').value = state.targetMarginPct;
    renderAll();
  });
  $('markupSlider').addEventListener('input', (e) => {
    state.targetMarkup = Number(e.target.value);
    $('targetMarkup').value = state.targetMarkup;
    renderAll();
  });

  // Quick chips
  document.querySelectorAll('[data-add-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.addTarget;
      const delta = Number(btn.dataset.addVal) || 0;
      state[target] = Math.max(0, num(state[target], 0) + delta);
      $(target).value = state[target];
      renderAll();
    });
  });
  document.querySelectorAll('[data-add-min]').forEach((btn) => {
    btn.addEventListener('click', () => addTimeMinutes(Number(btn.dataset.addMin) || 0));
  });
  document.querySelectorAll('[data-set-qty]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.quantity = Number(btn.dataset.setQty) || 1;
      $('quantity').value = state.quantity;
      syncDomHighlightStates();
      renderAll();
    });
  });
  document.querySelectorAll('.failure-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.failureRatePct = Number(btn.dataset.failure);
      $('failureRatePct').value = state.failureRatePct;
      syncDomHighlightStates();
      renderAll();
    });
  });
  document.querySelectorAll('.fee-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.platformFeePct = Number(btn.dataset.fee);
      $('platformFeePct').value = state.platformFeePct;
      syncDomHighlightStates();
      renderAll();
    });
  });

  // Batch matrix click
  $('batchMatrixRows').addEventListener('click', (e) => {
    const tr = e.target.closest('[data-apply-qty]');
    if (!tr) return;
    state.quantity = Number(tr.dataset.applyQty) || 1;
    $('quantity').value = state.quantity;
    syncDomHighlightStates();
    renderAll();
  });

  // Target solver
  $('targetOfferInput').addEventListener('input', updateSolver);

  // Dropzone events (supports dropping anywhere on coreDropCard or clicking fileBar)
  const dz = $('dropzone');
  const coreCard = $('coreDropCard');
  const fileInput = $('modelFileInput');
  dz.addEventListener('click', () => fileInput.click());
  $('btnSelectFile').addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput.click();
  });
  fileInput.addEventListener('change', (e) => {
    if (e.target.files?.[0]) handleModelFile(e.target.files[0]);
    e.target.value = '';
  });
  coreCard.addEventListener('dragover', (e) => {
    e.preventDefault();
    coreCard.classList.add('drag-over');
  });
  coreCard.addEventListener('dragleave', () => coreCard.classList.remove('drag-over'));
  coreCard.addEventListener('drop', (e) => {
    e.preventDefault();
    coreCard.classList.remove('drag-over');
    if (e.dataTransfer?.files?.[0]) handleModelFile(e.dataTransfer.files[0]);
  });

  // Primary Action Buttons
  $('btnAddToCart').addEventListener('click', addCurrentPieceToCart);
  $('btnOpenWaModal').addEventListener('click', () => openWaModal('single'));
  $('btnPrintPdf').addEventListener('click', () => buildPrintableQuote('single'));
  $('btnSaveHistory').addEventListener('click', () => {
    saveCurrentToHistory();
    $('btnSaveHistory').textContent = '✓ Guardado';
    setTimeout(() => { $('btnSaveHistory').textContent = '💾 Guardar'; }, 1400);
  });
  $('btnResetPiece').addEventListener('click', () => {
    state.modelGrams = 0;
    state.hours = 0;
    state.minutes = 0;
    state.cadHours = 0;
    state.hardwareCostUnit = 0;
    state.packagingCostUnit = 0;
    state.shippingCostLot = 0;
    state.amsEnabled = false;
    $('parsedBanner').style.display = 'none';
    syncDomFromState();
    renderAll();
  });

  // Cart
  $('btnScrollCart').addEventListener('click', () => {
    const target = projectCart.length > 0 ? $('projectCartSection') : $('dashboardAnchor');
    target.scrollIntoView({ behavior: 'smooth' });
  });
  $('cartItemsList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-cart]');
    if (!btn) return;
    projectCart.splice(Number(btn.dataset.removeCart), 1);
    saveJsonArray(STORAGE_CART_KEY, projectCart);
    renderCart();
  });
  $('btnClearCart').addEventListener('click', () => {
    projectCart = [];
    saveJsonArray(STORAGE_CART_KEY, projectCart);
    renderCart();
  });
  $('btnCartWa').addEventListener('click', () => openWaModal('cart'));
  $('btnCartPdf').addEventListener('click', () => buildPrintableQuote('cart'));

  // Mobile dock
  $('dockBtnResumen').addEventListener('click', () => {
    $('dashboardAnchor').scrollIntoView({ behavior: 'smooth' });
  });
  $('dockBtnWa').addEventListener('click', () => openWaModal('single'));

  // Modals
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => $(btn.dataset.closeModal).classList.remove('open'));
  });
  document.querySelectorAll('.modal-backdrop').forEach((bg) => {
    bg.addEventListener('click', (e) => {
      if (e.target === bg) bg.classList.remove('open');
    });
  });

  $('clientNameInput').addEventListener('input', () => {
    if ($('waModal').classList.contains('open')) openWaModal(waMode);
  });
  $('workshopNameInput').addEventListener('input', (e) => {
    state.workshopName = e.target.value;
    saveState();
    if ($('waModal').classList.contains('open')) openWaModal(waMode);
  });
  $('btnCopyWa').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('waPreviewText').value);
      $('btnCopyWa').textContent = '✓ Copiado';
      setTimeout(() => { $('btnCopyWa').textContent = '📋 Copiar Texto'; }, 1500);
    } catch {
      $('waPreviewText').select();
      document.execCommand('copy');
    }
  });

  // History & Settings triggers
  const openHistoryFn = () => {
    renderHistory();
    $('settingsModal').classList.remove('open');
    $('historyModal').classList.add('open');
  };
  $('btnOpenHistory').addEventListener('click', openHistoryFn);
  $('btnSettingsOpenHistory').addEventListener('click', openHistoryFn);
  $('btnOpenSettings').addEventListener('click', () => $('settingsModal').classList.add('open'));
  $('btnHeaderSettings').addEventListener('click', () => $('settingsModal').classList.add('open'));

  $('historyListContainer').addEventListener('click', (e) => {
    const loadBtn = e.target.closest('[data-load-history]');
    const delBtn = e.target.closest('[data-del-history]');
    if (loadBtn) {
      const item = quoteHistory[Number(loadBtn.dataset.loadHistory)];
      if (item?.snapshot) {
        state = { ...DEFAULT_STATE, ...item.snapshot };
        syncDomFromState();
        renderAll();
        $('historyModal').classList.remove('open');
      }
    } else if (delBtn) {
      quoteHistory.splice(Number(delBtn.dataset.delHistory), 1);
      saveJsonArray(STORAGE_HISTORY_KEY, quoteHistory);
      renderHistory();
    }
  });

  $('workshopWaInput').addEventListener('input', (e) => {
    state.workshopWa = e.target.value;
    saveState();
  });
  $('printShowInternalCosts').addEventListener('change', (e) => {
    state.printShowInternalCosts = e.target.checked;
    saveState();
  });
  $('btnExportConfig').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `syntra-calc-config-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });
  $('importConfigInput').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      state = { ...DEFAULT_STATE, ...parsed };
      syncDomFromState();
      renderAll();
      $('settingsModal').classList.remove('open');
    } catch {
      alert('El archivo JSON no es válido.');
    }
    e.target.value = '';
  });
  $('btnHardReset').addEventListener('click', () => {
    state = { ...DEFAULT_STATE };
    syncDomFromState();
    renderAll();
    $('settingsModal').classList.remove('open');
  });
}

// BOOTSTRAP
populateUiTemplates();
syncDomFromState();
bindEvents();
renderCart();
renderHistory();
renderAll();
syncLiveRates(false);
