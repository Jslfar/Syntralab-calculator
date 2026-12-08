/**
 * SYNTRA CALC PRO — Analizador Client-Side de .GCODE, .3MF y .STL
 * Procesamiento 100% local en el navegador (cero subida a servidores).
 */

/**
 * Convierte cadenas de duración ("1d 8h 29m 45s", "2h 49m 42s", "56506") a { hours, minutes, totalSeconds }.
 */
export function parseDurationString(raw) {
  if (!raw) return { hours: 0, minutes: 0, totalSeconds: 0 };
  const text = String(raw).trim();

  // Caso numérico puro (segundos de Cura o XML prediction)
  if (/^\d+(\.\d+)?$/.test(text)) {
    const totalSeconds = Math.round(Number(text));
    const totalMinutes = Math.round(totalSeconds / 60);
    return {
      hours: Math.floor(totalMinutes / 60),
      minutes: totalMinutes % 60,
      totalSeconds
    };
  }

  let totalSeconds = 0;
  const dMatch = text.match(/(\d+)\s*d/i);
  const hMatch = text.match(/(\d+)\s*h/i);
  const mMatch = text.match(/(\d+)\s*m/i);
  const sMatch = text.match(/(\d+)\s*s/i);

  if (dMatch) totalSeconds += Number(dMatch[1]) * 86400;
  if (hMatch) totalSeconds += Number(hMatch[1]) * 3600;
  if (mMatch) totalSeconds += Number(mMatch[1]) * 60;
  if (sMatch) totalSeconds += Number(sMatch[1]);

  const totalMinutes = Math.round(totalSeconds / 60);
  return {
    hours: Math.floor(totalMinutes / 60),
    minutes: totalMinutes % 60,
    totalSeconds
  };
}

/**
 * Suma una lista de números separados por coma o punto y coma (ej. "12.4, 3.8").
 */
function sumDelimitedNumbers(str) {
  if (!str) return 0;
  const parts = String(str).split(/[,;]/).map((s) => parseFloat(s.trim())).filter((n) => Number.isFinite(n) && n > 0);
  return parts.reduce((acc, v) => acc + v, 0);
}

/**
 * Extrae metadatos de archivos .gcode generados por Bambu Studio, OrcaSlicer, PrusaSlicer o Cura.
 */
export function parseGcodeText(text, fallbackDensity = 1.24) {
  const safeText = typeof text === 'string' ? text : '';
  // Inspeccionamos cabecera y pie de archivo para máximo rendimiento en archivos grandes
  const head = safeText.slice(0, 65000);
  const tail = safeText.length > 65000 ? safeText.slice(-65000) : '';
  const sample = `${head}\n${tail}`;

  let slicer = 'G-code Estándar';
  if (/BambuStudio/i.test(sample)) slicer = 'Bambu Studio';
  else if (/OrcaSlicer/i.test(sample)) slicer = 'OrcaSlicer';
  else if (/PrusaSlicer/i.test(sample)) slicer = 'PrusaSlicer';
  else if (/Cura_SteamEngine|;FLAVOR:/i.test(sample)) slicer = 'Ultimaker Cura';

  // 1. Tiempo estimado
  let duration = { hours: 0, minutes: 0, totalSeconds: 0 };
  const timePatterns = [
    /;\s*total estimated time\s*:\s*([^\r\n]+)/i,
    /;\s*model printing time\s*:\s*([^\r\n]+)/i,
    /;\s*estimated printing time\s*\(normal mode\)\s*=\s*([^\r\n]+)/i,
    /;\s*estimated printing time\s*=\s*([^\r\n]+)/i,
    /;\s*TIME\s*:\s*(\d+)/i
  ];
  for (const pat of timePatterns) {
    const m = sample.match(pat);
    if (m && m[1]) {
      const parsed = parseDurationString(m[1]);
      if (parsed.totalSeconds > 0) {
        duration = parsed;
        break;
      }
    }
  }

  // 2. Peso en gramos
  let grams = 0;
  const gramPatterns = [
    /;\s*total filament used\s*\[g\]\s*=\s*([^\r\n]+)/i,
    /;\s*total filament weight\s*\[g\]\s*[:=]\s*([^\r\n]+)/i,
    /;\s*filament used\s*\[g\]\s*=\s*([^\r\n]+)/i,
    /;\s*Filament weight\s*[:=]\s*([^\r\n]+)/i
  ];
  for (const pat of gramPatterns) {
    const m = sample.match(pat);
    if (m && m[1]) {
      const total = sumDelimitedNumbers(m[1]);
      if (total > 0) {
        grams = total;
        break;
      }
    }
  }

  // Fallback por longitud de filamento (Cura `;Filament used: 10.5m` o `; filament used [mm] = ...`)
  if (grams <= 0) {
    const curaMeters = sample.match(/;\s*Filament used\s*:\s*([\d.,\s]+)\s*m\b/i);
    const mmMatch = sample.match(/;\s*(?:total\s+)?filament used\s*\[mm\]\s*=\s*([^\r\n]+)/i);
    let totalMm = 0;
    if (curaMeters && curaMeters[1]) {
      totalMm = sumDelimitedNumbers(curaMeters[1]) * 1000;
    } else if (mmMatch && mmMatch[1]) {
      totalMm = sumDelimitedNumbers(mmMatch[1]);
    }
    if (totalMm > 0) {
      // Volumen cilindro 1.75mm: pi * (0.875)^2 mm^2 * mm = cm^3 * 1000
      const volumeCm3 = (Math.PI * Math.pow(0.175 / 2, 2)) * (totalMm / 10);
      grams = volumeCm3 * fallbackDensity;
    }
  }

  // 3. Capas y Tipo de Material
  let layers = 0;
  const layerMatch = sample.match(/;\s*(?:total layer number|LAYER_COUNT)\s*[:=]\s*(\d+)/i);
  if (layerMatch) layers = Number(layerMatch[1]) || 0;

  let materialType = '';
  const matMatch = sample.match(/;\s*(?:filament_type|Filament type)\s*[:=]\s*([^\r\n]+)/i);
  if (matMatch && matMatch[1]) {
    materialType = matMatch[1].trim();
  }

  // 4. Cambios de herramienta / AMS
  let toolChanges = 0;
  const swapComment = sample.match(/;\s*(?:total filament change|filament_change_count)\s*[:=]\s*(\d+)/i);
  if (swapComment) {
    toolChanges = Number(swapComment[1]) || 0;
  } else {
    const m620Matches = safeText.match(/^(?:M620\s+S\d+|T[0-9]+)/gm);
    if (m620Matches && m620Matches.length > 1) {
      toolChanges = Math.max(0, m620Matches.length - 1);
    }
  }

  return {
    format: 'GCODE',
    slicer,
    grams: Math.round(grams * 100) / 100,
    hours: duration.hours,
    minutes: duration.minutes,
    totalSeconds: duration.totalSeconds,
    layers,
    materialType,
    toolChanges,
    isEstimate: false
  };
}

/**
 * Analiza un archivo STL (Binario o ASCII) y calcula volumen exacto (cm³),
 * caja delimitadora (mm) y peso estimado según densidad e infill %.
 */
export function parseStlBuffer(arrayBuffer, density = 1.24, infillPct = 20) {
  const bytes = new Uint8Array(arrayBuffer);
  if (bytes.byteLength < 84) {
    throw new Error('Archivo STL demasiado pequeño o dañado.');
  }

  const view = new DataView(arrayBuffer);
  const triCount = view.getUint32(80, true);
  const expectedBinarySize = 84 + triCount * 50;
  const isBinary = expectedBinarySize === bytes.byteLength;

  let volumeMm3 = 0;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let triangles = 0;

  const updateBounds = (x, y, z) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  };

  if (isBinary) {
    triangles = triCount;
    for (let i = 0; i < triCount; i++) {
      const offset = 84 + i * 50;
      const x1 = view.getFloat32(offset + 12, true);
      const y1 = view.getFloat32(offset + 16, true);
      const z1 = view.getFloat32(offset + 20, true);
      const x2 = view.getFloat32(offset + 24, true);
      const y2 = view.getFloat32(offset + 28, true);
      const z2 = view.getFloat32(offset + 32, true);
      const x3 = view.getFloat32(offset + 36, true);
      const y3 = view.getFloat32(offset + 40, true);
      const z3 = view.getFloat32(offset + 44, true);

      updateBounds(x1, y1, z1);
      updateBounds(x2, y2, z2);
      updateBounds(x3, y3, z3);

      // Volumen tetraedro firmado: v1 . (v2 x v3) / 6
      const crossX = y2 * z3 - z2 * y3;
      const crossY = z2 * x3 - x2 * z3;
      const crossZ = x2 * y3 - y2 * x3;
      volumeMm3 += (x1 * crossX + y1 * crossY + z1 * crossZ) / 6;
    }
  } else {
    const decoder = new TextDecoder('utf-8');
    const text = decoder.decode(bytes);
    const vertexRegex = /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/gi;
    const verts = [];
    let match;
    while ((match = vertexRegex.exec(text)) !== null) {
      const vx = parseFloat(match[1]);
      const vy = parseFloat(match[2]);
      const vz = parseFloat(match[3]);
      updateBounds(vx, vy, vz);
      verts.push(vx, vy, vz);
      if (verts.length === 9) {
        const [x1, y1, z1, x2, y2, z2, x3, y3, z3] = verts;
        const crossX = y2 * z3 - z2 * y3;
        const crossY = z2 * x3 - x2 * z3;
        const crossZ = x2 * y3 - y2 * x3;
        volumeMm3 += (x1 * crossX + y1 * crossY + z1 * crossZ) / 6;
        verts.length = 0;
        triangles += 1;
      }
    }
    if (triangles === 0) {
      throw new Error('No se detectaron triángulos válidos en el STL.');
    }
  }

  const absVolumeCm3 = Math.abs(volumeMm3) / 1000;
  // Factor realista de perímetros (28% casco exterior) + relleno interno configurable
  const clampedInfill = Math.min(100, Math.max(0, Number(infillPct) || 20));
  const solidFactor = Math.min(1, 0.28 + 0.72 * (clampedInfill / 100));
  const estimatedGrams = absVolumeCm3 * solidFactor * density;
  // Estimación orientativa de tiempo (~10.5 g/h en impresora rápida moderna)
  const estTotalHours = estimatedGrams > 0 ? Math.max(0.25, estimatedGrams / 10.5) : 0;
  const estMinutesTotal = Math.round(estTotalHours * 60);

  return {
    format: isBinary ? 'STL Binario' : 'STL ASCII',
    slicer: 'Estimación Geométrica STL',
    triangles,
    volumeCm3: Math.round(absVolumeCm3 * 100) / 100,
    bboxMm: {
      x: Math.round((maxX - minX) * 10) / 10,
      y: Math.round((maxY - minY) * 10) / 10,
      z: Math.round((maxZ - minZ) * 10) / 10
    },
    grams: Math.round(estimatedGrams * 100) / 100,
    hours: Math.floor(estMinutesTotal / 60),
    minutes: estMinutesTotal % 60,
    toolChanges: 0,
    isEstimate: true
  };
}

/**
 * Descomprime entrada DEFLATE-RAW de un archivo ZIP (.3mf) usando Web DecompressionStream.
 */
async function inflateRawBytes(compressedBytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Tu navegador no soporta DecompressionStream para archivos .3mf.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(compressedBytes);
  writer.close();
  const ab = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(ab);
}

/**
 * Lector ligero de directorio central ZIP para extraer archivos internos de un .3mf.
 */
async function readZipEntries(arrayBuffer, targetNamesRegex) {
  const view = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);
  const decoder = new TextDecoder('utf-8');

  // Localizar End of Central Directory (0x06054b50) desde el final
  let eocdOffset = -1;
  const minSearch = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minSearch; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('El archivo .3mf no tiene una estructura ZIP válida.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);
  const extracted = {};

  for (let i = 0; i < totalEntries; i++) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
    const method = view.getUint16(cdOffset + 10, true);
    const compressedSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);

    const fileName = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (!targetNamesRegex.test(fileName)) continue;

    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) continue;
    const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const rawSlice = bytes.subarray(dataStart, dataStart + compressedSize);

    let outBytes;
    if (method === 0) {
      outBytes = rawSlice;
    } else if (method === 8) {
      outBytes = await inflateRawBytes(rawSlice);
    } else {
      continue;
    }
    extracted[fileName] = decoder.decode(outBytes);
  }

  return extracted;
}

/**
 * Extrae tiempo, peso, material y cambios AMS de un .3mf laminado (Bambu Studio / OrcaSlicer).
 */
export async function parse3mfBuffer(arrayBuffer, fallbackDensity = 1.24) {
  const entries = await readZipEntries(
    arrayBuffer,
    /(?:Metadata\/slice_info\.config|Metadata\/.*\.gcode|\.gcode)$/i
  );

  // 1. Priorizar Metadata/slice_info.config (Bambu Studio / OrcaSlicer .gcode.3mf)
  const sliceKey = Object.keys(entries).find((k) => /slice_info\.config$/i.test(k));
  if (sliceKey) {
    const xml = entries[sliceKey];
    const predMatch = xml.match(/<metadata\s+key="prediction"\s+value="([^"]+)"/i);
    const weightMatch = xml.match(/<metadata\s+key="weight"\s+value="([^"]+)"/i);

    let grams = weightMatch ? parseFloat(weightMatch[1]) || 0 : 0;
    const filamentTypes = [];
    const filamentRegex = /<filament\b([^>]*)\/>/gi;
    let fMatch;
    let filamentSlots = 0;
    while ((fMatch = filamentRegex.exec(xml)) !== null) {
      const attrs = fMatch[1];
      const usedG = attrs.match(/used_g="([^"]+)"/i);
      const typeM = attrs.match(/type="([^"]+)"/i);
      if (usedG && parseFloat(usedG[1]) > 0) {
        filamentSlots += 1;
        if (typeM) filamentTypes.push(typeM[1]);
      }
    }

    const duration = predMatch ? parseDurationString(predMatch[1]) : { hours: 0, minutes: 0, totalSeconds: 0 };
    if (grams > 0 || duration.totalSeconds > 0) {
      return {
        format: '3MF Laminado',
        slicer: 'Bambu Studio / OrcaSlicer (.3mf)',
        grams: Math.round(grams * 100) / 100,
        hours: duration.hours,
        minutes: duration.minutes,
        totalSeconds: duration.totalSeconds,
        layers: 0,
        materialType: [...new Set(filamentTypes)].join(' + '),
        toolChanges: filamentSlots > 1 ? filamentSlots * 10 : 0,
        isEstimate: false
      };
    }
  }

  // 2. Buscar G-code incrustado dentro del .3mf
  const gcodeKey = Object.keys(entries).find((k) => /\.gcode$/i.test(k));
  if (gcodeKey) {
    const gcodeRes = parseGcodeText(entries[gcodeKey], fallbackDensity);
    return {
      ...gcodeRes,
      format: '3MF + G-code'
    };
  }

  throw new Error(
    'Este archivo .3mf no contiene datos de laminado (slice_info). En Bambu Studio / OrcaSlicer usa "Exportar archivo laminado (.gcode.3mf)" o exporta el .gcode.'
  );
}

/**
 * Despachador unificado según extensión del archivo cargado por el usuario.
 */
export async function analyzeModelFile(file, options = {}) {
  const name = (file?.name || '').toLowerCase();
  const density = Number(options.density) || 1.24;
  const infillPct = Number(options.infillPct) || 20;

  if (name.endsWith('.gcode') || name.endsWith('.gco') || name.endsWith('.g')) {
    const text = await file.text();
    return parseGcodeText(text, density);
  }
  if (name.endsWith('.stl')) {
    const buf = await file.arrayBuffer();
    return parseStlBuffer(buf, density, infillPct);
  }
  if (name.endsWith('.3mf')) {
    const buf = await file.arrayBuffer();
    return parse3mfBuffer(buf, density);
  }

  throw new Error('Formato no compatible. Sube un archivo .gcode, .3mf o .stl');
}
