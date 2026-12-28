import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateLineTotal, formatRupiah, summarizeArkas, validateArkasItemLinkage } from './arkasCalc';
import { parseNumericValue, parseWorkbookMatrix, inferLabelColor } from './raporParser';
import { validateSchoolForm } from './validation';

test('calculateLineTotal multiplies volume and hargaSatuan accurately', () => {
  assert.equal(calculateLineTotal(5, 125000), 625000);
  assert.equal(calculateLineTotal(2.5, 100000), 250000);
  assert.equal(calculateLineTotal(-1, 50000), 0);
  assert.equal(calculateLineTotal(3, -100), 0);
});

test('summarizeArkas aggregates totals by program and sumber dana', () => {
  const summary = summarizeArkas([
    { program: 'Literasi', sumberDana: 'BOS Reguler', jumlahAnggaran: 500000, referensiStatus: 'terverifikasi_referensi' },
    { program: 'Literasi', sumberDana: 'BOS Kinerja', jumlahAnggaran: 250000, referensiStatus: 'manual_belum_referensi' },
    { program: 'Numerasi', sumberDana: 'BOS Reguler', jumlahAnggaran: 300000, referensiStatus: 'terverifikasi_referensi' },
  ]);
  assert.equal(summary.totalAnggaran, 1050000);
  assert.equal(summary.byProgram['Literasi'], 750000);
  assert.equal(summary.bySumberDana['BOS Reguler'], 800000);
  assert.equal(summary.verifiedCount, 2);
  assert.equal(summary.manualCount, 1);
  assert.ok(formatRupiah(1050000).includes('1.050.000'));
});

test('validateArkasItemLinkage flags missing program/kegiatan and unverified kode rekening', () => {
  const issues = validateArkasItemLinkage(
    { program: '', kegiatan: '', uraianBelanja: 'Buku', volume: 0, hargaSatuan: 150000, kodeRekening: '5.1.02.99' },
    [
      {
        id: 'r1',
        schoolId: 's1',
        kodeRekening: '5.1.02.01',
        uraian: 'Buku Paket',
        satuan: 'eks',
        hargaStandar: 100000,
        sumberDokumen: 'SSH 2026',
        tahunBerlaku: '2026',
        createdBy: 'u1',
      },
    ],
  );
  assert.ok(issues.length >= 4);
});

test('parseNumericValue handles Indonesian decimal commas and percentage strings', () => {
  assert.equal(parseNumericValue('78,45%'), 78.45);
  assert.equal(parseNumericValue('1.234,5'), 1234.5);
  assert.equal(parseNumericValue('82.3'), 82.3);
  assert.equal(parseNumericValue('-'), null);
  assert.equal(parseNumericValue('Tidak tersedia'), null);
  assert.equal(parseNumericValue(64.5), 64.5);
});

test('parseWorkbookMatrix preserves original raw values and detects headers', () => {
  const matrix = [
    ['Laporan Rapor Pendidikan Sekolah'],
    ['Kode Indikator', 'Nama Indikator', 'Subindikator', 'Nilai Capaian', 'Target', 'Predikat', 'Label Warna', 'Tahun'],
    ['A.1', 'Kemampuan Literasi', 'Proporsi peserta didik mencapai kompetensi', '74,5%', 80, 'Baik', '', '2026'],
    ['A.2', 'Kemampuan Numerasi', 'Aljabar', 'Teks Asli', 75, 'Sedang', 'Kuning', '2026'],
  ];
  const parsed = parseWorkbookMatrix('Capaian Utama', matrix, 0, '2026');
  assert.equal(parsed.indicators.length, 2);
  assert.equal(parsed.indicators[0].nilaiCapaian, 74.5);
  assert.equal(parsed.indicators[0].nilaiCapaianRaw, '74,5%');
  assert.equal(parsed.indicators[0].labelWarna, 'Hijau');
  assert.equal(parsed.indicators[1].nilaiCapaian, null);
  assert.equal(parsed.indicators[1].nilaiCapaianRaw, 'Teks Asli');
  assert.ok(parsed.warnings.some((w) => w.includes('non-numerik')));
  assert.equal(inferLabelColor('Kurang', ''), 'Merah');
});

test('validateSchoolForm rejects invalid NPSN and missing required fields', () => {
  const errs = validateSchoolForm({
    namaSekolah: 'S',
    npsn: '123',
    jenjang: 'SD',
    statusSekolah: 'Negeri',
    alamat: 'Jl. Pendidikan No. 1',
    desaKelurahan: 'Sukamaju',
    kecamatan: 'Cidadap',
    kabupatenKota: 'Bandung',
    provinsi: 'Jawa Barat',
    namaKepalaSekolah: 'Drs. Ahmad',
    tahunPelajaran: '2026/2027',
    tahunAnggaran: '2026',
  });
  assert.ok(errs.namaSekolah);
  assert.ok(errs.npsn);
  assert.equal(errs.jenjang, undefined);

  const valid = validateSchoolForm({
    namaSekolah: 'SDN Sukamaju 01',
    npsn: '20219876',
    jenjang: 'SD',
    statusSekolah: 'Negeri',
    alamat: 'Jl. Pendidikan No. 1',
    desaKelurahan: 'Sukamaju',
    kecamatan: 'Cidadap',
    kabupatenKota: 'Bandung',
    provinsi: 'Jawa Barat',
    namaKepalaSekolah: 'Drs. Ahmad',
    tahunPelajaran: '2026/2027',
    tahunAnggaran: '2026',
  });
  assert.equal(Object.keys(valid).length, 0);
});
