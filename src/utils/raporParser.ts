import * as XLSX from 'xlsx';
import type { ParsedSheetPreview, ParseRaporResult } from '../types/askia';
import { sanitizeString } from './validation';

const HEADER_KEYWORDS = {
  kode: ['kode', 'no indikator', 'nomor indikator', 'id indikator', 'kode indikator'],
  indikator: ['nama indikator', 'indikator', 'aspek', 'dimensi', 'capaian', 'uraian indikator'],
  subindikator: ['subindikator', 'sub indikator', 'sub-indikator', 'sub aspek', 'akar masalah'],
  nilai: ['nilai', 'skor', 'nilai capaian', 'capaian sekolah', 'skor sekolah', 'persentase', 'hasil'],
  target: ['target', 'standar', 'benchmark', 'nasional'],
  predikat: ['predikat', 'kategori', 'label capaian', 'capaian label', 'status', 'level'],
  warna: ['warna', 'label warna', 'color', 'kode warna'],
  tahun: ['tahun', 'periode', 'tahun data'],
};

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findColumnIndex(headers: string[], keywords: string[], excludeIndices: number[] = []): number {
  for (const kw of keywords) {
    const exactIdx = headers.findIndex((h, idx) => !excludeIndices.includes(idx) && h === kw);
    if (exactIdx !== -1) return exactIdx;
  }
  for (const kw of keywords) {
    const partialIdx = headers.findIndex((h, idx) => !excludeIndices.includes(idx) && h.includes(kw));
    if (partialIdx !== -1) return partialIdx;
  }
  return -1;
}

export function parseNumericValue(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  const str = String(raw).trim();
  if (!str || str === '-' || str.toLowerCase() === 'n/a' || str.toLowerCase() === 'tidak tersedia') {
    return null;
  }
  // Remove percentage symbols, spaces; handle Indonesian comma decimal (e.g. "78,45")
  const cleaned = str.replace(/%/g, '').replace(/\s/g, '');
  if (cleaned.includes(',') && cleaned.includes('.')) {
    // Determine which is decimal separator by last occurrence
    const lastComma = cleaned.lastIndexOf(',');
    const lastDot = cleaned.lastIndexOf('.');
    const normalized = lastComma > lastDot
      ? cleaned.replace(/\./g, '').replace(',', '.')
      : cleaned.replace(/,/g, '');
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }
  const normalized = cleaned.replace(',', '.');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function detectHeaderRow(rows: unknown[][]): { rowIndex: number; score: number } {
  let bestRow = -1;
  let bestScore = 0;
  const maxScan = Math.min(rows.length, 20);

  for (let r = 0; r < maxScan; r++) {
    const row = rows[r] || [];
    const normalized = row.map(normalizeHeader).filter(Boolean);
    if (normalized.length < 2) continue;

    let score = 0;
    const allKw = [
      ...HEADER_KEYWORDS.kode,
      ...HEADER_KEYWORDS.indikator,
      ...HEADER_KEYWORDS.subindikator,
      ...HEADER_KEYWORDS.nilai,
      ...HEADER_KEYWORDS.predikat,
      ...HEADER_KEYWORDS.warna,
    ];
    for (const cell of normalized) {
      if (allKw.some((kw) => cell === kw || cell.includes(kw))) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestRow = r;
    }
  }

  return { rowIndex: bestRow, score: bestScore };
}

export function inferLabelColor(predikat: string, existingColor: string): string {
  const c = existingColor.trim();
  if (c) return c;
  const p = predikat.toLowerCase();
  if (p.includes('baik') || p.includes('di atas') || p.includes('mahir') || p.includes('hijau')) return 'Hijau';
  if (p.includes('sedang') || p.includes('mencapai') || p.includes('cukup') || p.includes('kuning')) return 'Kuning';
  if (p.includes('kurang') || p.includes('di bawah') || p.includes('intervensi') || p.includes('merah')) return 'Merah';
  return '';
}

export function parseWorkbookMatrix(
  sheetName: string,
  rows: unknown[][],
  startingOrderIndex: number,
  fallbackYear: string,
): ParsedSheetPreview {
  const warnings: string[] = [];
  if (!rows || rows.length === 0) {
    warnings.push(`Worksheet "${sheetName}" kosong.`);
    return { sheetName, detectedHeaders: [], headerRowIndex: -1, rowCount: 0, indicators: [], warnings };
  }

  const { rowIndex, score } = detectHeaderRow(rows);
  if (rowIndex === -1 || score < 2) {
    warnings.push(
      `Worksheet "${sheetName}": struktur kolom indikator tidak terdeteksi secara otomatis (baris header tidak cocok dengan pola Rapor Pendidikan).`,
    );
    return { sheetName, detectedHeaders: [], headerRowIndex: -1, rowCount: rows.length, indicators: [], warnings };
  }

  const rawHeaders = (rows[rowIndex] || []).map((cell) => sanitizeString(cell, 120));
  const normHeaders = rawHeaders.map(normalizeHeader);

  const usedIndices: number[] = [];
  const colKode = findColumnIndex(normHeaders, HEADER_KEYWORDS.kode, usedIndices);
  if (colKode !== -1) usedIndices.push(colKode);

  const colSub = findColumnIndex(normHeaders, HEADER_KEYWORDS.subindikator, usedIndices);
  if (colSub !== -1) usedIndices.push(colSub);

  const colInd = findColumnIndex(normHeaders, HEADER_KEYWORDS.indikator, usedIndices);
  if (colInd !== -1) usedIndices.push(colInd);

  const colTarget = findColumnIndex(normHeaders, HEADER_KEYWORDS.target, usedIndices);
  if (colTarget !== -1) usedIndices.push(colTarget);

  const colNilai = findColumnIndex(normHeaders, HEADER_KEYWORDS.nilai, usedIndices);
  if (colNilai !== -1) usedIndices.push(colNilai);

  const colWarna = findColumnIndex(normHeaders, HEADER_KEYWORDS.warna, usedIndices);
  if (colWarna !== -1) usedIndices.push(colWarna);

  const colPredikat = findColumnIndex(normHeaders, HEADER_KEYWORDS.predikat, usedIndices);
  if (colPredikat !== -1) usedIndices.push(colPredikat);

  const colTahun = findColumnIndex(normHeaders, HEADER_KEYWORDS.tahun, usedIndices);

  if (colInd === -1 && colSub === -1) {
    warnings.push(`Worksheet "${sheetName}": kolom nama indikator tidak ditemukan.`);
    return {
      sheetName,
      detectedHeaders: rawHeaders.filter(Boolean),
      headerRowIndex: rowIndex + 1,
      rowCount: rows.length,
      indicators: [],
      warnings,
    };
  }

  if (colNilai === -1) {
    warnings.push(`Worksheet "${sheetName}": kolom nilai/skor capaian tidak terdeteksi; nilai capaian dibiarkan kosong.`);
  }

  const indicators: ParsedSheetPreview['indicators'] = [];
  let unreadableScoreRows = 0;

  for (let r = rowIndex + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const namaIndikator = colInd !== -1 ? sanitizeString(row[colInd], 300) : '';
    const namaSubindikator = colSub !== -1 ? sanitizeString(row[colSub], 400) : '';
    const kodeIndikator = colKode !== -1 ? sanitizeString(row[colKode], 60) : '';

    const finalIndikator = namaIndikator || namaSubindikator;
    if (!finalIndikator) continue;

    // Skip summary/footer note rows
    if (finalIndikator.toLowerCase().startsWith('catatan:') || finalIndikator.toLowerCase().startsWith('sumber:')) {
      continue;
    }

    const rawNilaiCell = colNilai !== -1 ? row[colNilai] : '';
    const nilaiCapaianRaw = sanitizeString(rawNilaiCell, 100);
    const nilaiCapaian = parseNumericValue(rawNilaiCell);

    if (colNilai !== -1 && nilaiCapaianRaw && nilaiCapaian === null && nilaiCapaianRaw !== '-') {
      unreadableScoreRows += 1;
    }

    const targetCapaian = colTarget !== -1 ? parseNumericValue(row[colTarget]) : null;
    const predikat = colPredikat !== -1 ? sanitizeString(row[colPredikat], 120) : '';
    const existingColor = colWarna !== -1 ? sanitizeString(row[colWarna], 60) : '';
    const labelWarna = inferLabelColor(predikat, existingColor);
    const tahunData = colTahun !== -1 && row[colTahun] ? sanitizeString(row[colTahun], 20) : fallbackYear;

    indicators.push({
      sheetName: sanitizeString(sheetName, 120),
      kodeIndikator,
      namaIndikator: finalIndikator,
      namaSubindikator: namaIndikator && namaSubindikator ? namaSubindikator : '',
      nilaiCapaian,
      nilaiCapaianRaw: nilaiCapaianRaw || '-',
      targetCapaian,
      predikat,
      labelWarna,
      tahunData,
      orderIndex: startingOrderIndex + indicators.length,
    });
  }

  if (unreadableScoreRows > 0) {
    warnings.push(
      `Worksheet "${sheetName}": terdapat ${unreadableScoreRows} baris dengan nilai capaian non-numerik yang tetap disimpan apa adanya (nilai asli dipertahankan).`,
    );
  }
  if (indicators.length === 0) {
    warnings.push(`Worksheet "${sheetName}": tidak ada baris indikator yang dapat dibaca.`);
  }

  return {
    sheetName,
    detectedHeaders: rawHeaders.filter(Boolean),
    headerRowIndex: rowIndex + 1,
    rowCount: rows.length - rowIndex - 1,
    indicators,
    warnings,
  };
}

export async function parseRaporExcelFile(file: File, fallbackYear = '2026'): Promise<ParseRaporResult> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellStyles: true });
  const sheetNames = workbook.SheetNames || [];
  const sheets: ParsedSheetPreview[] = [];
  const allIndicators: ParseRaporResult['indicators'] = [];
  const allWarnings: string[] = [];

  for (const name of sheetNames) {
    const ws = workbook.Sheets[name];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: '' });
    const parsed = parseWorkbookMatrix(name, rows, allIndicators.length, fallbackYear);
    sheets.push(parsed);
    allIndicators.push(...parsed.indicators);
    allWarnings.push(...parsed.warnings);
  }

  const detectedYear =
    allIndicators.find((i) => /^\d{4}$/.test(i.tahunData))?.tahunData || fallbackYear;

  return {
    fileName: file.name,
    fileSize: file.size,
    sheetNames,
    sheets,
    indicators: allIndicators,
    warnings: allWarnings,
    detectedYear,
  };
}
