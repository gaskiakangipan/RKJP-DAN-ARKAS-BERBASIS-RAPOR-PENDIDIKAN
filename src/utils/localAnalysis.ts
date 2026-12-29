import type {
  AkarMasalahItem,
  AnalysisReport,
  PrioritasItem,
  RaporIndicator,
  RekomendasiProgramItem,
  SchoolProfile,
} from '../types/askia';

export const LOCAL_ANALYSIS_MODEL_ID = 'analisis-deskriptif-lokal';

function getUrgencyRank(ind: RaporIndicator): { rank: number; urgency: 'Tinggi' | 'Sedang' | 'Rendah' } {
  const label = `${ind.labelWarna || ''} ${ind.predikat || ''}`.toLowerCase();
  if (label.includes('merah') || label.includes('kurang') || label.includes('rendah') || label.includes('perlu')) {
    return { rank: 0, urgency: 'Tinggi' };
  }
  if (label.includes('kuning') || label.includes('sedang') || label.includes('cukup')) {
    return { rank: 1, urgency: 'Sedang' };
  }
  if (
    typeof ind.nilaiCapaian === 'number' &&
    typeof ind.targetCapaian === 'number' &&
    ind.nilaiCapaian < ind.targetCapaian
  ) {
    return { rank: 1, urgency: 'Sedang' };
  }
  if (label.includes('hijau') || label.includes('baik')) {
    return { rank: 2, urgency: 'Rendah' };
  }
  if (label.includes('biru') || label.includes('sangat baik')) {
    return { rank: 3, urgency: 'Rendah' };
  }
  return { rank: 2, urgency: 'Sedang' };
}

function formatGapText(ind: RaporIndicator): string {
  if (typeof ind.nilaiCapaian !== 'number' || !Number.isFinite(ind.nilaiCapaian)) {
    return 'Nilai capaian pada file sumber bersifat non-numerik; tinjau langsung nilai asli.';
  }
  if (typeof ind.targetCapaian !== 'number' || !Number.isFinite(ind.targetCapaian)) {
    return 'Target tidak tercantum pada file sumber.';
  }
  const diff = Number((ind.targetCapaian - ind.nilaiCapaian).toFixed(2));
  if (diff > 0) {
    return `Selisih ${diff} poin di bawah target sumber (${ind.targetCapaian}).`;
  }
  if (diff === 0) {
    return `Sesuai target sumber (${ind.targetCapaian}).`;
  }
  return `Melampaui target sumber sebesar ${Math.abs(diff)} poin (${ind.targetCapaian}).`;
}

function formatFactLine(ind: RaporIndicator): string {
  const kode = ind.kodeIndikator ? `[${ind.kodeIndikator}] ` : '';
  const sub = ind.namaSubindikator ? ` — ${ind.namaSubindikator}` : '';
  const pred = ind.predikat ? `, predikat: ${ind.predikat}` : '';
  const warna = ind.labelWarna ? ` (${ind.labelWarna})` : '';
  const target =
    typeof ind.targetCapaian === 'number'
      ? `, target sumber: ${ind.targetCapaian}`
      : ', target tidak tercantum pada file sumber';
  return `${kode}${ind.namaIndikator}${sub}: nilai asli ${ind.nilaiCapaianRaw || '-'}${pred}${warna}${target}.`;
}

export function buildLocalDescriptiveAnalysis(
  school: SchoolProfile,
  uploadId: string,
  indicators: RaporIndicator[],
): Omit<AnalysisReport, 'id' | 'schoolId' | 'createdBy' | 'createdAt' | 'updatedAt'> {
  const numericVals = indicators
    .map((i) => i.nilaiCapaian)
    .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
    .sort((a, b) => a - b);

  const avg =
    numericVals.length > 0
      ? Number((numericVals.reduce((s, n) => s + n, 0) / numericVals.length).toFixed(2))
      : null;

  const predCounts: Record<string, number> = {};
  const warnaCounts: Record<string, number> = {};
  for (const ind of indicators) {
    const p = ind.predikat?.trim() || 'Tidak tercantum';
    const w = ind.labelWarna?.trim() || 'Tidak tercantum';
    predCounts[p] = (predCounts[p] || 0) + 1;
    warnaCounts[w] = (warnaCounts[w] || 0) + 1;
  }

  const sorted = [...indicators].sort((a, b) => {
    const urA = getUrgencyRank(a).rank;
    const urB = getUrgencyRank(b).rank;
    if (urA !== urB) return urA - urB;
    const aNum = typeof a.nilaiCapaian === 'number' ? a.nilaiCapaian : Number.POSITIVE_INFINITY;
    const bNum = typeof b.nilaiCapaian === 'number' ? b.nilaiCapaian : Number.POSITIVE_INFINITY;
    if (aNum !== bNum) return aNum - bNum;
    return a.orderIndex - b.orderIndex;
  });

  const topPriority = sorted.slice(0, 10);
  const topSix = sorted.slice(0, 6);

  const predSummary = Object.entries(predCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');

  const warnaSummary = Object.entries(warnaCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');

  const ringkasanEksekutif = [
    `Ringkasan deskriptif otomatis (Non-AI) ini disusun langsung dari ${indicators.length} indikator Rapor Pendidikan asli milik ${school.namaSekolah} (NPSN: ${school.npsn || '-'}).`,
    numericVals.length > 0
      ? `Dari ${numericVals.length} indikator bernilai numerik, rata-rata capaian tercatat ${avg}, dengan nilai terendah ${numericVals[0]} dan tertinggi ${numericVals[numericVals.length - 1]}.`
      : 'Tidak ditemukan nilai numerik pada kolom capaian; seluruh pemeriksaan mengacu pada nilai teks dan predikat asli file sumber.',
    `Distribusi predikat terbanyak: ${predSummary}. Distribusi label warna: ${warnaSummary}.`,
  ].join(' ');

  const faktaUtama: string[] = [
    `Total indikator tersimpan pada basis data: ${indicators.length} baris (${numericVals.length} bernilai numerik).`,
    `Distribusi label warna sumber: ${warnaSummary}.`,
    ...topPriority.slice(0, 4).map((ind) => formatFactLine(ind)),
  ];

  const countUrgent = indicators.filter((i) => getUrgencyRank(i).urgency === 'Tinggi').length;
  const countMedium = indicators.filter((i) => getUrgencyRank(i).urgency === 'Sedang').length;
  const countMissingTarget = indicators.filter((i) => typeof i.targetCapaian !== 'number').length;

  const interpretasiUmum: string[] = [
    countUrgent > 0
      ? `Terdapat ${countUrgent} indikator dengan label/predikat prioritas tinggi (Merah/Kurang/Rendah) yang perlu ditelaah lebih dahulu oleh tim pengembang sekolah.`
      : 'Tidak ditemukan label prioritas Merah/Kurang secara eksplisit; pengurutan prioritas difokuskan pada nilai capaian terendah.',
    countMedium > 0
      ? `Sebanyak ${countMedium} indikator berada pada kategori Sedang/Cukup atau masih di bawah target sumber sehingga berpotensi ditingkatkan pada perencanaan berikutnya.`
      : 'Seluruh indikator lainnya berada di luar kategori sedang atau menunggu penetapan target sekolah.',
    countMissingTarget > 0
      ? `${countMissingTarget} indikator tidak memiliki angka target pada file sumber; sekolah perlu menetapkan target realistis melalui musyawarah perencanaan.`
      : 'Seluruh indikator memiliki nilai target pada file sumber sebagai acuan pengukuran kesenjangan.',
  ];

  const indikatorPrioritas: PrioritasItem[] = topPriority.map((ind, idx) => {
    const { urgency } = getUrgencyRank(ind);
    return {
      indikatorRefId: ind.id,
      kodeIndikator: ind.kodeIndikator || '-',
      namaIndikator: ind.namaSubindikator ? `${ind.namaIndikator} (${ind.namaSubindikator})` : ind.namaIndikator,
      peringkatPrioritas: idx + 1,
      tingkatUrgensi: urgency,
      faktaCapaian: formatFactLine(ind),
      kesenjangan: formatGapText(ind),
      interpretasi: `Diurutkan pada peringkat ${idx + 1} berdasarkan kategori ${ind.labelWarna || ind.predikat || 'capaian'} dan nilai asli sumber (${ind.nilaiCapaianRaw || '-'}).`,
      rekomendasiAwal: 'Lakukan verifikasi bersama kepala sekolah, guru, dan operator untuk merumuskan kegiatan peningkatan mutu pada indikator ini.',
    };
  });

  const akarMasalah: AkarMasalahItem[] = topSix.map((ind) => ({
    indikatorRefId: ind.id,
    kodeIndikator: ind.kodeIndikator || '-',
    namaIndikator: ind.namaSubindikator ? `${ind.namaIndikator} (${ind.namaSubindikator})` : ind.namaIndikator,
    masalahUtama: `Capaian indikator masih perlu perhatian (${ind.nilaiCapaianRaw || '-'}${ind.predikat ? `, ${ind.predikat}` : ''}).`,
    faktaBukti: formatFactLine(ind),
    dugaanAkarMasalah:
      'Penyebab spesifik tidak tercantum pada file angka Rapor Pendidikan. Lakukan refleksi sekolah (pembelajaran, kompetensi PTK, sarpras, atau manajemen) sebelum menetapkan akar masalah final.',
    kategoriPenyebab: 'Perlu Telaah Refleksi Sekolah',
    tingkatKeyakinan: 'Perlu Verifikasi Sekolah',
  }));

  const rekomendasiProgram: RekomendasiProgramItem[] = topSix.map((ind) => ({
    indikatorRefId: ind.id,
    kodeIndikator: ind.kodeIndikator || '-',
    namaProgram: `Peningkatan Mutu ${ind.namaIndikator}`,
    kegiatanUtama: `Penguatan pelaksanaan dan supervisi terkait ${ind.namaSubindikator || ind.namaIndikator}`,
    subkegiatanSaran: '[Perlu dirinci oleh tim pengembang sekolah dan disesuaikan dengan referensi ARKAS resmi]',
    sasaran: 'Pendidik, tenaga kependidikan, dan peserta didik terkait indikator sumber',
    indikatorKeberhasilan: `Peningkatan capaian ${ind.kodeIndikator || ind.namaIndikator} dari nilai awal ${ind.nilaiCapaianRaw || '-'}`,
    targetPeningkatan:
      typeof ind.targetCapaian === 'number'
        ? `Menuju target sumber ${ind.targetCapaian}`
        : 'Target ditetapkan bersama sekolah (tidak tercantum pada file sumber)',
    alasanPrioritas: formatGapText(ind),
    basisSumber: `Baris asli worksheet "${ind.sheetName || '-'}" (${ind.tahunData || school.tahunAnggaran})`,
  }));

  return {
    uploadId,
    title: `Ringkasan Data Asli (Non-AI) ${school.tahunAnggaran} — ${new Date().toLocaleDateString('id-ID')}`,
    ringkasanEksekutif,
    faktaUtama,
    interpretasiUmum,
    indikatorPrioritas,
    akarMasalah,
    rekomendasiProgram,
    catatanKeterbatasan:
      'Dokumen ini dibuat melalui perhitungan deskriptif lokal (Non-AI) langsung dari data Rapor Pendidikan yang diunggah tanpa menambah angka, target, maupun kode rekening fiktif. Bagian akar masalah dan rincian program wajib diverifikasi serta dilengkapi tim sekolah. Gunakan tombol "Jalankan Analisis AI Baru" saat server backend AI aktif untuk memperoleh analisis naratif mendalam.',
    modelUsed: LOCAL_ANALYSIS_MODEL_ID,
  };
}
